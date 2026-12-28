import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import { collect, signals } from "./team-telemetry.mjs";

const directory = resolve(import.meta.dirname, "../.local/agent-evaluation");
const profiles = z.enum(["tech-lead", "product-designer", "frontend-engineer", "backend-engineer",
  "qa-seguranca", "devops-performance", "documentacao"]);
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const group = { id, classe: z.enum(["simples", "intermediaria", "complexa", "critica"]), tipo: id };
const note = z.string().trim().min(1);
const count = z.int().nonnegative().nullable();
const nonnegative = z.int().nonnegative();
const canonicalFailure = tag => tag === "teste-fixture" ? "fixture-teste" : tag;
const folderId = z.string().regex(/^validacao-[a-zA-Z0-9_-]+$/);
const browserCounts = z.strictObject({ testes: nonnegative, primeira: nonnegative, aposReteste: nonnegative,
  falhas: nonnegative, ignorados: nonnegative, tentativas: nonnegative }).refine(b =>
  b.testes === b.primeira + b.aposReteste + b.falhas + b.ignorados, "Contagem de navegador divergente");
const validation = z.strictObject({
  pasta: folderId,
  modo: z.enum(["foco", "integracao"]), sucesso: z.boolean(), ms: nonnegative,
  browser: browserCounts.optional(),
});
const usageContext = z.strictObject({
  respostas: z.int().positive(), entrada: nonnegative, cache: count, saida: nonnegative,
  inicial: nonnegative, final: nonnegative, pico: nonnegative,
  consultas: z.int().positive().optional(), repetidas: nonnegative.optional(),
}).refine(c => (c.cache === null || c.cache <= c.entrada) && c.pico <= c.entrada &&
  ((c.consultas === undefined && c.repetidas === undefined) || c.repetidas < c.consultas) &&
  Math.max(c.inicial, c.final) <= c.pico);
const assessment = z.strictObject({
  resultado: z.enum(["aprovado", "ajuste", "insuficiente"]),
  primeira: z.boolean().nullable(), correcoes: count,
  atendidos: z.array(note), pendentes: z.array(note),
  segundos: z.number().nonnegative().nullable(), tokens: count,
  cobertura: z.enum(["total", "parcial", "desconhecida"]),
  evidencias: z.array(note), revisao: note, falhas: z.array(id),
});
const record = z.strictObject({
  ...group, real: z.literal(true), responsavel: profiles, custoCentavos: count,
  grupo: id.optional(),
  comparabilidade: z.strictObject({ escopo: note, risco: note, modelo: note, cache: note, janela: note }).optional(),
  marcos: z.strictObject({ inicio: nonnegative, fim: nonnegative }).optional(),
  validacoes: z.array(validation).optional(),
  incompletas: z.array(folderId).optional(),
  coleta: z.strictObject({ sessao: z.uuid(), turno: z.uuid(), avisos: z.array(id),
    auxiliaresExcluidos: nonnegative, contextoLead: usageContext.optional(),
    janela: z.strictObject({ inicio: nonnegative, fim: nonnegative }).optional() }).optional(),
  revisoesLeituras: z.array(z.strictObject({ instancia: id, primeira: z.int().positive(),
    atual: z.int().positive(), classe: z.enum(["evitavel", "necessaria", "indeterminada"]), motivo: note })).optional(),
  retomada: z.enum(["util", "parcial", "insuficiente", "inaplicavel"]).nullable().optional(),
  fases: z.array(z.strictObject({ tipo: z.enum(["coordenacao", "correcao"]), inicio: z.int().nonnegative(),
    fim: z.int().nonnegative() })).optional(),
  base: z.strictObject({ ...group, real: z.literal(true), fonte: note, correcoes: count,
    tokens: count, cobertura: assessment.shape.cobertura }).nullable(),
  entrega: assessment,
  contribuicoes: z.array(assessment.extend({
    agente: profiles, instancia: id.optional(), contexto: usageContext.optional(),
  })),
});

function unique(values, label) {
  if (new Set(values).size !== values.length) throw Error(`${label} em duplicidade`);
}

