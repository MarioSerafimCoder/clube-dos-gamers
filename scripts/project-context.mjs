import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { memoryBrief, stateBrief } from "./lead-context.mjs";

const root = resolve(import.meta.dirname, "..");
const memory = resolve(root, ".local/PROJECT_MEMORY.md");
const start = "<!-- git-context:start -->";
const end = "<!-- git-context:end -->";
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();

if (process.argv.includes("--fetch")) {
  git("fetch", "origin");
}

const branch = git("branch", "--show-current") || "HEAD destacado";
const revision = git("rev-parse", "--short", "HEAD");
let divergence = "Referência remota indisponível";
try {
  const upstream = git("rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}");
  const [ahead, behind] = git("rev-list", "--left-right", "--count", "HEAD...@{upstream}").split(/\s+/);
  divergence = `${upstream} · à frente ${ahead} · atrás ${behind}`;
} catch {
  // A branch local pode ainda não ter upstream.
}
const status = git("status", "--short").split(/\r?\n/);
const changes = status.length > 12
  ? [...status.slice(0, 12), `… mais ${status.length - 12} entradas. Consulte git status --short.`].join("\n")
  : status.join("\n") || "Árvore de trabalho limpa";
const block = [
  start,
  `Atualizado em ${new Date().toISOString()}`,
  `Branch ${branch} · commit ${revision}`,
  divergence,
  process.argv.includes("--fetch") ? "Referência consultada com fetch nesta execução." : "Referência remota local, sem fetch nesta execução.",
  "",
  "Alterações locais",
  "```",
  changes,
  "```",
  end,
].join("\n");

mkdirSync(resolve(root, ".local"), { recursive: true });
let content;
try {
  content = readFileSync(memory, "utf8");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  content = `# Memória do Clube dos Gamers

Consulte AGENTS.md, docs/CODEX_TEAM.md, docs/STATE.md e o contrato do módulo afetado.

## Estado atual

- Resuma o objetivo, os arquivos afetados e a última verificação.

## Decisões permanentes

- Siga AGENTS.md, ZERO_COST_POLICY.md e docs/CODEX_TEAM.md. Não inclua dados privados ou credenciais.

## Pendências

- Indique o próximo passo e o responsável. Confira o piloto com node scripts/team-scorecard.mjs.

## Referências ao histórico

- Use links para evidências e contratos pertinentes, sem duplicar o histórico.

## Git

${start}
${end}
`;
}
const first = content.indexOf(start);
const last = content.indexOf(end);
if (first < 0 || last < first) throw new Error("Marcadores da memória ausentes ou inválidos.");
const updated = content.slice(0, first) + block + content.slice(last + end.length);
writeFileSync(memory, updated, "utf8");
const brief = process.argv.indexOf("--resumo");
if (brief === -1) {
  console.log("Memória local atualizada em .local/PROJECT_MEMORY.md");
} else {
  const { run } = await import("./team-scorecard.mjs");
  const topic = process.argv[brief + 1];
  const pilot = run([]).split(" · ").slice(0, 2).join(" · ");
  console.log([pilot, block.split("\n").slice(2, 5).join("\n"), changes, memoryBrief(updated),
    stateBrief(readFileSync(resolve(root, "docs/STATE.md"), "utf8"), topic?.startsWith("--") ? "" : topic),
  ].join("\n\n"));
}
