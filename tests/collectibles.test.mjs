import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { applyLocalMigrations } from "../scripts/local-d1-fixture.mjs";

const origin = "http://club.test";
const album = "/collectibles";
const adminPath = "/admin/collectibles";
const front = "/assets/collectibles/fixture-front.webp";
const back = "/assets/collectibles/fixture-back.webp";

test("Cartas colecionáveis no Worker e D1 local", async t => {
  const data = await readFile("tests/fixtures/collectible-front.webp");
  const secret = randomBytes(48).toString("hex");
  const settings = {
    modules: true, scriptPath: "dist-worker/index.js", compatibilityDate: "2026-11-01",
    compatibilityFlags: ["nodejs_compat"], d1Databases: ["DB"],
    ratelimits: { READ_LIMITER: { namespace_id: "84104708", simple: { limit: 240, period: 60 } } },
    serviceBindings: {
      ASSETS: async request => [front, back].includes(new URL(request.url).pathname)
        ? new Response(request.method === "HEAD" ? null : data, {
          headers: { "Content-Type": "image/webp", "Content-Length": String(data.length) },
        }) : new Response("Fallback do SPA", { headers: { "Content-Type": "text/html" } }),
    },
    bindings: { ORIGIN: origin, ALLOW_PASSWORD_SIGNUP: "true", BETTER_AUTH_SECRET: secret },
  };
  const mf = new Miniflare(convertV4MiniflareOptions({
    ...settings,
    bindings: {
      ...settings.bindings, COLLECTIBLES_FREE_VERIFIED_AT: new Date().toISOString(),
      COLLECTIBLES_FREE_VERIFIED_UNTIL: new Date(Date.now() + 3600_000).toISOString(),
    },
  }));
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("DB");
  await applyLocalMigrations(db);
  const sql = (query, ...params) => db.prepare(query).bind(...params);
  let request = 0;
  async function call(path, method = "GET", cookie = "", body, status = 200) {
    const response = await mf.dispatchFetch(origin + "/api" + path, {
      method, headers: {
        Origin: origin, Cookie: cookie, "Content-Type": "application/json",
        "CF-Connecting-IP": "192.0.2." + (++request % 253 + 1),
      }, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const value = response.headers.get("Content-Type")?.includes("json")
      ? await response.json() : Buffer.from(await response.arrayBuffer());
    if (status !== null) assert.equal(response.status, status, method + " " + path + " " + JSON.stringify(value).slice(0, 220));
    if (path.includes("/collectibles")) assert.equal(response.headers.get("cache-control"), "private, no-store");
    return { status: response.status, value, cookie: response.headers.getSetCookie().map(item => item.split(";")[0]).join("; ") };
  }
  async function user(name, status = "active", role = "member") {
    const email = name.normalize("NFD").replace(/\p{Mark}/gu, "").toLowerCase().replaceAll(" ", "-") + "@example.test";
    const { cookie } = await call("/register", "POST", "", { email, password: "fixture-account-889911!", name }, 200);
    const id = await sql("SELECT id FROM user WHERE email=?", email).first("id");
    if (role === "admin") await sql("UPDATE user SET emailVerified=1 WHERE id=?", id).run();
    await sql("UPDATE members SET status=?,role=? WHERE id=?", status, role, id).run();
    return { cookie, id, name };
  }
  const admin = await user("Administração QA", "active", "admin");
  const a = await user("Titular A");
  const b = await user("Titular B");
  const c = await user("Titular C");
  const noAttendance = await user("Sem presença");
  const blocked = await user("Conta bloqueada", "blocked");
  assert.equal(await sql("SELECT count(*) AS n FROM meetings").first("n"), 0);
  assert.equal(await sql("SELECT count(*) AS n FROM verified_attendance").first("n"), 0);
  const input = { edition: 801, title: "Personagem de teste", game: "Jogo fictício", printRun: 4, front, back };
  const copies = adminPath + "/801/copies";
  const issue = (edition, overrides = {}, status = 201) => call(adminPath, "POST", admin.cookie, { ...input, edition, ...overrides }, status);
  const exportCards = (edition = 801) => call(adminPath + "/" + edition + "/export", "POST", admin.cookie);
  const redeem = (person, qr, status) => call(album + "/redeem", "POST", person?.cookie, { qr }, status);

  await t.test("autorização, lançamento automático e publicação privada das artes", async () => {
    await call(album, "GET", "", undefined, 401);
    await call(album, "GET", blocked.cookie, undefined, 403);
    await call(adminPath, "GET", a.cookie, undefined, 403);
    await call(adminPath, "POST", a.cookie, input, 403);
    await call(adminPath + "/801/export", "POST", a.cookie, undefined, 403);
    assert.deepEqual((await call(album, "GET", a.cookie)).value, { cards: [], next: null, released: 0, collected: 0 });
    await issue(800, { front: "/assets/collectibles/missing.webp" }, 400);
    const importedQr = "CDG-CARD:" + randomUUID();
    await issue(801, { existingQrCodes: [importedQr] });
    assert.equal((await exportCards()).value[0].qr, importedQr);
    await issue(803, { existingQrCodes: [importedQr, importedQr] }, 400);
    await issue(803, { existingQrCodes: [importedQr] }, 409);
    await issue(801, {}, 409);
    assert.equal((await call(album, "GET", a.cookie)).value.cards.length, 1);
    await call(album + "/801/art/back", "GET", a.cookie);
    const raw = await mf.dispatchFetch(origin + front);
    assert.equal(raw.status, 404);
    const preview = await call(adminPath + "/preview?path=" + encodeURIComponent(front), "GET", admin.cookie);
    assert.ok(preview.value.equals(data));
  });

  const first = (await exportCards()).value;
  assert.equal(first.length, input.printRun);
  const [one, two, three, four] = first;
  await t.test("emissão e exportação idempotente, edição imutável e rollback real", async () => {
    assert.deepEqual(first.map(row => row.serial), [1, 2, 3, 4]);
    assert.equal(new Set(first.map(row => row.qr)).size, 4);
    first.forEach(row => assert.match(row.qr, /^CDG-CARD:[a-f0-9-]{36}$/));
    assert.deepEqual((await exportCards()).value, first);
    await assert.rejects(sql("UPDATE collectible_editions SET print_run=5 WHERE edition=801").run());
    await assert.rejects(sql("DELETE FROM collectible_editions WHERE edition=801").run());
    await assert.rejects(sql("DELETE FROM collectible_copies WHERE edition=801").run());
    await assert.rejects(sql("UPDATE collectible_copies SET token=? WHERE edition=801", randomUUID()).run());
    await assert.rejects(sql("INSERT OR REPLACE INTO collectible_copies(edition,serial,token) VALUES(801,1,?)", randomUUID()).run());
    await assert.rejects(sql(`INSERT OR REPLACE INTO collectible_editions(edition,title,game,print_run,front,back)
      VALUES(801,'Outro','Teste',4,'a','b')`).run());
    await db.exec("CREATE TRIGGER fail_test_issue BEFORE INSERT ON collectible_copies WHEN NEW.edition=802 AND NEW.serial=3 BEGIN SELECT raise(ABORT,'fixture failure'); END;");
    await issue(802, {}, 409);
    await db.exec("DROP TRIGGER fail_test_issue;");
    assert.equal(await sql("SELECT count(*) n FROM collectible_editions WHERE edition=802").first("n"), 0);
    assert.equal(await sql("SELECT count(*) n FROM collectible_copies WHERE edition=802").first("n"), 0);
    assert.equal(await sql("SELECT count(*) n FROM club_admin_audit WHERE action='collectible.issue' AND subject='802'").first("n"), 0);
    await issue(802, { printRun: 50 });
    const full = (await exportCards(802)).value;
    assert.equal(full.length, 50);
    assert.equal(new Set([...full, ...first].map(row => row.qr)).size, 54);
    const binding = copies + "/1/recipient";
    await call(binding, "PUT", admin.cookie, { member: blocked.id, expected: null }, 409);
    await call(binding, "PUT", admin.cookie, { member: a.id, expected: null });
    await call(binding, "PUT", admin.cookie, { member: b.id, expected: null }, 409);
    await call(adminPath + "/801/release", "POST", admin.cookie, undefined, 409);
    await call(adminPath + "/801", "PATCH", admin.cookie, { title: "Arte corrigida", game: input.game, front, back });
    assert.deepEqual((await exportCards()).value, first);
  });

  await t.test("resgate concorrente, vínculo, idempotência, privacidade e titularidade histórica", async () => {
    const locked = (await call(album, "GET", b.cookie)).value;
    assert.deepEqual(locked.cards.map(card => [card.edition, card.front, card.serial]), [[802, null, null], [801, null, null]]);
    assert.doesNotMatch(JSON.stringify(locked), /CDG-CARD|claimedBy|reservedBy/);
    await call(album + "/801/art/front", "GET", b.cookie, undefined, 404);
    await call(album + "/801/art/back", "GET", b.cookie);
    await redeem(b, one.qr, 404);
    await redeem(noAttendance, one.qr, 404);
    await redeem(blocked, one.qr, 403);
    await redeem(undefined, one.qr, 401);
    const claimed = (await redeem(a, one.qr, 200)).value;
    assert.equal(claimed.alreadyOwned, false);
    assert.equal(claimed.firstOfEdition, true);
    assert.equal(claimed.card.title, "Arte corrigida");
    assert.equal((await redeem(a, one.qr, 200)).value.alreadyOwned, true);
    await call(album + "/801/art/front", "GET", a.cookie);
    await call(copies + "/1/recipient", "PUT", admin.cookie, { member: b.id, expected: null }, 409);
    const results = await Promise.all([redeem(b, two.qr, null), redeem(c, two.qr, null)]);
    assert.deepEqual(results.map(result => result.status).sort(), [200, 404]);
    const winner = results[0].status === 200 ? b : c;
    const loser = winner === b ? c : b;
    assert.equal(await sql("SELECT claimed_by FROM collectible_copies WHERE edition=801 AND serial=2").first("claimed_by"), winner.id);
    assert.equal((await redeem(winner, two.qr, 200)).value.alreadyOwned, true);
    await redeem(loser, two.qr, 404);
    const unknown = await redeem(noAttendance, "CDG-CARD:" + randomUUID(), 404);
    assert.deepEqual((await redeem(noAttendance, one.qr, 404)).value, unknown.value);
    assert.equal((await redeem(noAttendance, (await exportCards(802)).value[0].qr, 200)).value.alreadyOwned, false);
    await redeem(noAttendance, "QR inválido", 400);
    const credential = (await call("/credential/qr", "GET", noAttendance.cookie)).value.qr;
    assert.ok(credential);
    await redeem(noAttendance, credential, 400);
    const second = (await redeem(a, three.qr, 200)).value;
    assert.equal(second.firstOfEdition, false);
    const mine = (await call(album, "GET", a.cookie)).value;
    assert.equal(mine.collected, 1);
    assert.deepEqual(mine.cards.filter(card => card.edition === 801).map(card => card.serial), [1, 3]);
    await call(copies + "/4/recipient", "PUT", admin.cookie, { member: a.id, expected: null });
    await sql("UPDATE members SET status='blocked' WHERE id=?", a.id).run();
    await redeem(a, one.qr, 403);
    await db.batch([
      // A exclusão física requer a limpeza dos vínculos legados de notificações e presença.
      sql("DELETE FROM verified_attendance WHERE member=?", a.id),
      sql("DELETE FROM attendance_adjustments WHERE event IN (SELECT id FROM xp_events WHERE member=?)", a.id),
      sql("DELETE FROM notices WHERE member=?", a.id),
      sql("DELETE FROM user WHERE id=?", a.id),
    ]);
    const distribution = (await call(copies, "GET", admin.cookie)).value;
    assert.equal(distribution.find(row => row.serial === 1).owner, "Conta removida");
    assert.equal(distribution.find(row => row.serial === 4).reservedBy, null);
    assert.ok(!JSON.stringify(distribution).includes(a.id));
    const rejoined = await user("Titular A");
    assert.notEqual(rejoined.id, a.id);
    await redeem(rejoined, one.qr, 404);
    await redeem(loser, four.qr, 200);
    const audit = (await sql("SELECT action,subject,detail FROM club_admin_audit WHERE action LIKE 'collectible.%'").all()).results;
    assert.ok(["issue", "release", "metadata", "assign", "export"].every(action => audit.some(row => row.action === "collectible." + action)));
    assert.doesNotMatch(JSON.stringify(audit), /CDG-CARD/);
  });

  await t.test("limites, renovação e falha fechada diante de cota incerta", async () => {
    const throttled = await user("Limite de resgate");
    const same = await Promise.all(Array.from({ length: 7 }, () => redeem(throttled, "inválido", null)));
    assert.deepEqual(same.map(result => result.status).sort(), [400, 400, 400, 400, 400, 400, 429]);
    await sql("UPDATE collectible_quota SET used=767").run();
    const reserve = await Promise.all(Array.from({ length: 3 }, () => call(album, "GET", b.cookie, undefined, null)));
    assert.deepEqual(reserve.map(result => result.status).sort(), [200, 429, 429]);
    await sql("UPDATE collectible_quota SET day=day-1").run();
    await call(album, "GET", b.cookie);
    assert.equal(await sql("SELECT used FROM collectible_quota").first("used"), 1);
    await db.exec("ALTER TABLE collectible_quota RENAME TO collectible_quota_fixture;");
    await call(album, "GET", b.cookie, undefined, 503);
    await mf.setOptions(convertV4MiniflareOptions(settings));
    await call(album, "GET", b.cookie, undefined, 503);
  });
});
