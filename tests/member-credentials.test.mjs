import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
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

});

test("a correção do ingresso converte datas ISO e preserva aprovações", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE user(id TEXT PRIMARY KEY, createdAt INTEGER NOT NULL);
    CREATE TABLE members(id TEXT PRIMARY KEY REFERENCES user ON DELETE CASCADE, status TEXT NOT NULL);
    INSERT INTO user VALUES ('numeric',1700000000000),('iso','2026-11-27T17:18:00.012Z'),('pending','2026-12-08T11:02:00.000Z');
    INSERT INTO members VALUES ('numeric','active'),('iso','active'),('pending','pending');
  `);
  db.exec(await readFile("migrations/0037_member_credentials.sql", "utf8"));
  db.exec("UPDATE members SET status='active' WHERE id='pending'");
  const lookup = db.prepare("SELECT number,joined FROM member_credentials WHERE member=?");
  const approved = lookup.get("pending");
  const iso = lookup.get("iso");
  const fix = await readFile("migrations/0038_credential_join_date.sql", "utf8");
  db.exec(fix);
  db.exec(fix);
  const expectedJoin = Math.floor(Date.parse("2026-11-27T17:18:00.012Z") / 1000);
  assert.deepEqual({ ...lookup.get("iso") }, { number: iso.number, joined: expectedJoin });
  assert.deepEqual({ ...lookup.get("numeric") }, { number: 1, joined: 1700000000 });
  assert.deepEqual(lookup.get("pending"), approved);
});

async function priorDatabase(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const file of (await readdir("migrations")).sort().filter(file => file < "0043")) {
    db.exec(await readFile("migrations/" + file, "utf8"));
  }
  return db;
}

const migration = await readFile("migrations/0043_permanent_credentials.sql", "utf8");
const account = "INSERT INTO user(id,name,email,createdAt,updatedAt) VALUES(?,'Teste',?,unixepoch()*1000,unixepoch()*1000)";
const printed = "C6359B92-84A8-4AA8-B070-F13B7EB68554";

test("0043 conserva o conteúdo impresso, a numeração e a emissão ao reaplicar", async t => {
  const db = await priorDatabase(t);
  for (const id of ["card","other","blocked","inactive","missing","pending","removed"]) {
    db.prepare(account).run(id,id+"@example.test");
  }
  db.exec(`UPDATE members SET status='active' WHERE id<>'pending';
    UPDATE member_credentials SET qr='${printed}' WHERE member='card';
    UPDATE member_credentials SET qr=lower('${printed}') WHERE member='blocked';
    UPDATE members SET status='blocked' WHERE id IN ('blocked','inactive');
    DELETE FROM member_credentials WHERE member='missing';
    DELETE FROM user WHERE id='removed';`);
  const lookup = db.prepare("SELECT * FROM member_credentials WHERE member=?");
  const card = lookup.get("card");
  const sequence = db.prepare("SELECT seq FROM sqlite_sequence WHERE name='member_credentials'").get().seq;
  db.exec(migration);
  assert.deepEqual({...lookup.get("card")},{...card,issued:null});
  assert.equal(lookup.get("blocked").qr,printed.toLowerCase());
  assert.equal(lookup.get("inactive").qr,null);
  assert.equal(lookup.get("pending"),undefined);
  assert.ok(lookup.get("missing").number > sequence);
  assert.ok(lookup.get("other").issued);
  const rows = () => db.prepare("SELECT * FROM member_credentials ORDER BY number").all();
  const before = rows();
  db.exec(migration);
  assert.deepEqual(rows(),before);
  db.exec("UPDATE members SET status='active' WHERE id IN ('inactive','pending','blocked')");
  assert.equal(lookup.get("blocked").qr,printed.toLowerCase());
  assert.equal(new Set(rows().map(row => row.qr)).size,6);
  for (const row of rows()) assert.match(row.qr,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
});

test("0043 interrompe a cópia diante de um código histórico desconhecido", async t => {
  const db = await priorDatabase(t);
  db.prepare(account).run("legacy","legacy@example.test");
  db.exec("UPDATE members SET status='active'; UPDATE member_credentials SET qr='historical-url'");
  assert.throws(() => db.exec(migration),/CHECK/);
  assert.equal(db.prepare("SELECT qr FROM member_credentials").get().qr,"historical-url");
});

test("0043 bloqueia a emissão se uma exportação anterior perdeu o vínculo", async t => {
  const db = await priorDatabase(t);
  db.prepare(account).run("exported","exported@example.test");
  db.exec(`UPDATE members SET status='active';
    INSERT INTO club_admin_audit(actor,action,subject,detail)
    SELECT member,'member.qr.export',member,json_object('number',number) FROM member_credentials;`);
  assert.throws(() => db.exec(migration),/conflicts/);
  assert.equal(db.prepare("SELECT qr FROM member_credentials").get().qr,null);
});

test("a reserva resiste a SQL direto, REPLACE, exclusão da conta e cadastro com o mesmo e-mail", async t => {
  const db = await priorDatabase(t);
  db.exec(migration);
  const register = db.prepare(account);
  register.run("one","one@example.test");
  register.run("two","two@example.test");
  db.exec("UPDATE members SET status='active'");
  const lookup = db.prepare("SELECT * FROM member_credentials WHERE member=?");
  const original = lookup.get("one");
  db.exec(`UPDATE user SET email='edited@example.test',name='Outro nome' WHERE id='one';
    UPDATE members SET nickname='novo',status='blocked' WHERE id='one';
    UPDATE members SET status='active' WHERE id='one';
    PRAGMA recursive_triggers=OFF;`);
  assert.deepEqual(lookup.get("one"),original);
  for (const sql of [
    "UPDATE member_credentials SET qr=NULL",
    "UPDATE member_credentials SET qr='" + printed + "'",
    "UPDATE member_credentials SET issued=1",
    "UPDATE member_credentials SET joined=1",
    "UPDATE member_credentials SET rowid=500",
    "UPDATE OR REPLACE member_credentials SET member='two' WHERE member='one'",
    "DELETE FROM member_credentials",
    "REPLACE INTO member_credentials SELECT number,member,joined,'" + printed + "',issued FROM member_credentials",
    "REPLACE INTO members(id,role,status) VALUES('one','member','active')",
    "UPDATE members SET id='third' WHERE id='one'",
    "UPDATE user SET id='third' WHERE id='one'",
  ]) assert.throws(() => db.exec(sql),/credential|identity/,sql);
  db.exec("DELETE FROM user WHERE id='one'");
  assert.deepEqual(lookup.get("one"),original);
  assert.throws(() => register.run("one","new@example.test"),/reserved/);
  register.run("new","edited@example.test");
  db.exec("UPDATE members SET status='active' WHERE id='new'");
  assert.notEqual(lookup.get("new").qr,original.qr);
  assert.throws(() => db.prepare("UPDATE OR REPLACE member_credentials SET qr=? WHERE member='new'").run(original.qr),/immutable/);
  assert.deepEqual(lookup.get("one"),original);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
});
