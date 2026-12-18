import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { applyLocalMigrations } from "./local-d1-fixture.mjs";

const worker = process.env.CLUB_BENCHMARK_WORKER ?? "dist-worker/index.js";
const origin = "http://club.test";
// Record Miniflare's SQL timings and row metadata for all()/batch() while
// executing the built Worker. first()/run() and background work are excluded.
const wrapper = `
import app from "./app.js";
export default {
  async fetch(request, env, ctx) {
    const reads = [];
    const raw = new WeakMap();
    const measure = (result) => {
      reads.push([result.meta.rows_read ?? 0, result.meta.rows_written ?? 0, result.meta.duration ?? 0]);
      return result;
    };
    const wrap = (statement) => {
      const tracked = {
        bind: (...values) => wrap(statement.bind(...values)),
        all: async () => measure(await statement.all()),
        first: (...values) => statement.first(...values),
        run: () => statement.run(),
        raw: (...values) => statement.raw(...values),
      };
      raw.set(tracked, statement);
      return tracked;
    };
    const DB = {
      exec: (...args) => env.DB.exec(...args),
      dump: (...args) => env.DB.dump(...args),
      prepare: (sql) => wrap(env.DB.prepare(sql)),
      batch: async (statements) => (await env.DB.batch(statements.map(statement => raw.get(statement)))).map(measure),
    };
    const response = await app.fetch(request, { ...env, DB }, ctx);
    const result = new Response(response.body, response);
    result.headers.set("x-benchmark-sql", JSON.stringify(reads));
    return result;
  },
};`;
const mf = new Miniflare(convertV4MiniflareOptions({
  modules: [
    { type: "ESModule", path: "benchmark.js", contents: wrapper },
    { type: "ESModule", path: "app.js", contents: await readFile(worker, "utf8") },
  ],
  compatibilityDate: "2026-11-01",
  compatibilityFlags: ["nodejs_compat"],
  d1Databases: ["DB"],
  bindings: { ORIGIN: origin, BETTER_AUTH_SECRET: randomBytes(48).toString("hex"), ALLOW_PASSWORD_SIGNUP: "true" },
}));

let cookie = "";
async function request(route, body) {
  const start = performance.now();
  const response = await mf.dispatchFetch(origin + "/api" + route, {
    method: body ? "POST" : "GET",
    headers: { Origin: origin, Cookie: cookie, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const bytes = await response.text();
  assert.ok(response.ok, route + ": " + response.status + " " + bytes.slice(0, 120));
  const cookies = response.headers.getSetCookie();
  if (cookies.length) cookie = cookies.map(value => value.split(";")[0]).join("; ");
  return { data: JSON.parse(bytes), bytes: Buffer.byteLength(bytes), ms: performance.now() - start,
    sql: JSON.parse(response.headers.get("x-benchmark-sql")) };
}

try {
  const db = await mf.getD1Database("DB");
  await applyLocalMigrations(db);
  const email = "benchmark@example.test";
  await request("/register", { email, name: "Conta de ensaio", password: randomBytes(18).toString("hex") });
  const actor = await db.prepare("SELECT id FROM user WHERE email=?").bind(email).first("id");
  await db.batch([
    db.prepare("UPDATE user SET emailVerified=1 WHERE id=?").bind(actor),
    db.prepare("UPDATE members SET role='admin',status='active' WHERE id=?").bind(actor),
    db.prepare("INSERT INTO club_owner(singleton,member) VALUES(1,?)").bind(actor),
  ]);
  const year = new Date().getUTCFullYear() - 1;
  const start = Date.UTC(year, 0, 2, 12) / 1000;
  const series = "WITH RECURSIVE numbers(n) AS (SELECT ?1 UNION ALL SELECT n+1 FROM numbers WHERE n<?2)";
  let previous = 0;
  for (const members of [100, 500]) {
    // The registered administrator is part of each cohort.
    await db.batch([
      db.prepare(series + ` INSERT INTO user(id,name,email,createdAt,updatedAt)
        SELECT 'benchmark-'||n,'Integrante '||n,'sample-'||n||'@example.test',?3,?3 FROM numbers`).bind(Math.max(1, previous), members - 1, start * 1000),
      db.prepare("UPDATE members SET status='active' WHERE status='pending' AND id LIKE 'benchmark-%'"),
      db.prepare(series + ` INSERT INTO posts(author,body,created)
        SELECT CASE WHEN n%10=0 THEN ?3 ELSE 'benchmark-'||(1+n%99) END,
        'Publicação sintética '||n,?4+n FROM numbers`).bind(previous * 10 + 1, members * 10, actor, start),
      db.prepare(series + ` INSERT INTO journal_sessions(owner,title,platform,genre,started,duration,rating,status,shared,operation)
        SELECT ?3,'Título '||n%200,'Plataforma '||n%8,'Gênero '||n%6,?4+n,120,n%5+1,
        CASE WHEN n%2=0 THEN 'finished' ELSE 'playing' END,1,'benchmark-'||n FROM numbers`).bind(
          previous * 10 + 1, members * 10, actor, start),
      db.prepare(series + ` INSERT INTO game_experiences(member,provider,external_id,occurred,status)
        SELECT ?3,'igdb',n,?4+n,'played' FROM numbers`).bind(previous * 10 + 1, members * 10, actor, start),
    ]);
    previous = members;
    const routes = [
      { label: "feed", path: "/posts", size: data => data.items.length, expected: 10 },
      { label: "feed por autor", path: "/posts?author=" + actor, size: data => data.items.length, expected: 10 },
      { label: "diretório", path: "/members", size: data => data.length, expected: members },
      { label: "administração", path: "/admin/members", size: data => data.length, expected: members },
      { label: "resumo de progresso", path: "/members/" + actor + "/progress-summary", size: data => data.played, expected: 0 },
      { label: "carteirinha", path: "/members/" + actor + "/progress-summary?credential=1", size: data => data.played, expected: undefined },
      { label: "retrospectiva pessoal", path: "/retrospective?year=" + year, size: data => data.sessionCount, expected: members * 20 },
      { label: "retrospectiva coletiva", path: "/retrospective?scope=club&year=" + year, size: data => data.sessionCount, expected: members * 10 },
      { label: "lote de QRs", path: "/admin/credentials/export", size: data => data.cards.length, expected: members, body: {} },
    ];
    const report = [];
    for (const { label, path, size, expected, body } of routes) {
      const runs = [];
      for (let attempt = 0; attempt < (body ? 1 : 5); attempt++) {
        const sample = await request(path, body);
        assert.equal(size(sample.data), expected);
        if (label.startsWith("feed")) {
          assert.ok(sample.data.next && sample.data.items.every(post => !("myReaction" in post)));
        }
        runs.push(sample);
      }
      const { bytes, ms, sql } = runs.sort((a, b) => a.ms - b.ms)[Math.floor(runs.length / 2)];
      report.push({ route: label, bytes, ms: +ms.toFixed(2), reads: sql.reduce((total, row) => total + row[0], 0),
        writes: sql.reduce((total, row) => total + row[1], 0), sqlMs: +sql.reduce((total, row) => total + row[2], 0).toFixed(2) });
    }
    assert.equal(await db.prepare("SELECT count(*) n FROM club_admin_audit WHERE action='member.qr.export'").first("n"),
      members === 100 ? 100 : 600);
    console.log(JSON.stringify({ worker, members, posts: members * 10, report }));
  }
} finally {
  await mf.dispose();
}
