import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const task = args[0] === "--tarefa" ? args.splice(0, 2)[1] : null;
const flag = name => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const mobile = flag("--mobile"), retry = flag("--retest"), noBuild = flag("--sem-build");
const validSpec = file => /^tests\/browser\/[\w.-]+\.spec\.ts$/.test(file) &&
  statSync(join(root, file), { throwIfNoEntry: false })?.isFile();
if (!task || !/^[\w-]{1,64}$/.test(task) || !args.length || !args.every(validSpec) ||
    !statSync(join(root, ".local/agent-evaluation/rascunho-" + task + ".json"), { throwIfNoEntry: false })?.isFile()) {
  console.error("Uso: node scripts/lead-browser-check.mjs --tarefa ID [--mobile] [--retest] [--sem-build] tests/browser/arquivo.spec.ts");
  process.exit(2);
}
const base = join(root, ".local/agent-evaluation/validacoes", task);
mkdirSync(base, { recursive: true });
const folder = mkdtempSync(join(base, "validacao-"));
const summaryFile = join(folder, "browser.tmp.json");
const env = { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_LOG_PATH: join(folder, "wrangler.log"),
  CLUB_BROWSER_SUMMARY: summaryFile, CLUB_TEST_HOST: "127.0.0.1" };
if (mobile) env.CLUB_MOBILE = "ambos";
else delete env.CLUB_MOBILE;
delete env.CLUB_TEST_DIAGNOSTICS;
delete env.CLUB_TEST_HTTPS;
function pnpm(args) {
  const windows = process.platform === "win32";
  const result = spawnSync(windows ? "cmd.exe" : "pnpm", windows ? ["/d", "/c", "pnpm", ...args] : args,
    { cwd: root, env, stdio: "inherit", windowsHide: true });
  if (result.error) console.error(result.error.message);
  return result.status ?? 1;
}
const start = performance.now();
if (!noBuild && pnpm(["build"]) !== 0) {
  writeFileSync(join(folder, "resumo.json"), JSON.stringify({ id: task, modo: "foco", sucesso: false, ms: Math.round(performance.now() - start) }) + "\n");
  process.exit(1);
}
// O Playwright mantém o mesmo webServer durante as tentativas deste comando.
const status = pnpm(["exec", "playwright", "test", ...args, `--retries=${retry ? 1 : 0}`,
  "--reporter=list,./scripts/browser-summary-reporter.mjs"]);
const ms = Math.round(performance.now() - start);
let browser;
try { browser = JSON.parse(readFileSync(summaryFile, "utf8")); rmSync(summaryFile); } catch { /* sem resumo */ }
writeFileSync(join(folder, "resumo.json"), JSON.stringify({ id: task, modo: "foco", sucesso: status === 0 && !!browser, ms,
  ...(browser ? { browser } : {}) }) + "\n");
console.log(`Validação móvel/local · ${folder} · ${browser ? JSON.stringify(browser) : "resumo indisponível"}`);
process.exit(status === 0 && browser ? 0 : 1);
