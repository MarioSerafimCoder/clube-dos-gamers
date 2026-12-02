import { mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { createHash, randomBytes } from "node:crypto";
mkdirSync(".local", { recursive: true });
const dir = mkdtempSync(resolve(".local/e2e-")),
  config = resolve(dir, "wrangler.json"),
  cli = resolve("node_modules/wrangler/bin/wrangler.js");
const configuration = {
  name: "clube-dos-gamers-e2e",
  main: resolve("server/index.ts"),
  compatibility_date: "2026-11-01",
  compatibility_flags: ["nodejs_compat"],
  assets: {
    directory: resolve("dist"),
    binding: "ASSETS",
    not_found_handling: "single-page-application",
    run_worker_first: ["/api/*"],
  },
  ratelimits: [
    { name: "READ_LIMITER", namespace_id: "84104708", simple: { limit: 240, period: 60 } },
  ],
  d1_databases: [
    {
      binding: "DB",
      database_name: "clube-dos-gamers-e2e",
      database_id: "00000000-0000-4000-8000-000000000099",
      migrations_dir: resolve("migrations"),
    },
  ],
  vars: { ORIGIN: "http://127.0.0.1:8788" },
};
writeFileSync(config, JSON.stringify(configuration));
writeFileSync(
  resolve(dir, ".dev.vars"),
  "BETTER_AUTH_SECRET=" + randomBytes(48).toString("hex"),
);
const persist = resolve(dir, "state");
const exec = (args) =>
  execFileSync(
    process.execPath,
    [cli, ...args, "--config", config, "--persist-to", persist],
    { stdio: "pipe", env: { ...process.env, CI: "true" } },
  );
exec(["d1", "migrations", "apply", "DB", "--local"]);
const hash = createHash("sha256")
  .update("e2e-local-invite-for-testing-only")
  .digest("hex");
const mobileHash = createHash("sha256")
  .update("e2e-mobile-nav-invite")
  .digest("hex");
const socialHash = createHash("sha256")
  .update("e2e-monthly-activity-invite")
  .digest("hex");
const seed = resolve(dir, "seed.sql");
writeFileSync(
  seed,
  "INSERT INTO invites VALUES('frontend@example.test','" +
    hash +
    "',unixepoch()+3600,1); INSERT INTO invites VALUES('mobile-nav@example.test','" +
    mobileHash +
    "',unixepoch()+3600,1); INSERT INTO invites VALUES('monthly@example.test','" +
    socialHash +
    "',unixepoch()+3600,1);" +
    "INSERT INTO polls(title,opens,closes,month) SELECT 'Próxima escolha do clube',unixepoch()-60," +
    "unixepoch('now','-3 hours','start of month','+1 month','+1 day','+3 hours')," +
    "strftime('%Y-%m','now','-3 hours','start of month','+1 month');",
);
exec(["d1", "execute", "DB", "--local", "--file", seed]);
const worker = spawn(
  process.execPath,
  [
    cli,
    "dev",
    "--local",
    "--ip",
    "127.0.0.1",
    "--port",
    "8788",
    "--config",
    config,
    "--persist-to",
    persist,
  ],
  { stdio: "inherit", windowsHide: true },
);
for (const event of ["SIGINT", "SIGTERM"])
  process.on(event, () => {
    worker.kill();
    process.exit();
  });
worker.on("exit", (code) => process.exit(code ?? 0));
