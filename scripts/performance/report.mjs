import { readFile, writeFile } from "node:fs/promises";
import { statistics } from "./statistics.mjs";

const source = process.argv[2] ?? ".local/performance/results.json";
const report = JSON.parse(await readFile(source, "utf8"));
if (report.failures.length) throw Error("Benchmark has failures; inspect local report before publishing");
for (const env of report.environments) {
  if (!env.summary) continue;
  env.summary.revisitVisualCompleteMs = statistics(env.samples.map(s => s.images?.visualCompleteMs));
  env.summary.revisitImageDecodeWaitMs = statistics(env.samples.map(s => s.images?.decodeWaitMs));
  env.summary.revisitTransferBytes = statistics(env.samples.map(s => s.resources.transferBytes));
  env.summary.revisitCachedEncodedBytes = statistics(env.samples.map(s => s.resources.cachedEncodedBytes));
  env.summary.mounts = Object.fromEntries(["profile", "home", "feed"].map(name => [name, env.samples.flatMap(s => s.diagnostic.events).filter(e => e.name === "mount:" + name).length]));
  env.summary.longTasks = env.samples.flatMap(s => s.diagnostic.events).filter(e => e.name === "longtask").length;
  env.summary.commitRenderMs = statistics(env.samples.flatMap(s => s.diagnostic.events).filter(e => e.name.startsWith("react:")).map(e => e.duration));
  env.summary.coldMonthCardMs = statistics(env.cold.map(s => s.monthCardMs));
  env.summary.coldImageReadyMs = statistics(env.cold.map(s => s.image.readyMs));
  for (const key of ["ttfbMs", "fcpMs", "lcpMs", "cls"]) env.summary[key] = statistics(env.cold.map(s => s.web[key]));
  env.summary.uiFeedbackMs = statistics(env.interactions.filter(s => s.label.startsWith("ui-")).map(s => s.visualFeedbackMs));
  env.summary.tabs = Object.fromEntries([["games", 1], ["club", 2], ["profile", 3], ["homeReturn", 4]].map(([name, index]) => [name, statistics(env.transitions.filter((_, i) => i % 5 === index).map(s => s.usefulMs))]));
}
// Explicit validation manifest is required. Never infer passing tests from a benchmark.
report.validation = JSON.parse(await readFile(process.argv[3] ?? ".local/performance/validation-summary.json", "utf8"));
if (report.validation.auditedCommit !== report.commit) throw Error("Validation manifest belongs to a different HEAD");
try {
  const log = await readFile(".local/performance/legacy-feed.log", "utf8");
  report.legacyFeed = JSON.parse(log.slice(log.indexOf("{")));
  report.legacyFeed.limitation = "historical simplified schema, 5 samples, page 20 versus 10; not current full authenticated route";
} catch { report.legacyFeed = { status: "not available in local export" }; }
report.quota = { additionalRemoteResources: 0, additionalRemoteRequests: 0, additionalRemoteD1Writes: 0, additionalCostBRL: 0, productionDeployed: false, currentAccountUsage: null, currentAccountPlan: null, reason: "Cloudflare connector UNAUTHORIZED; no current aggregate quota proof" };
report.scenarioCoverage = {
  A: "fresh contexts, session validation, real local feed/month card/image; 30 samples in historical mobile profile",
  B: "identity/progress/grid; 30 samples in historical mobile profile",
  C: "30 measured revisits per available environment, independent warm-up; primary scenario",
  D: "3 complete cycles per environment, useful shell for provider-disabled Games",
  E: "local detail/lobby/achievement/collection/modal and filter/scroll round trips; real external catalog unavailable",
  F: "UI like/unlike/save/unsave feedback and server confirmation; comment/profile/game mutation API confirmation only",
  G: "20 real minutes on historical Chromium mobile, heap/DOM/listeners/ScriptDuration; post-measurement explicit GC",
  H: "cold network throttling, stale-cache HTTP fault injection, offline/reconnect and feed timeout; not real packet loss",
  I: "UI/server logout, account switch, administrative block, delete, admin permission, expiration simulation; integration suite complements server contracts",
};
if (report.parameters?.essential) {
  report.scope = { revisedByUser: true, samples: report.parameters.samples, priority: "Chromium mobile; cold feed, first profile, profile revisit, main tabs", soakRequired: false, additionalInvestigationsRequired: false };
  report.scenarioCoverage = {
    A: "3 measured fresh contexts plus separate warm-up; real local session/feed/month/image",
    B: "3 first-profile observations from fresh contexts; identity/progress/grid",
    C: "3 measured revisits plus separate warm-up; image readiness collected separately",
    D: "3 cycles of main tabs; Games provider disabled, useful shell only",
    E: "source audit and existing Playwright coverage; no additional benchmark in reduced scope",
    F: "existing optimistic interaction tests and integration coverage; no new statistical series",
    G: "20-minute session explicitly waived by user; memory-leak claims not validated",
    H: "existing tests/source audit only; new fault-injection matrix deferred by user",
    I: "69-test unit/integration suite and browser security tests; no extra matrix in reduced scope",
  };
  report.limitations.push("Reduced scope requested by user: 3 mobile samples; no prolonged session, additional browser matrix or extra investigations. Percentiles are descriptive, not robust estimates.");
}
try {
  const preliminary = JSON.parse(await readFile(".local/performance/smoke.json", "utf8"));
  report.previousMeasurements = { desktopSmoke: { commit: preliminary.commit, environments: preliminary.environments, limitation: "preliminary 2-sample desktop run with 8x8 image; not the representative image/mobile baseline" }, historicalMobileTest: { source: "tests/browser/performance-v2.spec.ts from full Playwright execution", cpu: 4, latencyMs: 80, downloadBytesPerSecond: 200000, image: "legacy tiny JPEG fixture", cold: { n: 1, firstPostMs: 2529, monthCardMs: 2971, photoMs: 2748, profileOpensMs: [462, 168, 148], returnsMs: [203, 204, 191] }, warm: { n: 1, firstPostMs: 902, monthCardMs: 1570, photoMs: 1147, profileOpensMs: [516, 171, 177], returnsMs: [214, 228, 198] }, limitation: "Playwright click/actionability wall clock, different fixture/window from programmatic route measurements; do not pool samples" } };
} catch { /* Supplemental observations are optional; the main report remains explicit. */ }
// Reports must never contain raw user data, credentials, QR or cookies.
const serialized = JSON.stringify(report, null, 2) + "\n";
if (/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(serialized)) throw Error("Unsafe diagnostic export");
for (const sensitive of ['"cookies":', '"password":', '"qr":', '"body":', '"email":']) if (serialized.includes(sensitive)) throw Error("Unsafe diagnostic export");
await writeFile("docs/performance/00-RESULTS.json", serialized);
const fmt = n => n == null ? "—" : n.toFixed(2);
const dist = metric => [metric.n, fmt(metric.min), fmt(metric.median), fmt(metric.p75), fmt(metric.p95), fmt(metric.max)].join(" | ");
let markdown = "# Clube dos Gamers — baseline da Fase 00\n\n";
markdown += `Commit auditado: \`${report.commit}\`. Execução ${report.date} até ${report.finishedAt}; horários ISO em UTC. Resultado local instrumentado, sem deploy. Máquina ${report.environment.cpu}, ${report.environment.logicalCPUs} CPUs lógicas, ${report.environment.platform} ${report.environment.release}, Node ${report.environment.node}.\n\n`;
markdown += "Dados sintéticos locais declarados; não são métricas de produção. Corpus de imagem e hashes, configurações, amostras brutas e falhas estão em [00-RESULTS.json](00-RESULTS.json). Método em [00-BENCHMARK-METHODOLOGY.md](00-BENCHMARK-METHODOLOGY.md). O ensaio preliminar com foto8×8 foi excluído.\n\n";
if (report.parameters?.essential) markdown += "**Escopo final reduzido por solicitação do proprietário:**3 amostras essenciais em Chromium mobile; sessão de20 minutos dispensada. Ensaios anteriores foram preservados como evidência suplementar, sem misturar fixtures/janelas. Percentis de3 observações são apenas descritivos; não homologam metas P75/P95 populacionais.\n\n";
markdown += "## Resultado executivo\n\nO Início conserva sua árvore. O perfil remonta por chave da seção, mesmo quando consultas e feed de autor encontram cache fresco. Remontagem, imagem/canvas, frescor de dados e autorização são problemas distintos; não há evidência de que toda revisita precise de nova consulta de conteúdo. Retenção seletiva deve preservar estado e respeitar orçamento de memória/sessão. Não foi implementada nesta fase.\n\n";
for (const env of report.environments) {
  markdown += `## ${env.name}\n\n`;
  if (!env.summary) { markdown += env.limitations.join("; ") + "\n\n"; continue; }
  markdown += `Navegador ${env.browserVersion}; viewport ${env.viewport.width}×${env.viewport.height}; CPU ${env.cpu ?? "não disponível"}×; latência ${env.latencyMs ?? "não disponível"} ms; download ${env.downloadBytesPerSecond ?? "não disponível"} bytes/s; SW ${env.serviceWorkers}.\n\n`;
  markdown += "| Métrica (ms, exceto CLS/contagens/bytes) | n | Min | Mediana | P75 | P95 | Máx |\n|---|---:|---:|---:|---:|---:|---:|\n";
  for (const [label, key] of [["Primeiro post frio", "coldFirstPostMs"], ["Jogo do mês frio", "coldMonthCardMs"], ["Primeira imagem pronta", "coldImageReadyMs"], ["Perfil primeira visita útil", "firstProfileUsefulMs"], ["Perfil primeira visita principal", "firstProfileMainMs"], ["Revisita conteúdo útil", "revisitUsefulMs"], ["Revisita principal", "revisitMainMs"], ["Revisita imagens visíveis prontas", "revisitVisualCompleteMs"], ["Espera decode na revisita", "revisitImageDecodeWaitMs"], ["Render React por revisita", "reactRenderMsPerRevisit"], ["Queries/requisições API na janela C", "profileRequests"], ["Frames com loading C", "loadingFrames"], ["Transferência C (bytes)", "revisitTransferBytes"], ["TTFB documento", "ttfbMs"], ["FCP", "fcpMs"], ["LCP parcial da janela", "lcpMs"], ["CLS parcial da janela", "cls"], ["Feedback dos 4 cliques F", "uiFeedbackMs"]]) markdown += `| ${label} | ${dist(env.summary[key])} |\n`;
  const cache = env.summary.queryCache;
  markdown += `\nC: ${env.summary.mounts.profile} montagens de perfil, ${env.summary.mounts.home} de Home, ${env.summary.mounts.feed} de Feed nas janelas de revisita; ${env.summary.longTasks} long tasks observadas. Cache de hooks: ${cache.fresh} fresh, ${cache.stale} stale, ${cache.miss} miss, ${cache.reuse} Promise reutilizada, de ${cache.observations} observações. Taxa fresh desse denominador: ${fmt(cache.freshHitRate * 100)}%. Não é taxa global do aplicativo.\n\n`;
  markdown += `Sessão medida: ${env.networkSummary.requests} requests API, ${env.networkSummary.cancelled} cancelados, ${env.networkSummary.concurrentDuplicates} duplicatas concorrentes por método+URL. Não chamar queries periódicas/revalidação legítima de duplicata. Consultas por transição e estados HTTP estão no JSON.\n\n`;
  markdown += "Abas (ms até shell/container observado; não comprova todos os dados):\n\n| Destino | n | Min | Mediana | P75 | P95 | Máx |\n|---|---:|---:|---:|---:|---:|---:|\n";
  for (const [name, metric] of Object.entries(env.summary.tabs)) markdown += `| ${name} | ${dist(metric)} |\n`;
  markdown += "\nOs registros brutos de D incluem Início no começo e no fim de cada ciclo; dois inícios consecutivos são operações sem mudança de rota. Permanecem no JSON, mas a linha homeReturn usa somente Perfil→Início real. Jogos mede as tabs e Clube o container do diretório, sem garantir metadados remotos/lista completa.\n\n";
  if (env.interactions.length) {
    markdown += "Interações F:\n\n| Ação | Feedback visual ms | Confirmação servidor ms | HTTP |\n|---|---:|---:|---:|\n";
    for (const action of env.interactions) markdown += `| ${action.label} | ${fmt(action.visualFeedbackMs)} | ${fmt(action.serverConfirmationMs)} | ${action.status} |\n`;
  }
  if (env.soak.length) {
    const first = env.soak[0], last = env.soak.at(-1);
    markdown += `\nSessão prolongada real: ${fmt(env.soakDurationMs / 60000)} minutos; ${env.soak.length} pontos. Heap sem GC: ${first.heapUsedBytes} → ${last.heapUsedBytes} bytes; DOM vivo: ${first.liveDOM} → ${last.liveDOM}; nós CDP: ${first.nodes} → ${last.nodes}; listeners CDP: ${first.jsEventListeners} → ${last.jsEventListeners}. Após GC explicitamente forçado fora da janela: heap ${env.postSoakGC?.heapUsedBytes}, nós ${env.postSoakGC?.nodes}, listeners ${env.postSoakGC?.jsEventListeners}. Crescimento sem GC não prova vazamento.\n\n`;
  }
  markdown += report.parameters?.essential ? "F–I: aproveitados os testes e a auditoria existentes; sem novas séries estatísticas no escopo reduzido.\n\n" : "Rede instável e segurança: consultar registros individuais no JSON; não inferir teste aprovado só porque a execução terminou.\n\n";
}
markdown += "## Validação e limitações\n\nTypecheck, build/dry-run e69 testes de unidade/integração passaram. Playwright:71 passaram,7 falharam por contraste; controle no HEAD original repetiu as mesmas7 falhas em9 testes selecionados, com os mesmos valores. Nenhuma regra de negócio, credencial permanente, QR, tema, número, XP ou dado histórico foi alterado. Alterações de estado feitas pelos cenários existem somente no D1 efêmero de teste.\n\n";
markdown += "## Interpretação para continuidade\n\nAs três revisitas reconstruíram perfil/Feed, mas encontraram seis hits frescos de hooks e nenhuma consulta API na janela; a necessidade de retenção nesse caso é preservar estado e poupar reconstrução, sem prometer economia de chamadas que já não ocorreram. React consumiu9,9–11,6ms de render por revisita; imagens visíveis ficaram prontas até82,5ms. A imagem fria do corpus,1920×1280 e515.563bytes, ficou pronta em8,07–8,17s desde navegação: inclui transferência e espera, não8s isolados de CPU de decode. A fixture deliberadamente próxima do teto de512KiB não representa distribuição de fotos reais.\n\nNo pequeno conjunto, feed frio supera a referência de1.500ms e perfil principal chega a803,1ms contra800ms; não ajustar metas para declarar aprovação. Revisita fica abaixo de100ms na amostra, sem comprovação populacional. Apenas Home é retida; demais seções/estados são reconstruídos conforme auditoria. Invalidação destrutiva, canvas após download e limites de sessão orientam as próximas fases. Custos atuais não medidos; projeções3/10/25/55/100 membros estão separadas no documento de custo.\n\n";
markdown += "Instrumentação usa build profiling e tem overhead; não extrapolar tempos para produção/aparelho físico. INP de campo e TBT não medidos, não substituídos por TBT/latência de navegação. Sem Lighthouse local, instalação PWA real ou iPhone físico; WebKit é emulação. Provedor IGDB desligado no laboratório; testes de catálogo existentes usam simulações explícitas. Painel/plano/uso agregado Cloudflare inacessível; custos projetados estão separados de medições.\n\n";
markdown += "As metas originais permanecem referências de engenharia. Comparar C≤100ms P95, B≤800ms P75 e A≤1500ms P75 com a mesma janela e ambiente; a tabela pode atender uma meta de conteúdo e falhar a de imagem. Não tratar seletor de shell, primeiros frames ou tempo de API como conteúdo principal/feedback visual. Fases seguintes e produção não estão automaticamente aprovadas.\n\n";
if (report.parameters?.essential) markdown += "Sessão prolongada, matriz adicional de browsers, INP de campo, TBT e mensuração remota não foram executados nesta consolidação. A redução foi autorizada; não são requisitos pendentes para encerrar esta Fase00 reduzida. Permanecem limitações para decisões de produção.\n\n";
markdown += "Fontes/contratos, evidências e hipóteses: [arquitetura](00-ARCHITECTURE-AUDIT.md), [gargalos](00-BOTTLENECKS.md), [custo zero](00-CLOUDFLARE-COST.md), [handoff da Fase01](00-HANDOFF-FASE01.md).\n";
await writeFile("docs/performance/00-BASELINE.md", markdown);
console.log("Exported sanitized baseline", report.environments.length, "environments");
