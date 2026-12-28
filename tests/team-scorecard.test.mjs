import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { compareSolo, report, run, validate } from "../scripts/team-scorecard.mjs";

function avaliacao() {
  return {
    resultado: "aprovado", primeira: true, correcoes: 0,
    atendidos: ["a"], pendentes: [], segundos: 10, tokens: 80, cobertura: "total",
    evidencias: ["teste passou"], revisao: "ok", falhas: [],
  };
}

function tarefa(n = 1) {
  return {
    id: `T${n}`, real: true, classe: "simples", tipo: "docs", responsavel: "tech-lead",
    custoCentavos: 0, entrega: avaliacao(), contribuicoes: [],
    base: { id: `B${n}`, real: true, classe: "simples", tipo: "docs", fonte: "registro anterior",
      correcoes: 2, tokens: 100, cobertura: "total" },
  };
}

test("placar separa execuções, falhas e interrupções sem fabricar aceite ou provas", t => {
  const dir = mkdtempSync(join(tmpdir(), "clube-validacoes-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = run(["nova", "T1", "tech-lead", "simples", "docs"], dir);
  const entry = tarefa();
  entry.entrega.evidencias = [];
  entry.entrega.primeira = null;
  writeFileSync(path, JSON.stringify(entry));
  function check(name, data) {
    const folder = join(dir, "validacoes", "T1", "validacao-" + name);
    mkdirSync(folder, { recursive: true });
    if (data) writeFileSync(join(folder, "resumo.json"), JSON.stringify(data));
  }
  check("a", { id: "T1", modo: "foco", sucesso: false, ms: 500 });
  check("b");
  check("c", { id: "T2", modo: "integracao", sucesso: true, ms: 1000 });
  assert.throws(() => run(["registrar", "T1"], dir), /outra tarefa/);
  check("c", { id: "T1", modo: "integracao", sucesso: true, ms: 1000 });
  run(["registrar", "T1"], dir);
  run([], dir);
  assert.ok(readFileSync(join(dir, "REPORT.md"), "utf8").includes("| T1 | 1 | 1 | 1 | 1 | 1,5 |"));
  const saved = JSON.parse(readFileSync(join(dir, "entregas", "000001.json")));
  assert.deepEqual(saved.entrega, entry.entrega);
});

function equipe() {
  const registro = tarefa();
  registro.classe = registro.base.classe = "complexa";
  registro.contribuicoes = ["tech-lead", "qa-seguranca"].map(agente => ({ agente, ...avaliacao() }));
  return registro;
}

test("falhas equivalentes são agrupadas no relatório sem duplicar etiquetas", t => {
  const dir = mkdtempSync(join(tmpdir(), "clube-etiquetas-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [n, tags] of [[1, ["teste-fixture", "fixture-teste"]], [2, ["fixture-teste"]]]) {
    const path = run(["nova", `T${n}`, "tech-lead", "simples", "docs"], dir);
    const row = tarefa(n);
    row.entrega.falhas = tags;
    writeFileSync(path, JSON.stringify(row));
    run(["registrar", `T${n}`], dir);
  }
  run([], dir);
  const report = readFileSync(join(dir, "REPORT.md"), "utf8");
  assert.match(report, /fixture-teste[^\n]*T1[^\n]*T2/);
  assert.doesNotMatch(report, /teste-fixture/);
});

test("economia individual exige grupo, condições equivalentes e cobertura completa", () => {
  const solo = tarefa(1), delegated = equipe();
  delegated.id = "T2";
  solo.base = delegated.base = null;
  solo.classe = delegated.classe;
  const conditions = { escopo: "documentação", risco: "baixo", modelo: "mesmo", cache: "frio", janela: "turno" };
  for (const row of [solo, delegated]) { row.grupo = "rotina"; row.comparabilidade = conditions; }
  solo.entrega.tokens = 100;
  delegated.entrega.tokens = 80;
  assert.deepEqual(compareSolo([solo], delegated), { n: 1, ids: ["T1"], referencia: 100, economia: 20 });
  assert.equal(compareSolo([{ ...solo, comparabilidade: { ...conditions, risco: "alto" } }], delegated).n, 0);
  delegated.entrega.cobertura = "parcial";
  assert.equal(compareSolo([solo], delegated).economia, undefined);
  assert.match(report([solo, delegated]), /T2 · n\/d/);
});

test("revisão de leituras registra classificação e rejeita índices inválidos", t => {
  const dir = mkdtempSync(join(tmpdir(), "clube-leituras-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const row = equipe();
  row.coleta = { sessao: "10000000-0000-4000-8000-000000000000", turno: "20000000-0000-4000-8000-000000000000",
    avisos: [], auxiliaresExcluidos: 0 };
  row.contribuicoes[1].contexto = { respostas: 1, entrada: 70, cache: 50, saida: 10, inicial: 70,
    final: 70, pico: 70, consultas: 4, repetidas: 1 };
  const source = () => ({ participantes: [{ agente: "tech-lead" }, { agente: "qa-seguranca", repeticoes: [{ primeira: 1, atual: 4 }] }] });
  const path = run(["nova", "T1", "tech-lead", "complexa", "docs"], dir);
  writeFileSync(path, JSON.stringify(row));
  assert.match(run(["listar-leituras", "T1"], dir, source), /consulta 4 repete 1/);
  assert.throws(() => run(["revisar-leitura", "T1", "2", "3", "evitavel", "sem edição"], dir, source));
  run(["revisar-leitura", "T1", "2", "4", "evitavel", "consulta repetida sem edição"], dir, source);
  const updated = JSON.parse(readFileSync(path));
  assert.equal(updated.revisoesLeituras[0].classe, "evitavel");
  assert.match(report([updated]), /1 evitáveis/);
  updated.revisoesLeituras[0].atual = 5;
  assert.throws(() => validate([updated]));
});

test("placar aceita métricas desconhecidas explícitas e exige todos os campos", () => {
  const registro = tarefa();
  registro.custoCentavos = null;
  registro.base = null;
  Object.assign(registro.entrega, {
    primeira: null, correcoes: null, segundos: null, tokens: null, cobertura: "desconhecida",
  });
  assert.deepEqual(validate([registro]), [registro]);
  for (const [bloco, obter] of Object.entries({
    tarefa: item => item, base: item => item.base, entrega: item => item.entrega,
    participante: item => item.contribuicoes[0],
  })) {
    for (const campo of Object.keys(obter(equipe()))) {
      const item = equipe();
      delete obter(item)[campo];
      assert.throws(() => validate([item]), `${bloco} sem ${campo}`);
    }
  }
});

test("placar rejeita registro fictício, domínios inválidos, evidência vazia e contagens inválidas", () => {
  for (const campos of [{ real: false }, { classe: "urgente" }, { responsavel: "visitante" }, { custoCentavos: -1 }]) {
    assert.throws(() => validate([{ ...tarefa(), ...campos }]), JSON.stringify(campos));
  }
  for (const campos of [
    { resultado: "aceitável" }, { evidencias: [" "] }, { revisao: "" },
    { tokens: -1 }, { tokens: 0.5 }, { segundos: -1 }, { cobertura: "estimada" }, { primeira: "sim" },
    { tokens: null, cobertura: "total" }, { tokens: null, cobertura: "parcial" },
  ]) {
    const item = tarefa();
    Object.assign(item.entrega, campos);
    assert.throws(() => validate([item]), JSON.stringify(campos));
  }
});

test("placar impede duplicar tarefas e reutilizar bases ou comparar tarefas incompatíveis", () => {
  const a = tarefa(1), b = tarefa(2);
  assert.throws(() => validate([a, { ...b, id: a.id }]));
  assert.throws(() => validate([a, { ...b, base: a.base }]));
  for (const campos of [{ real: false }, { classe: "critica" }, { tipo: "api" }, { fonte: " " }, { tokens: -1 }]) {
    assert.throws(() => validate([{ ...a, base: { ...a.base, ...campos } }]), JSON.stringify(campos));
  }
});

test("placar rejeita aceite incoerente na entrega e em cada contribuição", () => {
  for (const campos of [{ correcoes: 1 }, { pendentes: ["b"] }, { resultado: "ajuste", pendentes: ["b"] }]) {
    for (const alvo of ["entrega", "participante"]) {
      const item = equipe();
      Object.assign(alvo === "entrega" ? item.entrega : item.contribuicoes[1], campos);
      assert.throws(() => validate([item]), `${alvo} com ${JSON.stringify(campos)}`);
    }
  }
});

test("placar exige participantes distintos e inclui o responsável na equipe", () => {
  const item = equipe();
  assert.deepEqual(validate([item]), [item]);
  const [lider, qa] = item.contribuicoes;
  assert.throws(() => validate([{ ...item, contribuicoes: [lider, qa, qa] }]));
  assert.throws(() => validate([{ ...item, responsavel: "documentacao" }]));
});

test("placar vazio informa amostra zero, sem inventar economia", () => {
  const md = report([]);
  assert.match(md, /Piloto real · 0\/10/);
  assert.match(md, /Histórico · 0 entregas/);
  assert.match(md, /\| tech-lead \| 0 \|/);
  assert.match(md, /\| Economia de tokens \| n\/d \(n=0\) \|/);
  assert.doesNotMatch(md, /NaN|Infinity/);
});

test("contexto no placar confere o total do líder, sem inventar cache em registros antigos", () => {
  const r = equipe();
  r.entrega.tokens = 160;
  r.coleta = {
    sessao: "10000000-0000-4000-8000-000000000000", turno: "20000000-0000-4000-8000-000000000000",
    avisos: [], auxiliaresExcluidos: 0,
    contextoLead: { respostas: 2, entrada: 70, cache: 50, saida: 10, inicial: 30, final: 40, pico: 40 },
  };
  assert.ok(report([r]).includes("| T1 | 2 | 70 | 50 | 20 | 10 | 30 | 40 | 40 | total |"));
  r.coleta.contextoLead.cache = null;
  assert.ok(report([r]).includes("| T1 | 2 | 70 | n/d | n/d |"));
  r.coleta.contextoLead.saida++;
  assert.throws(() => validate([r]));
});

test("placar usa pares com tokens totais e calcula retrabalho de forma independente", () => {
  const total = tarefa(1), parcial = tarefa(2), incerta = tarefa(3);
  total.base.correcoes = null;
  Object.assign(parcial.entrega, { cobertura: "parcial", tokens: 5, primeira: false, correcoes: 1 });
  incerta.base.correcoes = null;
  Object.assign(incerta.entrega, { cobertura: "desconhecida", tokens: 500 });
  const md = report([total, parcial, incerta]);
  assert.match(md, /\| Economia de tokens \| 20,0% \(n=1\) \|/);
  assert.match(md, /\| Redução de retrabalho \| 50,0% \(n=1\) \|/);
  assert.match(report([parcial, incerta]), /\| Economia de tokens \| n\/d \(n=0\) \|/);
});

test("coleta individualiza instâncias do mesmo especialista e preserva o total da equipe", t => {
  const dir = mkdtempSync(join(tmpdir(), "clube-contextos-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const participantes = ["tech-lead", "qa-seguranca", "qa-seguranca"].map((agente, i) => {
    const entrada = 70 + i * 10;
    return {
      agente, tokens: entrada + 10, segundos: 10, cobertura: "total",
      contexto: { respostas: 1, entrada, saida: 10, cache: i === 2 ? null : 50,
        inicial: entrada, final: entrada, pico: entrada },
    };
  });
  const source = () => ({
    sessao: "10000000-0000-4000-8000-000000000000", turno: "20000000-0000-4000-8000-000000000000",
    avisos: [], auxiliaresExcluidos: 0, tokens: 270, cobertura: "total", segundos: 10, participantes,
  });
  const draft = run(["nova", "T1", "tech-lead", "complexa", "docs"], dir, source);
  const data = JSON.parse(readFileSync(draft));
  data.real = true;
  data.entrega = avaliacao();
  for (const a of data.contribuicoes) Object.assign(a, avaliacao());
  writeFileSync(draft, JSON.stringify(data));
  run(["registrar", "T1"], dir, source);
  const r = JSON.parse(readFileSync(join(dir, "entregas", "000001.json")));
  assert.equal(r.entrega.tokens, 270);
  assert.equal(r.contribuicoes[0].contexto, undefined);
  const md = report([r]);
  assert.ok(md.includes("T1 · qa-seguranca · 2 | 1 | 80 | 50 | 30 | 10 | 80 | 80 | 80 | total"));
  assert.ok(md.includes("T1 · qa-seguranca · 3 | 1 | 90 | n/d | n/d | 10"));
  r.contribuicoes[1].contexto.saida++;
  assert.throws(() => validate([r]));
  delete r.contribuicoes[1].contexto;
  assert.ok(report([r]).includes("T1 · qa-seguranca · 2 | n/d"));
});

test("placar contabiliza uma entrega da equipe e uma participação por agente", () => {
  const md = report([equipe()]);
  assert.match(md, /Piloto real · 1\/10/);
  assert.match(md, /Histórico · 1 entrega\b/);
  assert.match(md, /\| tech-lead \| 1 \|/);
  assert.match(md, /\| qa-seguranca \| 1 \|/);
  assert.match(md, /\| Economia de tokens \| 20,0% \(n=1\) \|/);
});

test("placar fixa o piloto nas primeiras dez entregas e preserva o histórico posterior", () => {
  const registros = Array.from({ length: 11 }, (_, i) => tarefa(i + 1));
  registros[10].entrega.tokens = 1000;
  const md = report(validate(registros));
  assert.match(md, /Piloto real · 10\/10/);
  assert.match(md, /Histórico · 11 entregas/);
  assert.match(md, /\| Economia de tokens \| 20,0% \(n=10\) \|/);
});

test("placar distingue falta de evidência, aprovação desconhecida e base não mensurável", () => {
  const a = tarefa(1), b = tarefa(2);
  Object.assign(a.entrega, { evidencias: [], primeira: null, resultado: "insuficiente" });
  a.base.cobertura = "parcial";
  b.base.tokens = 0;
  const md = report([a, b]);
  assert.match(md, /Entregas com evidências \| 50,0% \(n=2\)/);
  assert.match(md, /Aprovação na primeira tentativa \| 100,0% \(n=1\)/);
  assert.match(md, /Economia de tokens \| n\/d \(n=1\)/);
});

test("recorrência exige tarefas distintas e preserva substituições no mesmo perfil", () => {
  const a = equipe(), b = tarefa(2);
  a.contribuicoes[0].falhas = b.entrega.falhas = ["escopo"];
  a.contribuicoes.push({ ...a.contribuicoes[0], instancia: "segunda" });
  assert.match(report([a]), /Sem recorrência registrada/);
  assert.match(report([a, b]), /tech-lead · escopo · T1, T2/);
});

test("recorrência de equipe cruza papéis uma vez por tarefa", () => {
  const a = equipe(), b = tarefa(2);
  a.entrega.falhas = a.contribuicoes[1].falhas = b.entrega.falhas = ["escopo"];
  assert.doesNotMatch(report([a]), /Equipe · escopo/);
  assert.match(report([a, b]), /Equipe · escopo · n=2 · T1, T2/);
});

test("orientação exige equivalência declarada, qualidade, cobertura e ambas as modalidades", () => {
  const rows = Array.from({length: 6}, (_, index) => {
    const row = tarefa(index + 1);
    row.grupo = "rotina";
    if (index >= 3) {
      row.contribuicoes = equipe().contribuicoes;
      Object.assign(row.entrega, { segundos: 8, tokens: 60 });
    }
    return row;
  });
  assert.match(report(rows), /Considerar delegação/);
  rows[5].grupo = "outra";
  assert.doesNotMatch(report(rows), /Considerar delegação/);
  rows[5].grupo = "rotina";
  rows[5].entrega.cobertura = "parcial";
  assert.match(report(rows), /Revisar qualidade/);
  rows[5].entrega.cobertura = "total";
  rows[5].entrega.primeira = false;
  rows[5].entrega.correcoes = 1;
  assert.match(report(rows), /Sem vantagem consistente/);
  for (const r of rows) { r.classe = r.base.classe = "critica"; }
  assert.match(report(rows), /Revisão independente obrigatória/);
});

test("fluxo local rejeita rascunho, duplicata e caminho externo e preserva revisão manual", t => {
  const dir = mkdtempSync(join(tmpdir(), "clube-placar-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  run([], dir);
  const manual = join(dir, "REVISAO.md");
  writeFileSync(manual, "notas");
  const args = ["nova", "T1", "tech-lead", "simples", "docs"];
  const draft = run(args, dir);
  assert.throws(() => run(args, dir));
  assert.throws(() => run(["registrar", "../fora"], dir));
  assert.throws(() => run(["registrar", "T1"], dir));
  writeFileSync(draft, JSON.stringify(tarefa()));
  assert.match(run(["registrar", "T1"], dir), /1\/10/);
  assert.throws(() => run(["registrar", "T1"], dir));
  assert.match(run([], dir), /1\/10/);
  assert.equal(readFileSync(manual, "utf8"), "notas");
});

test("relatório consolida uma vez após fechamento sem sobrescrever revisão ou buscar outro turno", t => {
  const dir = mkdtempSync(join(tmpdir(), "clube-turno-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sessao = "10000000-0000-4000-8000-000000000000";
  const turno = "20000000-0000-4000-8000-000000000000";
  const source = (closed = false) => binding => {
    if (binding) assert.equal(binding.turno, turno);
    const measures = { tokens: closed ? 80 : 50, segundos: closed ? 7 : null, cobertura: closed ? "total" : "parcial" };
    return { ...measures, sessao, turno, auxiliaresExcluidos: 0, avisos: closed ? [] : ["turno-aberto-ou-incompleto"],
      participantes: [{ agente: "tech-lead", ...measures }] };
  };
  const draft = run(["nova", "T1", "tech-lead", "simples", "docs"], dir, source());
  run(["fase", "T1", "coordenacao"], dir);
  const row = { ...JSON.parse(readFileSync(draft)), ...tarefa() };
  writeFileSync(draft, JSON.stringify(row));
  assert.throws(() => run(["registrar", "T1"], dir, source()));
  run(["fase", "T1", "fim"], dir);
  run(["registrar", "T1"], dir, source());
  const read = () => JSON.parse(readFileSync(join(dir, "entregas", "000001.json")));
  assert.equal(read().entrega.tokens, 50);
  run([], dir, source(true));
  assert.equal(read().entrega.tokens, 80);
  assert.equal(read().entrega.segundos, 7);
  assert.equal(read().entrega.revisao, "ok");
  assert.equal(read().fases.length, 1);
  assert.throws(() => validate([read(), { ...tarefa(2), coleta: read().coleta }]));
  let calls = 0;
  run([], dir, () => calls++);
  assert.equal(calls, 0);
});

test("marcos locais medem a janela até o registro sem telemetria", t => {
  const dir = mkdtempSync(join(tmpdir(), "clube-marcos-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = run(["nova", "T1", "tech-lead", "simples", "docs"], dir);
  const draft = JSON.parse(readFileSync(path));
  const row = { ...draft, ...tarefa(), marcos: { inicio: Date.now() - 2000, fim: null } };
  row.entrega.segundos = null;
  writeFileSync(path, JSON.stringify(row));
  run(["registrar", "T1"], dir);
  const saved = JSON.parse(readFileSync(join(dir, "entregas", "000001.json")));
  assert.equal(saved.entrega.segundos, (saved.marcos.fim - saved.marcos.inicio) / 1000);
});
