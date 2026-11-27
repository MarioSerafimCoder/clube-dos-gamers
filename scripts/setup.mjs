import { existsSync, writeFileSync, mkdirSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
const wrangler = resolve("node_modules/wrangler/bin/wrangler.js");
function local(...args) {
  execFileSync(process.execPath, [wrangler, "d1", ...args, "--local"], {
    stdio: "inherit",
  });
}
if (!existsSync(".dev.vars"))
  writeFileSync(
    ".dev.vars",
    "BETTER_AUTH_SECRET=" + randomBytes(48).toString("hex") + "\n",
    { mode: 0o600 },
  );
mkdirSync(".local", { recursive: true });
local("migrations", "apply", "DB");
const token = randomBytes(32).toString("hex"),
  hash = createHash("sha256").update(token).digest("hex");
const email = "fundador@example.test";
const sql = `INSERT INTO invites(email,digest,expires,founder) SELECT '${email}','${hash}',unixepoch()+604800,1 WHERE NOT EXISTS(SELECT 1 FROM members WHERE role='admin') ON CONFLICT(email) DO UPDATE SET digest=excluded.digest,expires=excluded.expires;
INSERT OR IGNORE INTO games(id,title,genre,platform,year,details) VALUES(1,'Aventura da Ilha','Aventura','16 bits',1994,'{"synopsis":"Jogo fictício de demonstração","developer":"Estúdio do Clube","legal":"Demonstração fictícia","trivia":""}');
INSERT OR IGNORE INTO cycles(month,game) VALUES(strftime('%Y-%m','now','-3 hours'),1);`;
writeFileSync(".local/seed.sql", sql);
local("execute", "DB", "--file", ".local/seed.sql");
writeFileSync(
  ".local/convite.json",
  JSON.stringify({ email, invite: token }, null, 2),
  { mode: 0o600 },
);
console.log(
  "Primeiro acesso local: veja .local/convite.json. Um administrador existente mantém seu acesso.",
);
