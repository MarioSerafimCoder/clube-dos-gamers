import { copyFileSync, cpSync, mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
mkdirSync(".local", { recursive: true });
const dir = mkdtempSync(resolve(".local/e2e-")),
  config = resolve(dir, "wrangler.json"),
  cli = resolve("node_modules/wrangler/bin/wrangler.js");
const protocol = process.env.CLUB_TEST_HTTPS === "1" ? "https" : "http";
const collectibleTest = process.env.CLUB_TEST_COLLECTIBLES === "1";
let assets = resolve(process.env.CLUB_TEST_ASSETS ?? "dist");
if (collectibleTest) {
  const isolated = resolve(dir, "assets");
  cpSync(assets, isolated, { recursive: true });
  assets = isolated;
  mkdirSync(resolve(assets, "assets/collectibles"), { recursive: true });
  for (const side of ["front", "back"])
    copyFileSync(resolve(`tests/fixtures/collectible-${side}.webp`), resolve(assets, `assets/collectibles/fixture-${side}.webp`));
}
const configuration = {
  name: "clube-dos-gamers-e2e",
  main: resolve(process.env.CLUB_TEST_WORKER ?? "server/index.ts"),
  compatibility_date: "2026-11-01",
  compatibility_flags: ["nodejs_compat"],
  assets: {
    directory: assets,
    binding: "ASSETS",
    not_found_handling: "single-page-application",
    run_worker_first: ["/api/*", "/assets/collectibles/*"],
  },
  ratelimits: [
    { name: "READ_LIMITER", namespace_id: "84104708", simple: { limit: 240, period: 60 } },
  ],
  d1_databases: [
    {
      binding: "DB",
      database_name: "clube-dos-gamers-e2e",
      database_id: "00000000-0000-4000-8000-000000000099",
      migrations_dir: resolve(process.env.CLUB_TEST_MIGRATIONS ?? "migrations"),
    },
  ],
  vars: {
    ORIGIN: `${protocol}://${process.env.CLUB_TEST_HOST ?? "127.0.0.1"}:${process.env.CLUB_TEST_PORT ?? "8788"}`,
    ALLOW_PASSWORD_SIGNUP: "true",
    LOBBY_SYNC_VERIFIED_UNTIL: new Date(Date.now() + 3600_000).toISOString(),
    ...(collectibleTest ? {
      COLLECTIBLES_FREE_VERIFIED_AT: new Date().toISOString(),
      COLLECTIBLES_FREE_VERIFIED_UNTIL: new Date(Date.now() + 3600_000).toISOString(),
    } : {}),
  },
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
const seed = resolve(dir, "seed.sql");
writeFileSync(
  seed,
  "INSERT INTO polls(title,opens,closes,month) SELECT 'Próxima escolha do clube',unixepoch()-60," +
    "unixepoch('now','-3 hours','start of month','+1 month','+1 day','+3 hours')," +
    "strftime('%Y-%m','now','-3 hours','start of month','+1 month');" +
    "CREATE TRIGGER e2e_active_members AFTER INSERT ON members WHEN (SELECT email FROM user WHERE id=NEW.id) LIKE '%@example.test' BEGIN UPDATE members SET status='active' WHERE id=NEW.id; END;" +
    "CREATE TRIGGER e2e_administrators AFTER INSERT ON members WHEN (SELECT email FROM user WHERE id=NEW.id) IN ('frontend@example.test','mobile-nav@example.test','monthly@example.test','verdict@example.test','arcade-modern@example.test','performance@example.test','collectibles-admin@example.test','meeting-regression@example.test','meeting-scanner@example.test','monthly-ui@example.test') BEGIN UPDATE user SET emailVerified=1 WHERE id=NEW.id; UPDATE members SET role='admin',status='active' WHERE id=NEW.id; END;" +
    (collectibleTest ? "INSERT INTO meetings(id,title,starts,location,address,description,phase) VALUES(980,'Encontro de homologação local',unixepoch(),'Clube','','','scheduled');" : ""),
);
exec(["d1", "execute", "DB", "--local", "--file", seed]);
if (process.env.CLUB_TEST_MANUAL_SEED) {
  exec(["d1", "execute", "DB", "--local", "--file", resolve(process.env.CLUB_TEST_MANUAL_SEED)]);
}
const worker = spawn(
  process.execPath,
  [
    cli,
    "dev",
    "--local",
    "--ip",
    "127.0.0.1",
    "--local-protocol",
    protocol,
    "--port",
    process.env.CLUB_TEST_PORT ?? "8788",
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
