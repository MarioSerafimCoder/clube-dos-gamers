import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";

test("a correção de Chrono Trigger preserva referências, é idempotente e respeita um ciclo já cadastrado", async (t) => {
  const sql = await readFile("migrations/0028_social_experience.sql", "utf8");
  for (const conflict of [false, true]) {
    const db = new DatabaseSync(":memory:");
    t.after(() => db.close());
    db.exec(`
      CREATE TABLE games(id INTEGER PRIMARY KEY, title TEXT, platform TEXT, year INTEGER);
      CREATE TABLE cycles(id INTEGER PRIMARY KEY, game INTEGER REFERENCES games(id), month TEXT UNIQUE);
      CREATE TABLE progress(cycle INTEGER REFERENCES cycles(id), status TEXT);
      CREATE TABLE ratings(cycle INTEGER REFERENCES cycles(id), score INTEGER);
      CREATE TABLE polls(month TEXT, drawn_at INTEGER, winner INTEGER, draw_state TEXT);
      INSERT INTO games VALUES (1,'Chrono Trigger','Super Nintendo',1995), (2,'Outro jogo','SNES',1996);
      INSERT INTO cycles VALUES (41,1,'2026-11');
      INSERT INTO progress VALUES (41,'playing');
      INSERT INTO ratings VALUES (41,4);
    `);
    if (conflict) db.exec("INSERT INTO cycles VALUES (42,2,'2026-12')");
    db.exec(sql);
    db.exec(sql);
    const row = db.prepare(`SELECT c.id,c.month,c.game,p.status,r.score FROM cycles c
      JOIN progress p ON p.cycle=c.id JOIN ratings r ON r.cycle=c.id`).get();
    assert.deepEqual({ ...row }, { id: 41, month: conflict ? "2026-11" : "2026-12", game: 1, status: "playing", score: 4 });
    assert.equal(db.prepare("SELECT count(*) count FROM cycles").get().count, conflict ? 2 : 1);
  }
});

test("V4 mantém votos antigos e separa uma indicação que já recebeu votos", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const files = (await readdir("migrations")).sort();
  for (const file of files.filter(name => name < "0039")) {
    db.exec(await readFile("migrations/" + file, "utf8"));
  }
  db.exec(`
    INSERT INTO user (id,name,email,emailVerified,createdAt,updatedAt)
      VALUES ('fixture-member','Pessoa','migration@example.test',1,unixepoch()*1000,unixepoch()*1000);
    UPDATE members SET status='active' WHERE id='fixture-member';
    INSERT INTO games (id,title,platform,genre,year,details)
      VALUES (99,'Jogo anterior','SNES','RPG',1995,'{}'),(100,'Outro jogo','PSX','RPG',1996,'{}');
    INSERT INTO cycles (id,game,month) VALUES (99,99,'2039-01');
    INSERT INTO ratings VALUES (99,'fixture-member',4);
    INSERT INTO polls (id,title,opens,closes,month)
      VALUES (99,'Rodada antiga ainda aberta',unixepoch()-60,unixepoch()+600,'2039-02');
    INSERT INTO nominations VALUES (99,99,100,'fixture-member','Legado');
    INSERT INTO votes VALUES (99,'fixture-member',99);
    INSERT INTO meetings(id,title,starts,location,address,description)
      VALUES (99,'Histórico sem confirmação',unixepoch()-300,'','','');
  `);
  const xp = db.prepare("SELECT xp FROM xp_totals WHERE member='fixture-member'").get().xp;
  const credential = db.prepare("SELECT number,joined FROM member_credentials WHERE member='fixture-member'").get();
  db.exec(await readFile("migrations/0039_player_manual_v4.sql", "utf8"));
  assert.equal(db.prepare("SELECT game FROM monthly_entries WHERE poll=99").get().game, 100);
  db.exec("DELETE FROM monthly_entries WHERE poll=99");
  assert.equal(db.prepare("SELECT nomination FROM votes WHERE poll=99").get().nomination, 99);
  assert.equal(db.prepare("SELECT game FROM nominations WHERE id=99").get().game, 100);
  assert.equal(db.prepare("SELECT score FROM ratings WHERE cycle=99").get().score, 4);
  assert.equal(db.prepare("SELECT count(*) total FROM official_cycle_participation").get().total, 0);
  assert.equal(db.prepare("SELECT phase FROM meetings WHERE id=99").get().phase, "historical");
  assert.equal(db.prepare("SELECT count(*) total FROM meeting_roster").get().total, 0);
  assert.equal(db.prepare("SELECT xp FROM xp_totals WHERE member='fixture-member'").get().xp, xp);
  assert.deepEqual(db.prepare("SELECT number,joined FROM member_credentials WHERE member='fixture-member'").get(), credential);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});