export function validate(records) {
  const rows = z.array(record).parse(records);
  unique(rows.flatMap(r => r.base ? [r.id, r.base.id] : [r.id]).map(key => key.toLowerCase()), "ID de tarefa ou base");
  unique(rows.flatMap(r => r.coleta ? [r.coleta.turno] : []), "Turno do Codex");
  for (const r of rows) {
    const window = r.coleta?.janela;
    if (window && (window.fim < window.inicio || r.entrega.segundos !== (window.fim - window.inicio) / 1000))
      throw Error(`${r.id} · janela de tempo divergente`);
    if (r.marcos && r.marcos.fim < r.marcos.inicio) throw Error(`${r.id} · marcos de tempo inválidos`);
    unique((r.revisoesLeituras ?? []).map(v => `${v.instancia}/${v.atual}`), `${r.id} revisão de leitura`);
    for (const v of r.revisoesLeituras ?? []) {
      const index = Number(v.instancia) - 1;
      const context = index === 0 ? r.coleta?.contextoLead : r.contribuicoes[index]?.contexto;
      if (!Number.isSafeInteger(index) || index < 0 || !context?.repetidas || v.primeira >= v.atual || v.atual > context.consultas)
        throw Error(`${r.id} · revisão de leitura sem referência válida`);
    }
    for (const instance of new Set((r.revisoesLeituras ?? []).map(v => v.instancia))) {
      const index = Number(instance) - 1;
      const context = index === 0 ? r.coleta?.contextoLead : r.contribuicoes[index]?.contexto;
      if (String(index + 1) !== instance || r.revisoesLeituras.filter(v => v.instancia === instance).length > context.repetidas)
        throw Error(`${r.id} · revisões de leitura excedem a coleta`);
    }
    unique([...(r.validacoes ?? []).map(v => v.pasta), ...r.incompletas ?? []], "Execução de validação");
    const context = r.coleta?.contextoLead;
    const lead = r.contribuicoes[0] ?? r.entrega;
    if (r.coleta && lead.agente && lead.agente !== "tech-lead")
      throw Error("A coleta vinculada exige a sessão principal na primeira posição");
    if (context && context.entrada + context.saida !== lead.tokens)
      throw Error("Tokens do contexto divergentes da sessão principal");
    for (const [i, fase] of (r.fases ?? []).entries()) {
      if (fase.fim < fase.inicio || fase.inicio < (r.fases[i-1]?.fim ?? 0))
        throw Error("Fases inválidas ou sobrepostas");
    }
    if (r.base && (r.tipo !== r.base.tipo || r.classe !== r.base.classe))
      throw Error(`${r.id} requer base do mesmo tipo e classe`);
    if (r.base?.tokens === null && r.base.cobertura !== "desconhecida")
      throw Error(`${r.id} sem tokens medidos na base`);
    const team = r.contribuicoes;
    for (const [i, member] of team.entries()) {
      const c = member.contexto;
      if (c && (!r.coleta || i === 0 || c.entrada + c.saida !== member.tokens))
        throw Error(`${r.id} · contexto incompatível com a participação de ${member.agente}`);
    }
    if (team.length === 1 || (team.length && !team.some(a => a.agente === r.responsavel)))
      throw Error(`${r.id} requer todos os participantes ou lista vazia para entrega individual`);
    unique(team.map(a => a.agente + "/" + (a.instancia ?? "")), `${r.id} participante`);
    if (team.some(a => a.correcoes > 0) && (r.entrega.correcoes === 0 || r.entrega.primeira === true))
      throw Error(`${r.id} omite retrabalho da equipe`);
    for (const a of [r.entrega, ...team]) {
      const label = r.id + "/" + (a.agente ?? "entrega");
      const criteria = [...a.atendidos, ...a.pendentes];
      unique(criteria, label + " critério");
      unique(a.falhas, label + " falha");
      const approved = a.resultado === "aprovado";
      if (!criteria.length || (approved && a.pendentes.length) ||
          (a.primeira === true && (!approved || a.correcoes > 0)) ||
          (approved && a.primeira === false && a.correcoes === 0))
        throw Error(`${label} com aceite ou correções incoerentes`);
      if (a.tokens === null && a.cobertura !== "desconhecida")
        throw Error(`${label} sem tokens medidos`);
    }
  }
  return rows;
}

const number = n => n.toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const sample = (value, n) => `${value ?? "n/d"} (n=${n})`;
const sum = values => values.reduce((total, n) => total + n, 0);
function metric(values, unit = "") {
  const measured = values.filter(v => v !== null);
  const n = measured.length;
  return sample(n ? number(sum(measured) / n * (unit === "%" ? 100 : 1)) + unit : null, n);
}
const evidence = a => a.evidencias.length > 0;
const fullTokens = a => a.cobertura === "total" ? a.tokens : null;
const agents = r => r.contribuicoes.length || 1;
function phaseSeconds(row, type) {
  const times = row.fases?.filter(f => f.tipo === type);
  return times?.length ? sum(times.map(f => f.fim - f.inicio)) / 1000 : null;
}

function reduction(rows, key) {
  const pairs = rows.filter(r => r.base?.[key] != null && r.entrega[key] !== null &&
    (key !== "tokens" || (r.entrega.cobertura === "total" && r.base.cobertura === "total")));
  const before = sum(pairs.map(r => r.base[key]));
  const after = sum(pairs.map(r => r.entrega[key]));
  return sample(before ? number(100 * (before - after) / before) + "%" : null, pairs.length);
}

