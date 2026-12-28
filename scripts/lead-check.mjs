import { spawn } from "node:child_process";
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { changes, failureIndex, lockIntegration, selectTests } from "./lead-diagnostics.mjs";

const root = resolve(import.meta.dirname, "..");
const parent = join(root, ".local", "agent-evaluation");
const argv = process.argv.slice(2);
let task;
let binding;
if (argv[0] === "--tarefa") {
  argv.shift();
  task = argv.shift();
  if (!task || !/^[\w-]{1,64}$/.test(task)) throw Error("Confira o ID da tarefa.");
  const draft = JSON.parse(readFileSync(join(parent, "rascunho-" + task + ".json"), "utf8"));
  if (draft.id !== task) throw Error("Confira o rascunho da tarefa.");
  binding = draft.coleta;
}
const [mode, ...paths] = argv;
const focused = mode === "--foco" || mode === "--auto";
let files = paths;
if (mode === "--auto") {
  const { selected, unmatched } = selectTests(paths.length ? paths : changes(root), root);
  console.log("Testes rápidos · " + (selected.join(", ") || "nenhum") + " · arquivos sem associação: " + unmatched);
  if (!selected.length) {
    console.error("Escolha o cenário manualmente. Integração pendente.");
    process.exit(2);
  }
  files = selected;
}
if (mode !== undefined && (!focused || !files.length || files.some(file =>
  !/^tests\/[\w.-]+\.test\.mjs$/.test(file) || !statSync(join(root, file), { throwIfNoEntry: false })?.isFile()
))) {
  console.error("Uso: node scripts/lead-check.mjs [--tarefa ID] [--auto [arquivos...] | --foco tests/arquivo.test.mjs ...]");
  process.exit(2);
}
const started = performance.now();
const elapsed = from => ((performance.now() - from) / 1000).toFixed(2) + " s";
const base = task ? join(parent, "validacoes", task) : parent;
mkdirSync(base, { recursive: true });
if (!focused) process.once("exit", lockIntegration(parent));
const folder = mkdtempSync(join(base, "validacao-"));
console.log("Clube dos Gamers · " + relative(root, folder));

async function check(step) {
  const start = performance.now();
  const log = join(folder, step + ".log");
  const fd = openSync(log, "wx");
  const windows = process.platform === "win32";
  const command = focused ? process.execPath : windows ? "cmd.exe" : "pnpm";
  const args = focused ? ["--test", ...new Set(files)] : windows ? ["/d", "/c", "pnpm", step] : [step];
  let child;
  try {
    child = spawn(command, args, {
      cwd: root, stdio: ["ignore", fd, fd], windowsHide: true,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_LOG_PATH: join(folder, "wrangler.log") },
    });
  } finally { closeSync(fd); }
  const status = await new Promise(resolveStatus => {
    child.once("error", error => resolveStatus(error.code));
    child.once("close", (code, signal) => resolveStatus(code ?? signal));
  });
  const output = focused || step === "test" || status !== 0 ? readFileSync(log, "utf8") : "";
  const counts = focused || step === "test" ? output
    .match(/^(?:ℹ|#) (?:tests|pass|fail|skipped|cancelled) \d+/gm) : [];
  console.log(`${focused ? "Foco" : "pnpm " + step} · ${elapsed(start)} · saída ${status} ${counts?.join(" ") ?? ""}`.trim());
  if (status !== 0) {
    console.error(("Confira " + relative(root, log) + " " + failureIndex(output)).trim());
    process.exitCode ||= typeof status === "number" ? status : 1;
  }
}

if (focused) {
  console.log("Diagnóstico sem build · integração completa pendente");
  await check("foco");
} else {
  const checks = Promise.all([check("typecheck"), check("lint")]);
  if (binding?.sessao && binding.turno) {
    try {
      const { collect, alerts } = await import("./team-telemetry.mjs");
      const data = collect(binding);
      if (data) for (const message of alerts(data)) console.log(message);
      else console.log("Telemetria indisponível.");
    } catch { console.log("Telemetria indisponível."); }
  }
  await checks;
  if (!process.exitCode) await check("test");
  else console.error("Build e testes pendentes.");
  console.log("Tempo total · " + elapsed(started));
}
if (task) writeFileSync(join(folder, "resumo.json"), JSON.stringify({
  id: task, modo: focused ? "foco" : "integracao", sucesso: !process.exitCode,
  ms: Math.round(performance.now() - started),
}) + "\n", { flag: "wx" });
