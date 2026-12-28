import { spawnSync } from "node:child_process";

const env = { ...process.env, CLUB_MOBILE: "ambos", CLUB_TEST_HOST: "127.0.0.1",
  CLUB_TEST_ASSETS: "dist", WRANGLER_SEND_METRICS: "false",
  WRANGLER_LOG_PATH: ".local/mobile-check-wrangler.log" };
delete env.CLUB_TEST_DIAGNOSTICS;
delete env.CLUB_TEST_HTTPS;
const windows = process.platform === "win32";
function run(command, args) {
  const started = performance.now();
  const result = spawnSync(command, args, {
    cwd: new URL("..", import.meta.url), env, stdio: "inherit", windowsHide: true,
  });
  console.log(`Etapa · ${((performance.now() - started) / 1000).toFixed(1)} s`);
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status || 1);
}
function pnpm(...args) {
  run(windows ? "cmd.exe" : "pnpm", windows ? ["/d", "/c", "pnpm", ...args] : args);
}
const args = process.argv.slice(2);
if (args.length > 1 || (args.length && args[0] !== "--repetir")) {
  console.error("Uso: node scripts/lead-mobile-check.mjs [--repetir]");
  process.exit(2);
}
pnpm("exec", "vite", "build");
// One webServer for both engines and all repetitions. Keep failed attempts visible.
pnpm("exec", "playwright", "test", "tests/browser/mega-drive.spec.ts",
  "tests/browser/playstation.spec.ts", "--retries=0",
  ...(args.length ? ["--repeat-each=2"] : []));
run(process.execPath, ["scripts/lead-check.mjs"]);
