import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

test("a credencial retroativa é estável e novas contas recebem número na aprovação", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE user(id TEXT PRIMARY KEY, createdAt INTEGER NOT NULL);
    CREATE TABLE members(id TEXT PRIMARY KEY REFERENCES user ON DELETE CASCADE, status TEXT NOT NULL);
    INSERT INTO user VALUES ('oldest',1700000000000),('existing',1710000001000),('pending',1720000002000),('future',1730000003000);
    INSERT INTO members VALUES ('existing','active'),('pending','pending'),('oldest','active');
  `);
  db.exec(await readFile("migrations/0037_member_credentials.sql", "utf8"));
  const lookup = db.prepare("SELECT number,joined FROM member_credentials WHERE member=?");
  assert.deepEqual({ ...lookup.get("oldest") }, { number: 1, joined: 1700000000 });
  assert.deepEqual({ ...lookup.get("existing") }, { number: 2, joined: 1710000001 });
  assert.equal(lookup.get("pending"), undefined);

  db.exec("UPDATE members SET status='active' WHERE id='pending'");
  const approved = lookup.get("pending");
  assert.equal(approved.number, 3);
  assert.ok(Math.abs(approved.joined - Date.now() / 1000) < 5);
  db.exec("UPDATE members SET status='blocked' WHERE id='pending'; UPDATE members SET status='active' WHERE id='pending'");
  assert.deepEqual(lookup.get("pending"), approved);

  db.exec("DELETE FROM user WHERE id='pending'; INSERT INTO members VALUES ('future','active')");
  assert.equal(lookup.get("pending"), undefined);
  assert.equal(lookup.get("future").number, 4);
});
