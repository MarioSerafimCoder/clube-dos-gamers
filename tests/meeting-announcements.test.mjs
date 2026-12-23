import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, mkdtemp, rm } from "node:fs/promises";
import { DatabaseSync, backup } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("0052 recupera comunicados, preserva interações, respeita autoridade e restaura a base sintética", async t => {
  const files = (await readdir("migrations")).filter(file => file.endsWith(".sql")).sort();
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const file of files.filter(file => file < "0052")) db.exec(await readFile("migrations/" + file, "utf8"));
  db.exec(`
    INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt) VALUES
      ('a','Sem verificação','fixture-a@example.test',0,0,0),
      ('z','Admin efetivo','fixture-z@example.test',1,0,0);
    UPDATE members SET role='admin',status='active';
    INSERT INTO meetings(id,title,starts,location,address,description,phase) VALUES
      (81,'Sem publicação',unixepoch()+600,'Sede','','','scheduled'),
      (82,'Com publicação',unixepoch()+900,'Sede','','','scheduled');
    UPDATE meetings SET location='Outra sede' WHERE id=82;
  `);
  const original = db.prepare("SELECT id,body FROM posts WHERE meeting=82 AND activity_kind='meeting.confirmed'").get();
  db.prepare("INSERT INTO likes(post,member) VALUES(?,'z')").run(original.id);
  db.prepare("INSERT INTO comments(post,author,body) VALUES(?,'z','Comentário fictício')").run(original.id);
  db.exec("UPDATE meetings SET phase='postponed' WHERE id=82");
  for (const file of files.filter(file => file >= "0052")) db.exec(await readFile("migrations/" + file, "utf8"));
  const post = id => db.prepare("SELECT id,body,author FROM posts WHERE meeting=? AND activity_kind='meeting.confirmed'").all(id);
  assert.equal(post(81).length, 1);
  assert.equal(post(81)[0].author, "z");
  assert.equal(post(82)[0].id, original.id);
  assert.match(post(82)[0].body, /foi adiado/);
  db.exec("UPDATE meetings SET phase='scheduled',starts=unixepoch()+600 WHERE id=82");
  assert.equal(post(82).length, 1);
  assert.equal(post(82)[0].id, original.id);
  assert.match(post(82)[0].body, /foi confirmado/);
  db.exec("UPDATE meetings SET phase='cancelled' WHERE id=82");
  assert.match(post(82)[0].body, /foi cancelado/);
  assert.equal(db.prepare("SELECT count(*) n FROM likes WHERE post=?").get(original.id).n, 1);
  assert.equal(db.prepare("SELECT count(*) n FROM comments WHERE post=?").get(original.id).n, 1);
  db.exec(`
    INSERT INTO meetings(id,title,starts,location,address,description,planning,planning_month,phase)
    VALUES(83,'Planejamento',0,'','','',1,'2030-01','planning');
    UPDATE meetings SET phase='cancelled' WHERE id=83;
  `);
  assert.equal(post(83).length, 0);
  const plan = db.prepare("SELECT author,body FROM posts WHERE meeting=83 AND activity_kind='meeting.plan'").get();
  assert.equal(plan.author, "z");
  assert.match(plan.body, /foi cancelado/);
  assert.equal(db.prepare("SELECT title FROM xp_rules WHERE kind='active'").get().title, "Uso diário após dois minutos do primeiro acesso");
  const directory = await mkdtemp(join(tmpdir(),"club-restore-"));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const file = join(directory,"fixture.sqlite");
  await backup(db,file);
  const restored = new DatabaseSync(file);
  try {
    assert.equal(restored.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
    assert.deepEqual(restored.prepare("PRAGMA foreign_key_check").all(),[]);
    assert.equal(restored.prepare("SELECT body FROM posts WHERE id=?").get(original.id).body,post(82)[0].body);
    assert.equal(restored.prepare("SELECT count(*) n FROM likes WHERE post=?").get(original.id).n,1);
  } finally { restored.close(); }
});