function contextRow(label, c, coverage) {
  const values = c ? [c.respostas, c.entrada, c.cache ?? "n/d", c.cache === null ? "n/d" : c.entrada - c.cache,
    c.saida, c.inicial, c.final, c.pico, coverage,
    c.consultas ? `${c.repetidas}/${c.consultas}` : "n/d"] : Array(10).fill("n/d");
  return "| " + [label, ...values].join(" | ") + " |";
}

function summary(items) {
  return [
    items.length, metric(items.map(a => a.primeira), "%"), metric(items.map(evidence), "%"),
    metric(items.map(a => a.correcoes)), metric(items.map(a => a.segundos)),
    metric(items.map(fullTokens)), sum(items.map(a => a.pendentes.length)),
  ].join(" | ");
}

function warnings(row) {
  const parts = [{ agente: "tech-lead", contexto: row.coleta?.contextoLead }, ...row.contribuicoes.slice(1)];
  return parts.flatMap(({ agente, contexto }, i) =>
    signals(contexto).map(message => `${row.id} · ${agente} #${i + 1} · ${message}`));
}

function guidance(entries, classe) {
  if (classe === "critica") return "Revisão independente obrigatória.";
  if (classe === "complexa") return "Delegar frentes independentes conforme o protocolo.";
  const solo = entries.filter(r => agents(r) === 1);
  const team = entries.filter(r => agents(r) > 1);
  if (Math.min(solo.length, team.length) < 3) return "Amostra insuficiente. Decida pelo risco.";
  if (entries.some(r => r.entrega.primeira === null || r.entrega.correcoes === null ||
      fullTokens(r.entrega) === null || r.entrega.segundos === null || r.custoCentavos !== 0 ||
      r.incompletas?.length || [r.entrega, ...r.contribuicoes].some(a => !evidence(a) || a.resultado !== "aprovado")))
    return "Revisar qualidade, custo ou cobertura antes de recomendar.";
  const mean = (list, key) => sum(list.map(r => Number(r.entrega[key]))) / list.length;
  const better = (a, b) => mean(a, "primeira") >= mean(b, "primeira") &&
    mean(a, "correcoes") <= mean(b, "correcoes") && mean(a, "tokens") < mean(b, "tokens") &&
    mean(a, "segundos") < mean(b, "segundos");
  if (better(team, solo)) return "Considerar delegação se houver frente independente.";
  if (better(solo, team)) return "Considerar execução individual se o risco permitir.";
  return "Sem vantagem consistente.";
}

// Comparação observacional com entregas individuais reais, anteriores e declaradas equivalentes.
export function compareSolo(previousRows, target) {
  if (!target.grupo || !target.comparabilidade || agents(target) <= 1) return { motivo: "sem grupo delegado comparável", n: 0 };
  const matches = previousRows.filter(r => r.grupo === target.grupo && r.classe === target.classe &&
    r.tipo === target.tipo && r.comparabilidade && Object.keys(target.comparabilidade).every(k =>
      r.comparabilidade[k] === target.comparabilidade[k]) && agents(r) === 1 && r.entrega.resultado === "aprovado" &&
    r.entrega.evidencias.length && r.entrega.cobertura === "total" && r.entrega.tokens !== null);
  if (!matches.length || target.entrega.resultado !== "aprovado" || !target.entrega.evidencias.length ||
      target.entrega.cobertura !== "total" || target.entrega.tokens === null)
    return { motivo: "sem par com cobertura completa", n: matches.length };
  const average = sum(matches.map(r => r.entrega.tokens)) / matches.length;
  if (!average) return { motivo: "base zero", n: matches.length };
  return { n: matches.length, ids: matches.map(r => r.id), referencia: average,
    economia: 100 * (average - target.entrega.tokens) / average };
}

function readingSummary(record, index) {
  const context = index === 0 ? record.coleta?.contextoLead : record.contribuicoes[index]?.contexto;
  if (context?.repetidas == null) return "n/d";
  const reviews = (record.revisoesLeituras ?? []).filter(v => v.instancia === String(index + 1));
  const count = classe => reviews.filter(v => v.classe === classe).length;
  return `${context.repetidas} repetidas · ${count("evitavel")} evitáveis · ${count("necessaria")} necessárias · ` +
    `${count("indeterminada")} indeterminadas · ${context.repetidas - reviews.length} pendentes`;
}

function previous(rows, task) {
  const family = rows.filter(r => r.tipo === task.tipo && r.classe === task.classe);
  const matches = family.filter(r => task.grupo && r.grupo === task.grupo);
  const delegated = matches.filter(r => agents(r) > 1).length;
  return `Anterior(es) da família: ${family.length}. Grupo equivalente: ${matches.length - delegated} individuais, ${delegated} delegadas. ${guidance(matches, task.classe)}`;
}

