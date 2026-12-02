import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
