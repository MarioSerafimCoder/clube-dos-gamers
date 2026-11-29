import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { performance } from "node:perf_hooks";

const query = readFileSync("server/progression.ts", "utf8").match(/const factsSql = `([\s\S]*?)`;/)?.[1];
const baseline = process.argv.includes("--baseline");
if (!query) throw Error("Consulta de progressão não encontrada");
const measure = (fn) => {
  const times = [];
  for (let i = 0; i < 60; i++) {
    const start = performance.now(); fn(); times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  return { medianMs: +times[29].toFixed(3), p95Ms: +times[56].toFixed(3) };
};
for (const count of [5, 10, 25, 50, 100]) {
  const db = new DatabaseSync(":memory:");
  for (const name of readdirSync("migrations").sort()) {
    if (baseline && name >= "0022") continue;
    db.exec(readFileSync("migrations/" + name, "utf8"));
  }
  db.exec("BEGIN");
  const user = db.prepare("INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?,?,?,1,1,1)");
  const invite = db.prepare("INSERT INTO invites(email,digest,expires,founder) VALUES(?,?,9999999999,1)");
  const event = db.prepare("INSERT INTO member_activity(member,kind,subject) VALUES(?,'poll.voted',?)");
  for (let n = 1; n <= count; n++) {
    invite.run(`bench-${n}@example.test`, `digest-${n}`);
    user.run("bench-" + n, "Bench", `bench-${n}@example.test`);
    for (let e = 1; e <= 10; e++) event.run("bench-" + n, e);
  }
  db.exec("COMMIT");
  const rowsWritten = db.prepare("SELECT total_changes() total").get().total;
  const dbBytes = db.prepare("PRAGMA page_count").get().page_count * db.prepare("PRAGMA page_size").get().page_size;
  const target = "bench-" + count;
  const facts = db.prepare(query);
  const claim = baseline ? null : db.prepare(`UPDATE progression_queue SET locked_until=?2
    WHERE member=?1 AND failed=0 AND available<=?3 AND locked_until<=?3 RETURNING revision`);
  const reset = baseline ? null : db.prepare("UPDATE progression_queue SET locked_until=0 WHERE member=?");
  const factsTime = measure(() => facts.get(target));
  const queueTime = baseline ? null : measure(() => { reset.run(target); claim.get(target, 9999999999, 1); });
  const plan = baseline ? null : db.prepare("EXPLAIN QUERY PLAN SELECT revision FROM progression_queue WHERE member=? AND failed=0").all(target)
    .map((row) => row.detail);
  console.log(JSON.stringify({ baseline, members: count, activityRows: count * 10, rowsWritten, dbBytes, facts: factsTime, queue: queueTime, plan }));
  db.close();
}
