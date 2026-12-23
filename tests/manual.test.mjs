import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { applyLocalMigrations } from "../scripts/local-d1-fixture.mjs";

const origin = "http://club.test";
test("Manual privado, versões, publicação atômica e prova de franquia", async t => {
  const bindings = { ORIGIN: origin, ALLOW_PASSWORD_SIGNUP: "true", BETTER_AUTH_SECRET: randomBytes(48).toString("hex"), LOBBY_SYNC_VERIFIED_UNTIL: new Date(Date.now()+3600000).toISOString() };
  const configuration = { modules: true, scriptPath: "dist-worker/index.js", compatibilityDate: "2026-11-01", compatibilityFlags: ["nodejs_compat"], d1Databases: ["DB"], ratelimits: { READ_LIMITER: { namespace_id: "84104708", simple: { limit: 240, period: 60 } } }, bindings };
  const mf = new Miniflare(convertV4MiniflareOptions(configuration));
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("DB");
  await applyLocalMigrations(db);
  let serial = 0;
  async function call(path, method = "GET", cookie = "", data, expected = 200) {
    const binary = Buffer.isBuffer(data);
    const response = await mf.dispatchFetch(origin + "/api" + path, { method, headers: { Origin: origin, Cookie: cookie, "Content-Type": binary ? "image/webp" : "application/json", "CF-Connecting-IP": "192.0.2." + (++serial % 253 + 1) }, body: data === undefined ? undefined : binary ? data : JSON.stringify(data) });
    if (path.includes("manual")) assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    const value = response.headers.get("Content-Type")?.includes("json") ? await response.json() : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(value).slice(0, 120)}`);
    return { value, cookie: response.headers.getSetCookie().map(item => item.split(";")[0]).join("; ") };
  }
  async function user(email, status, role) {
    const { cookie } = await call("/register", "POST", "", { email, name: "Conta fictícia", password: "manual-fixture-password!" });
    await db.prepare("UPDATE user SET emailVerified=1 WHERE email=?").bind(email).run();
    await db.prepare("UPDATE members SET status=?,role=? WHERE id=(SELECT id FROM user WHERE email=?)").bind(status, role, email).run();
    return cookie;
  }
  const admin = await user("manual-admin@example.test", "active", "admin");
  const member = await user("manual-member@example.test", "active", "member");
  const pending = await user("manual-pending@example.test", "pending", "member");
  await call("/manual", "GET", "", undefined, 401);
  await call("/manual", "GET", pending, undefined, 403);
  await call("/admin/manual", "GET", member, undefined, 403);
  await call("/manual", "GET", member, undefined, 404);
  const fixture = Buffer.from("UklGRmAAAABXRUJQVlA4IFQAAAAQCACdASrAAIAAPjEYi0QiIaEQNAAgAwS0t3C6+AAd0OqpNkxDqqTZMQ6qk2TEOqpNkxDqqTZMQ6qk2TEOqpNkxDqqTZMQ6qbAAP7/6dZAAAAAAAA=", "base64");
  await call("/admin/manual/media", "POST", member, fixture, 403);
  const { asset } = (await call("/admin/manual/media", "POST", admin, fixture, 201)).value;
  const chapter = (slug, layout) => ({ slug, layout, theme: "paper", title: "Exemplo " + slug, label: "FIXTURE", intro: "", images: [], blocks: [{ title: "", text: "Conteúdo fictício" }] });
  const document = { edition: "Edição de teste", chapters: [chapter("capa", "cover"), chapter("capitulo", "article"), chapter("fim", "closing")] };
  document.chapters[1].images.push({ asset, alt: "Ilustração fictícia" });
  const saved = (await call("/admin/manual/draft", "PUT", admin, { document, expected: null, summary: "Primeira revisão" }, 201)).value.id;
  await call("/manual", "GET", member, undefined, 404);
  await call(`/manual/media/${saved}/${asset}`, "GET", member, undefined, 404);
  assert.deepEqual((await call(`/manual/media/${saved}/${asset}`, "GET", admin)).value, fixture);
  await call("/admin/manual/draft", "PUT", admin, { document, expected: null, summary: "Conflito" }, 409);
  await call("/admin/manual/publish", "POST", member, { revision: saved }, 403);
  await call("/admin/manual/publish", "POST", admin, { revision: saved });
  assert.equal((await call("/manual", "GET", member)).value.id, saved);
  assert.deepEqual((await call(`/manual/media/${saved}/${asset}`, "GET", member)).value, fixture);
  document.chapters[1].title = "Título revisado";
  const revised = (await call("/admin/manual/draft", "PUT", admin, { document, expected: saved, summary: "Revisão 2" }, 201)).value.id;
  assert.equal((await call("/manual", "GET", member)).value.id, saved);
  await call(`/manual/media/${revised}/${asset}`, "GET", member, undefined, 404);
  await call("/admin/manual/publish", "POST", admin, { revision: revised });
  assert.equal((await call("/manual", "GET", member)).value.document.chapters[1].title, "Título revisado");
  assert.equal((await call("/admin/manual", "GET", admin)).value.history.length, 2);
  await call(`/manual/media/${saved}/${asset}`, "GET", member, undefined, 404);
  await db.prepare("UPDATE manual_quota SET used=1024").run();
  await call("/manual", "GET", member, undefined, 429);
  await db.prepare("UPDATE manual_quota SET used=0").run();
  await mf.setOptions(convertV4MiniflareOptions({ ...configuration, bindings: { ...bindings, LOBBY_SYNC_VERIFIED_UNTIL: new Date(Date.now()-1000).toISOString() } }));
  await call("/manual", "GET", member, undefined, 503);
});
