import test from "node:test";
import assert from "node:assert/strict";
import { QueryCache, queryPolicy } from "../src/query-cache.ts";

test("LRU usa leitura real e protege entradas com consumidores, mantendo teto de 100", () => {
  const active = new Set();
  const cache = new QueryCache(100, key => active.has(key));
  for (let i = 0; i < 100; i++) cache.set("/items/" + i, i);
  cache.get("/items/0");
  active.add("/items/1");
  cache.set("/items/100", 100);
  assert.equal(cache.entries.size, 100);
  assert.equal(cache.get("/items/0").data, 0);
  assert.equal(cache.get("/items/1").data, 1);
  assert.equal(cache.get("/items/2"), undefined);
  for (const key of cache.entries.keys()) active.add(key);
  assert.equal(cache.set("/overflow", "ignored"), false);
  assert.equal(cache.entries.size, 100);
});

test("Vencimento e invalidação mantêm dados; retenção expirada descarta somente entradas sem uso", t => {
  let now = 1_000_000;
  t.mock.method(Date, "now", () => now);
  const active = new Set();
  const cache = new QueryCache(100, key => active.has(key));
  cache.set("/members/a/progress-summary", { xp: 10 });
  now += 61000;
  assert.deepEqual(cache.get("/members/a/progress-summary").data, { xp: 10 });
  cache.invalidate("/members/a/progress-summary");
  assert.equal(cache.get("/members/a/progress-summary").expires, 0);
  cache.fail("/members/a/progress-summary", "503", 503);
  assert.deepEqual(cache.get("/members/a/progress-summary").data, { xp: 10 });
  active.add("/members/a/progress-summary");
  now += 600000;
  assert.ok(cache.get("/members/a/progress-summary"));
  active.clear();
  assert.equal(cache.get("/members/a/progress-summary"), undefined);
});

test("Remoção é terminal até retry explícito e limpeza de sessão remove inclusive tombstones", () => {
  const cache = new QueryCache();
  cache.set("/posts/1", { body: "private" });
  cache.remove("/posts/1", "removed", 404);
  cache.invalidate("/posts/1");
  assert.equal(cache.get("/posts/1").data, undefined);
  assert.equal(cache.get("/posts/1").removed, true);
  cache.invalidate("/posts/1", true);
  assert.equal(cache.get("/posts/1").removed, false);
  cache.clear();
  assert.equal(cache.entries.size, 0);
  cache.set("/polls/monthly", null);
  assert.equal(cache.get("/polls/monthly").data, null);
});

test("Políticas específicas não confundem perfil/progresso e preservam frescor sensível", () => {
  assert.equal(queryPolicy("/members/a").fresh, 300000);
  assert.equal(queryPolicy("/members/a/progress-summary").fresh, 60000);
  assert.equal(queryPolicy("/members/a/achievements").fresh, 300000);
  assert.equal(queryPolicy("/collection?filter=favorite").fresh, 120000);
  assert.equal(queryPolicy("/posts?author=a").fresh, 60000);
  assert.equal(queryPolicy("/credential/qr").fresh, 0);
  assert.equal(queryPolicy("/meetings/1/lobby").retain, 0);
  assert.equal(queryPolicy("/official/1").fresh, 0);
  assert.equal(queryPolicy("/meetings/1").fresh, 30000);
});
