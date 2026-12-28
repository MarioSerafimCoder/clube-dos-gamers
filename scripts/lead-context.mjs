import { readFileSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";

const roles = new Set(["tech-lead", "product-designer", "frontend-engineer", "backend-engineer",
  "qa-seguranca", "devops-performance", "documentacao"]);

// O repasse contém somente o escopo explícito, sem carregar histórico ou memória.
export function handoffBrief(id, role, objective, paths, root = resolve(import.meta.dirname, "..")) {
  if (!/^[\w-]{1,64}$/.test(id ?? "") || !roles.has(role) || !objective?.trim() || !paths.length)
    throw Error("Informe ID, perfil, objetivo com aceite e arquivos pertinentes.");
  const files = [...new Set(paths.map(path => {
    const rel = relative(root, resolve(root, path));
    if (isAbsolute(path) || !rel || rel === ".." || rel.startsWith("..\\") || rel.startsWith("../"))
      throw Error("Use caminhos relativos ao projeto.");
    return rel.replaceAll("\\", "/");
  }))];
  return [`Clube dos Gamers · ${id} · ${role}`, `Objetivo e aceite · ${objective.trim().replace(/\s+/g, " ")}`,
    `Arquivos · ${files.join(", ")}`, "Consulte apenas estes arquivos e contratos necessários. Preserve alterações alheias.",
    "Devolva resultado, evidências, limitações e pendências. Use fork_turns=none quando disponível."].join("\n");
}

// Keep the working notes intact. History and full contracts remain available on demand.
export function memoryBrief(memory) {
  return memory.split(/^## /m).slice(1)
    .filter(section => !/^(Referências ao histórico|Git)\s*(?:\r?\n|$)/.test(section))
    .map(section => section.trim()).join("\n\n");
}

export function stateBrief(state, topic = "") {
  const lines = state.split(/\r?\n/);
  const normalize = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const key = normalize(topic.trim());
  const hits = [];
  let header;
  for (const [index, line] of lines.entries()) {
    if (/^## /.test(line)) {
      header = { title: line.slice(3), at: index + 1, found: false };
    }
    if (!header || header.found || !normalize(line).includes(key)) continue;
    header.found = true;
    hits.push({ ...header, match: index + 1 });
  }
  const source = "docs/STATE.md";
  if (!hits.length) return `${source} · sem correspondência. Confira o contrato e procure outros termos.`;
  const latest = hits[0];
  const excerpt = [];
  const from = latest.match === latest.at ? latest.at : latest.match - 1;
  for (let i = from; i < lines.length && !/^## /.test(lines[i]); i++) {
    if (excerpt.length && !lines[i].trim()) break;
    if (lines[i].trim()) excerpt.push(lines[i].trim());
  }
  const body = excerpt.join(" ");
  const others = key ? hits.slice(1, 4).map(h => `L${h.at} ${h.title}`) : [];
  return [
    `${source} · ${hits.length} seções · L${latest.at} ${latest.title}`,
    body.length > 650 ? body.slice(0, 650) + "… [trecho parcial]" : body,
    ...others,
    "Índice para consulta. Confira a seção pertinente e o contrato antes de alterar código.",
  ].filter(Boolean).join("\n");
}

// Delegated work must not refresh Git, memory or the pilot in parallel.
if (import.meta.main) {
  if (process.argv[2] === "--repasse") {
    try { console.log(handoffBrief(...process.argv.slice(3, 6), process.argv.slice(6))); }
    catch (error) { console.error(error.message); process.exitCode = 2; }
  } else {
  const state = readFileSync(new URL("../docs/STATE.md", import.meta.url), "utf8");
  console.log(stateBrief(state, process.argv.slice(2).join(" ")));
  }
}
