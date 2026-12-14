import { existsSync, writeFileSync, mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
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
const sql = `INSERT OR IGNORE INTO games(id,title,genre,platform,year,details) VALUES(1,'Aventura da Ilha','Aventura','16 bits',1994,'{"synopsis":"Jogo fictício de demonstração","developer":"Estúdio do Clube","legal":"Demonstração fictícia","trivia":""}');
INSERT OR IGNORE INTO cycles(month,game) VALUES(strftime('%Y-%m','now','-3 hours'),1);
CREATE TRIGGER IF NOT EXISTS local_administrator AFTER INSERT ON members
WHEN NOT EXISTS(SELECT 1 FROM club_owner)
  AND (SELECT email FROM user WHERE id=NEW.id)='admin@example.test' BEGIN
  UPDATE user SET emailVerified=1 WHERE id=NEW.id;
  UPDATE members SET role='admin',status='active' WHERE id=NEW.id;
  INSERT INTO club_owner(singleton,member) VALUES(1,NEW.id);
END;`;
writeFileSync(".local/seed.sql", sql);
local("execute", "DB", "--file", ".local/seed.sql");
console.log(
  "Em um banco local sem proprietário, cadastre admin@example.test para preparar a administração de teste.",
);