export function report(records) {
  const rows = validate(records);
  const pilot = rows.slice(0, 10);
  const items = pilot.map(r => r.entrega);
  const costs = pilot.map(r => r.custoCentavos).filter(c => c !== null);
  const cost = costs.length ? (sum(costs) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : null;
  const lines = [
    "# Clube dos Gamers · Gestão da equipe",
    "", `## Piloto real · ${pilot.length}/10`, "",
    pilot.length === 10 ? "**Coleta encerrada.** Tech Lead deve consolidar a revisão em REVISAO.md." :
      "Coleta em andamento. As metas são hipóteses. Nenhum ganho está confirmado pelo piloto.",
    "", "| Indicador | Observado | Hipótese |", "|---|---|---|",
    `| Aprovação na primeira tentativa | ${metric(items.map(a => a.primeira), "%")} | ≥ 90% |`,
    `| Entregas com evidências | ${metric(items.map(evidence), "%")} | 100% |`,
    `| Redução de retrabalho | ${reduction(pilot, "correcoes")} | ≥ 20% |`,
    `| Economia de tokens | ${reduction(pilot, "tokens")} | 15% a 30% |`,
    `| Custo adicional conhecido | ${sample(cost, costs.length)} | R$ 0,00 |`,
    `| Agentes por entrega | ${metric(pilot.map(agents))} | Conforme o risco |`,
    `| Correções por entrega | ${metric(items.map(a => a.correcoes))} | Referência descritiva |`,
    `| Coordenação em segundos | ${metric(pilot.map(r => phaseSeconds(r, "coordenacao")))} | Fases cronometradas |`,
    `| Correção em segundos | ${metric(pilot.map(r => phaseSeconds(r, "correcao")))} | Fases cronometradas |`,
    `| Retomada útil | ${metric(pilot.map(r => !r.retomada || r.retomada === "inaplicavel" ? null : r.retomada === "util"), "%")} | Avaliação entre sessões |`,
    "", pilot.length ? `Sem base comparável em ${pilot.filter(r => !r.base).length}/${pilot.length} entregas. Custo desconhecido em ${pilot.length - costs.length}. Tokens parciais ou incertos em ${items.filter(a => a.tokens !== null && a.cobertura !== "total").length}.` : "Ainda sem linha de base real comparável.",
    ...(costs.some(c => c > 0) ? ["**Alerta de custo adicional.** Interrompa a operação e informe o proprietário."] : []),
    "n/d indica ausência de medida ou denominador zero. Variações usam somas dos pares elegíveis por indicador. Tokens completos excluem contagem incerta dos subagentes.",
    "", "## Entregas do piloto", "",
    "| ID | Classe / tipo | Responsável | Agentes | Revisão | 1ª | Aceitos / pendentes | Provas | Correções | s | Tokens / cobertura | Base |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|",
  ];
  for (const r of pilot) {
    const a = r.entrega;
    lines.push("| " + [r.id, r.classe + " / " + r.tipo, r.responsavel, agents(r), a.resultado,
      a.primeira === null ? "n/d" : a.primeira ? "sim" : "não", a.atendidos.length + " / " + a.pendentes.length,
      a.evidencias.length, a.correcoes ?? "n/d", a.segundos ?? "n/d", (a.tokens ?? "n/d") + " / " + a.cobertura,
      r.base?.id ?? "n/d"].join(" | ") + " |");
  }
  const measuredChecks = rows.filter(r => r.validacoes?.length || r.incompletas?.length).slice(-10);
  if (measuredChecks.length) {
    lines.push("", "## Validações locais", "",
      "Execuções vinculadas por ID. A soma inclui falhas e pode incluir trabalho simultâneo. Não mede tempo total de entrega ou aprovação.",
      "", "| ID | Focos concluídos | Integrações concluídas | Falhas | Sem resumo | Soma (s) |", "|---|---|---|---|---|---|");
    for (const { id, validacoes = [], incompletas = [] } of measuredChecks) {
      const full = validacoes.filter(v => v.modo === "integracao").length;
      const seconds = validacoes.length ? number(sum(validacoes.map(v => v.ms)) / 1000) : "n/d";
      lines.push(`| ${id} | ${validacoes.length - full} | ${full} | ${validacoes.filter(v => !v.sucesso).length} | ${incompletas.length} | ${seconds} |`);
    }
    const browsers = measuredChecks.flatMap(r => (r.validacoes ?? []).filter(v => v.browser).map(v => [r.id, v.browser]));
    if (browsers.length) lines.push("", "| ID | Navegador · 1ª | Após reteste | Falhas | Ignorados | Tentativas |",
      "|---|---|---|---|---|---|", ...browsers.map(([id, b]) =>
        `| ${id} | ${b.primeira} | ${b.aposReteste} | ${b.falhas} | ${b.ignorados} | ${b.tentativas} |`));
  }
  const columns = " | N | 1ª tentativa | Evidências | Correções médias | Segundos médios | Tokens médios completos | Pendências |";
  const rule = "|---|---|---|---|---|---|---|---|";
  lines.push("", "## Contexto do Tech Lead", "",
    "Tokens da sessão principal por entrega. Cache já incluso na entrada. A primeira e a última entrada medem o tamanho das chamadas, sem atribuir causa ao crescimento.",
    "", "| ID | Respostas | Entrada | Cache | Fora do cache | Saída | Inicial | Final | Pico | Cobertura | Repetidas / leituras reconhecidas |",
    "|---|---|---|---|---|---|---|---|---|---|---|");
  for (const r of rows.slice(-10)) {
    lines.push(contextRow(r.id, r.coleta?.contextoLead, (r.contribuicoes[0] ?? r.entrega).cobertura));
  }
  lines.push("", "## Contexto dos especialistas", "",
    "Uma linha por instância delegada nas últimas dez entregas. Os tokens já integram a medição da equipe. Detalhes ausentes aparecem como n/d.",
    "", "| ID · agente · instância | Respostas | Entrada | Cache | Fora do cache | Saída | Inicial | Final | Pico | Cobertura | Repetidas / leituras reconhecidas |",
    "|---|---|---|---|---|---|---|---|---|---|---|");
  for (const r of rows.slice(-10)) {
    for (const [i, a] of r.contribuicoes.entries()) {
      if (i === 0 && a.agente === "tech-lead") continue;
      lines.push(contextRow(`${r.id} · ${a.agente} · ${a.instancia ?? i + 1}`, a.contexto, a.cobertura));
    }
  }
  lines.push("", "## Revisão de leituras repetidas", "",
    "A repetição é detectada automaticamente. A necessidade depende de revisão do contexto e de alterações entre leituras.", "");
  for (const r of rows.slice(-10)) {
    const count = Math.max(1, r.contribuicoes.length);
    for (let i = 0; i < count; i++) {
      const role = r.contribuicoes[i]?.agente ?? r.responsavel;
      lines.push(`- ${r.id} · ${role} #${i + 1} · ${readingSummary(r, i)}`);
    }
  }
  lines.push("", "## Economia observada frente a execução individual", "",
    "Somente tarefas anteriores do mesmo grupo, classe e tipo, com evidências e tokens completos. A comparação é observacional e depende da equivalência de escopo revisada.", "");
  for (const [i, r] of rows.entries()) {
    if (agents(r) <= 1) continue;
    const comparison = compareSolo(rows.slice(0, i), r);
    lines.push(comparison.economia == null ? `- ${r.id} · n/d · ${comparison.motivo} · n=${comparison.n}` :
      `- ${r.id} · ${number(comparison.economia)}% · n=${comparison.n} · individuais ${comparison.ids.join(", ")}`);
  }
  lines.push("", "## Execução no piloto", "", "| Modalidade" + columns, rule,
    ...[false, true].map(team => `| ${team ? "Delegada" : "Individual"} | ${summary(pilot.filter(r => (agents(r) > 1) === team).map(r => r.entrega))} |`),
    "", "## Comparabilidade e qualidade", "",
    "| Classe / tipo / modalidade" + columns, rule);
  const groups = Map.groupBy(pilot, r => r.classe + " / " + r.tipo + " / " + (agents(r) > 1 ? "delegada" : "individual"));
  for (const [label, entries] of groups) lines.push(`| ${label} | ${summary(entries.map(r => r.entrega))} |`);
  const equivalents = Map.groupBy(rows.filter(r => r.grupo), r => [r.classe, r.tipo, r.grupo].join(" / "));
  lines.push("", "## Comparação por grupo declarado", "",
    "Histórico de grupos definidos antes da execução. Orientação exploratória, sujeita à revisão de risco. A base formal do piloto permanece separada.", "");
  if (!equivalents.size) lines.push("Sem grupos de equivalência declarados.");
  for (const [label, entries] of equivalents) {
    lines.push("", "### " + label, "", "| Modalidade" + columns, rule);
    for (const delegated of [false, true]) {
      const subset = entries.filter(r => (agents(r) > 1) === delegated);
      lines.push(`| ${delegated ? "Delegada" : "Individual"} | ${summary(subset.map(r => r.entrega))} |`);
    }
    lines.push("", guidance(entries, entries[0].classe), "", "IDs " + entries.map(r => r.id).join(", "));
  }
  const hints = rows.slice(-10).flatMap(warnings);
  lines.push("", "## Medições das dez entregas mais recentes", "",
    "O tempo usa a janela do turno quando disponível. Marcos locais sem telemetria encerram no registro e excluem a resposta final.", "",
    "| ID | Agentes | Tempo (s) | Tokens | Cobertura |", "|---|---|---|---|---|");
  for (const r of rows.slice(-10)) {
    lines.push(`| ${r.id} | ${agents(r)} | ${r.entrega.segundos ?? "n/d"} | ${r.entrega.tokens ?? "n/d"} | ${r.entrega.cobertura} |`);
  }
  lines.push("", "## Sinais de contexto e consultas", "",
    ...(hints.length ? hints.map(h => "- " + h) : ["Sem alertas nos dados disponíveis."]));
  lines.push("", "Compare apenas dentro da mesma classe e tipo, conferindo risco, escopo e qualidade nos registros. Diferenças entre modalidades podem refletir a seleção de tarefas.",
    "", "## Alertas e coleta", "");
  for (const r of pilot) {
    const notices = [...(r.coleta?.avisos ?? ["coleta-manual"])];
    if (!r.entrega.evidencias.length || r.entrega.resultado !== "aprovado" ||
        r.contribuicoes.some(a => !a.evidencias.length || a.resultado !== "aprovado")) notices.push("rever qualidade");
    if (r.base?.correcoes != null && r.entrega.correcoes > r.base.correcoes) notices.push("retrabalho aumentou");
    if (r.base?.cobertura === "total" && fullTokens(r.entrega) > r.base.tokens) notices.push("tokens aumentaram");
    if (r.retomada === "insuficiente" || r.retomada === "parcial") notices.push("rever memória");
    lines.push(`- ${r.id} · ${notices.join(", ") || "sem alertas"} · retomada ${r.retomada ?? "n/d"}`);
  }
  lines.push(
    "", `## Histórico · ${rows.length} entrega${rows.length === 1 ? "" : "s"}`, "",
    "Uma avaliação por participação. Os totais de equipe são medidos separadamente.", "",
    "| Perfil" + columns, rule);
  const recurring = [];
  for (const profile of profiles.options) {
    const contributions = [];
    const failures = new Map();
    for (const r of rows) {
      const parts = r.contribuicoes.length ? r.contribuicoes : [{ ...r.entrega, agente: r.responsavel }];
      for (const a of parts.filter(p => p.agente === profile)) {
        contributions.push(a);
        for (const raw of a.falhas) {
          const tag = canonicalFailure(raw);
          if (!failures.has(tag)) failures.set(tag, new Set());
          failures.get(tag).add(r.id);
        }
      }
    }
    lines.push(`| ${profile} | ${summary(contributions)} |`);
    for (const [tag, ids] of failures) {
      if (ids.size >= 2) recurring.push(`- ${profile} · ${tag} · ${[...ids].join(", ")}`);
    }
  }
  const patterns = new Map();
  for (const r of rows) {
    for (const raw of [r.entrega, ...r.contribuicoes].flatMap(a => a.falhas)) {
      const tag = canonicalFailure(raw);
      if (!patterns.has(tag)) patterns.set(tag, new Set());
      patterns.get(tag).add(r.id);
    }
  }
  for (const [tag, ids] of patterns) {
    if (ids.size >= 2) recurring.push(`- Equipe · ${tag} · n=${ids.size} · ${[...ids].join(", ")} · conferir causa comum`);
  }
  lines.push("", "## Revisão do Tech Lead", "",
    "Falhas com a mesma etiqueta em duas ou mais demandas distintas exigem conferência das evidências e orientação.", "",
    ...(recurring.length ? recurring : ["Sem recorrência registrada."]),
    "", "Consulte [a análise do Tech Lead](REVISAO.md) e o [protocolo](../../docs/CODEX_TEAM.md). Os ensaios sintéticos ficam fora do piloto.", "");
  return lines.join("\n");
}

const review = `# Clube dos Gamers · Revisão do Tech Lead

Consulte [o placar](REPORT.md). Registre decisões com IDs, fontes, tamanho das amostras e limitações. Preserve a análise manual ao atualizar o placar.

## Ganhos comprovados e limites
Pendente de entregas reais.

## Perdas de qualidade, tempo ou custo
Pendente.

## Orientação, correções e substituições
Pendente.

## Quando a delegação compensou
Pendente de casos comparáveis ou benefício documentado.

## Práticas a manter ou ajustar
Revisar ao encerrar a décima demanda.
`;

function measured(entry, readMetrics, prepare = false) {
  let data;
  try { data = readMetrics(entry.coleta); } catch { return null; }
  if (!data || data.participantes.length === 0) return null;
  const out = structuredClone(entry);
  const { sessao, turno, avisos, auxiliaresExcluidos, participantes } = data;
  out.coleta = { sessao, turno, avisos, auxiliaresExcluidos };
  if (data.janela) out.coleta.janela = data.janela;
  if (participantes[0].agente === "tech-lead" && participantes[0].contexto)
    out.coleta.contextoLead = participantes[0].contexto;
  const assign = (target, { tokens, cobertura, segundos }) => Object.assign(target, { tokens, cobertura, segundos });
  assign(out.entrega, data);
  if (participantes.length > 1 && !out.contribuicoes.length && prepare) {
    out.contribuicoes = participantes.map((p, i) => ({
      agente: profiles.parse(p.agente), instancia: String(i + 1), resultado: "", primeira: null,
      correcoes: null, atendidos: [], pendentes: [], revisao: "", evidencias: [], falhas: [],
    }));
  }
  if (out.contribuicoes.length || participantes.length > 1) {
    if (out.contribuicoes.length !== participantes.length ||
        out.contribuicoes.some((a, i) => a.agente !== participantes[i].agente))
      throw Error("Confira a composição e a ordem dos participantes antes de medir.");
    out.contribuicoes.forEach((a, i) => {
      assign(a, participantes[i]);
      if (i && participantes[i].contexto) a.contexto = participantes[i].contexto;
      else delete a.contexto;
    });
  }
  return out;
}

function update(path, contents) {
  const temp = path + "." + process.pid + ".tmp";
  writeFileSync(temp, contents, { flag: "wx" });
  renameSync(temp, path);
}

export function run(args, dir = directory, readMetrics = dir === directory ? collect : () => null) {
  const [action = "relatorio", key, responsavel, classe, tipo] = args;
  const folder = join(dir, "entregas");
  mkdirSync(folder, { recursive: true });
  const json = value => JSON.stringify(value, null, 2) + "\n";
  const read = path => JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
  const files = readdirSync(folder).filter(f => f.endsWith(".json")).sort();
  const name = i => String(i + 1).padStart(6, "0") + ".json";
  const rows = files.map((file, i) => {
    if (file !== name(i)) throw Error("Confira a sequência de registros em entregas/");
    return read(join(folder, file));
  });
  validate(rows);

  function reconcile() {
    for (const [i, row] of rows.entries()) {
      if (!row.coleta?.avisos.some(a => ["turno-aberto-ou-incompleto", "filho-ausente", "leitura-incompleta"].includes(a))) continue;
      let next;
      try { next = measured(row, readMetrics); } catch { continue; }
      if (!next || next.entrega.segundos === null || next.entrega.tokens < row.entrega.tokens) continue;
      if (row.entrega.cobertura === "total" && next.entrega.cobertura !== "total") continue;
      const [checked] = validate([next]);
      update(join(folder, files[i]), json(checked));
      rows[i] = checked;
    }
  }

  // Resolve turnos encerrados antes de abrir a próxima demanda ou emitir o relatório.
  if (action === "nova" || action === "relatorio") reconcile();

  if (action === "consolidar" && args.length === 2) {
    const index = rows.findIndex(r => r.id === id.parse(key));
    if (index < 0 || !rows[index].coleta) throw Error("Entrega registrada sem vínculo de telemetria.");
    const next = measured(rows[index], readMetrics);
    if (!next || next.entrega.segundos === null || next.entrega.tokens < rows[index].entrega.tokens ||
        (rows[index].entrega.cobertura === "total" && next.entrega.cobertura !== "total"))
      throw Error("Telemetria ainda incompleta ou inferior à registrada.");
    validate(rows.map((r, i) => i === index ? next : r));
    update(join(folder, files[index]), json(next));
    run([], dir, readMetrics);
    return `${key} · telemetria consolidada`;
  }

  if ((action === "listar-leituras" && args.length === 2) || (action === "revisar-leitura" && args.length >= 6)) {
    const task = id.parse(key);
    const index = rows.findIndex(r => r.id === task);
    const path = index < 0 ? join(dir, "rascunho-" + task + ".json") : join(folder, files[index]);
    const row = read(path);
    if (row.id !== task || !row.coleta) throw Error("Demanda sem vínculo de telemetria.");
    const data = readMetrics(row.coleta);
    if (!data) throw Error("Telemetria indisponível.");
    if (action === "listar-leituras") return data.participantes.map((p, i) =>
      `${p.agente} #${i + 1} · ${p.repeticoes?.length ?? 0} repetição(ões) reconhecida(s)\n` +
      (p.repeticoes ?? []).map(v => `  consulta ${v.atual} repete ${v.primeira}`).join("\n")).join("\n");
    const [, , instance, current, classification, ...reason] = args;
    const participant = data.participantes[Number(instance) - 1];
    const repetition = participant?.repeticoes?.find(v => v.atual === Number(current));
    if (!repetition || !/^[1-9]\d*$/.test(instance) || !/^[1-9]\d*$/.test(current)) throw Error("Leitura não encontrada.");
    const review = { instancia: instance, ...repetition, classe: z.enum(["evitavel", "necessaria", "indeterminada"]).parse(classification),
      motivo: note.parse(reason.join(" ")) };
    row.revisoesLeituras ??= [];
    row.revisoesLeituras = row.revisoesLeituras.filter(v => v.instancia !== instance || v.atual !== repetition.atual);
    row.revisoesLeituras.push(review);
    if (index >= 0) { validate(rows.map((r, i) => i === index ? row : r)); update(path, json(row)); run([], dir, readMetrics); }
    else update(path, json(row));
    return `${task} · leitura ${instance}/${current} revisada`;
  }
  if (action === "nova" && (args.length === 5 || args.length === 6)) {
    const header = z.strictObject({ ...group, responsavel: profiles }).parse({ id: key, responsavel, classe, tipo });
    if (rows.some(r => [r.id, r.base?.id].some(v => v?.toLowerCase() === key.toLowerCase())))
      throw Error("Identificador já usado");
    const draft = {
      ...header, ...(args[5] !== undefined ? { grupo: id.parse(args[5]) } : {}), real: false, custoCentavos: null, base: null,
      marcos: { inicio: Date.now(), fim: null },
      entrega: { resultado: "", primeira: null, correcoes: null, atendidos: [], pendentes: [],
        segundos: null, tokens: null, cobertura: "desconhecida", evidencias: [], revisao: "", falhas: [] },
      contribuicoes: [],
    };
    const path = join(dir, "rascunho-" + key + ".json");
    draft.retomada = null;
    const initial = measured(draft, readMetrics, true);
    writeFileSync(path, json(initial ?? draft), { flag: "wx" });
    if (dir === directory) console.log(previous(rows, draft));
    return path;
  }
  if ((action === "medir" && args.length === 2) || (action === "fase" && args.length === 3)) {
    const path = join(dir, "rascunho-" + id.parse(key) + ".json");
    if (rows.some(r => r.id.toLowerCase() === key.toLowerCase())) throw Error("Demanda já registrada");
    const draft = read(path);
    if (draft.id !== key) throw Error("ID diferente do rascunho");
    if (action === "medir") {
      const result = measured(draft, readMetrics, true);
      if (!result) throw Error("Sem telemetria disponível para o projeto. Preserve o registro manual.");
      update(path, json(result));
      return [`${key} · ${result.entrega.tokens ?? "n/d"} tokens · ${result.entrega.cobertura} · ${agents(result)} participante(s)`,
        ...warnings(result)].join("\n");
    }
    const phase = z.enum(["coordenacao", "correcao", "fim"]).parse(args[2]);
    const now = Date.now();
    draft.fases ??= [];
    const last = draft.fases.at(-1);
    if (last && last.fim === null) last.fim = now;
    else if (phase === "fim") throw Error("Sem fase aberta");
    if (phase !== "fim") draft.fases.push({ tipo: phase, inicio: now, fim: null });
    update(path, json(draft));
    return key + " · " + phase;
  }
  if (action === "registrar" && args.length === 2) {
    let entry = read(join(dir, "rascunho-" + id.parse(key) + ".json"));
    if (entry.id !== key) throw Error("ID diferente do rascunho");
    for (const assessment of [entry.entrega, ...entry.contribuicoes])
      assessment.falhas = [...new Set(assessment.falhas.map(canonicalFailure))];
    if (entry.marcos?.fim === null) entry.marcos.fim = Date.now();
    if (!entry.coleta && entry.entrega.segundos === null && entry.marcos)
      entry.entrega.segundos = (entry.marcos.fim - entry.marcos.inicio) / 1000;
    const checks = join(dir, "validacoes", key);
    let runs = [];
    try { runs = readdirSync(checks).filter(name => name.startsWith("validacao-")).sort(); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    if (runs.length) {
      entry.validacoes = [];
      entry.incompletas = [];
    }
    for (const pasta of runs) {
      let summary;
      try { summary = read(join(checks, pasta, "resumo.json")); }
      catch (error) {
        if (error.code !== "ENOENT") throw error;
        entry.incompletas.push(pasta);
        continue;
      }
      const { id: task, ...result } = summary;
      if (task !== key) throw Error("Validação de outra tarefa");
      entry.validacoes.push(validation.parse({ ...result, pasta }));
    }
    if (entry.coleta) {
      const current = measured(entry, readMetrics);
      if (!current) throw Error("Coleta indisponível. Confira a fonte ou remova coleta e use dados manuais.");
      entry = current;
    }
    const rowsWithEntry = validate([...rows, entry]);
    const accepted = rowsWithEntry.at(-1);
    writeFileSync(join(folder, name(rows.length)), json(accepted), { flag: "wx" });
    rows.push(accepted);
  } else if (action === "relatorio" && args.length <= 1) {
    // A resposta final só aparece na coleta de uma execução posterior.
  } else {
    throw Error("Use relatorio, nova ID PERFIL CLASSE TIPO, medir ID, fase ID TIPO ou registrar ID");
  }
  try {
    writeFileSync(join(dir, "REVISAO.md"), review, { flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  const path = join(dir, "REPORT.md");
  writeFileSync(path, report(rows));
  return `Piloto real · ${Math.min(rows.length, 10)}/10 · ${path}`;
}

if (import.meta.main) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
