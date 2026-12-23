import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { applyLocalMigrations } from "../scripts/local-d1-fixture.mjs";
import { subscriptionSnapshot, verifyLobbyQuota } from "../server/lobby-quota.ts";

const origin = "http://club.test";
const album = "/collectibles";
const adminPath = "/admin/collectibles";
const front = "/assets/collectibles/fixture-front.webp";
const back = "/assets/collectibles/fixture-back.webp";

test("Cartas colecionáveis no Worker e D1 local", async t => {
  const data = await readFile("tests/fixtures/collectible-front.webp");
  let assetsAvailable = true;
  const secret = randomBytes(48).toString("hex");
  const settings = {
    modules: true, scriptPath: "dist-worker/index.js", compatibilityDate: "2026-11-01",
    compatibilityFlags: ["nodejs_compat"], d1Databases: ["DB"],
    ratelimits: { READ_LIMITER: { namespace_id: "84104708", simple: { limit: 240, period: 60 } } },
    serviceBindings: {
      ASSETS: async request => assetsAvailable && [front, back].includes(new URL(request.url).pathname)
        ? new Response(request.method === "HEAD" ? null : data, {
          headers: { "Content-Type": "image/webp", "Content-Length": String(data.length) },
        }) : new Response("Fallback do SPA", { headers: { "Content-Type": "text/html" } }),
    },
    bindings: { ORIGIN: origin, ALLOW_PASSWORD_SIGNUP: "true", BETTER_AUTH_SECRET: secret },
  };
  const account = "b".repeat(32);
  const subscriptions = {
    success:true, result_info:{page:1,count:1,total_count:1,per_page:25},
    result:[{id:"fixture",state:"Provisioned",price:0,rate_plan:{id:"pages"}}],
  };
  const baseline = (await subscriptionSnapshot(account,subscriptions)).digest;
  const bindings = {
    ...settings.bindings, LOBBY_QUOTA_ACCOUNT_ID:account, LOBBY_QUOTA_API_TOKEN:"fixture",
    COLLECTIBLES_FREE_BASELINE:baseline, LOBBY_FREE_BASELINE:baseline,
    LOBBY_FREE_VERIFIED_AT:new Date(Date.now()-60_000).toISOString(),
    LOBBY_FREE_VERIFIED_UNTIL:new Date(Date.now()+3_600_000).toISOString(),
  };
  const mf = new Miniflare(convertV4MiniflareOptions({...settings, bindings}));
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
  const input = { edition: 801, title: "Personagem de teste", game: "Jogo fictício", front, back };
  const issue = (edition, overrides = {}, status = 201) => call(adminPath, "POST", admin.cookie, { ...input, edition, ...overrides }, status);
  const exportCards = (edition = 801) => call(adminPath + "/" + edition + "/export", "POST", admin.cookie);
  const redeem = (person, qr, status) => call(album + "/redeem", "POST", person?.cookie, { qr }, status);
  const original = "CDG-CARD:" + randomUUID();

  await t.test("o cron libera o álbum autenticado sem confirmação manual", async () => {
    await call(album, "GET", a.cookie, undefined, 503);
    const fixtureFetch = async url =>
      Response.json(url.endsWith("/subscriptions") ? subscriptions : {data:{viewer:{accounts:[{
        workers:[{sum:{requests:10}}],d1:[{sum:{rowsRead:100,rowsWritten:5}}],
      }]}}});
    await verifyLobbyQuota({...bindings,LOBBY_FREE_BASELINE:undefined,DB:db,READ_LIMITER:{}},Date.now(),fixtureFetch);
    await call(album, "GET", a.cookie);
    const meeting = (await call("/meetings","POST",admin.cookie,{title:"Ensaio da prova",starts:Math.floor(Date.now()/1000)+600,
      location:"Sede",address:"Rua",description:"Teste"},201)).value.id;
    const sync = "/meetings/"+meeting+"/sync";
    await call(sync,"GET",a.cookie,undefined,503);
    await verifyLobbyQuota({...bindings,DB:db,READ_LIMITER:{}},Date.now(),fixtureFetch);
    assert.equal((await call(sync,"GET",a.cookie)).value.poll,"waiting");
    await call(album,"GET",a.cookie);
    await sql("UPDATE settings SET value=json_set(value,'$.until',0) WHERE key='lobby_quota_proof'").run();
    await call(sync,"GET",a.cookie,undefined,503);
    await call(album,"GET",a.cookie);
  });

  await t.test("autorização, emissão de um QR e lançamento automático", async () => {
    await call(album, "GET", "", undefined, 401);
    await call(album, "GET", blocked.cookie, undefined, 403);
    await call(adminPath, "POST", a.cookie, input, 403);
    assert.equal((await call(album, "GET", a.cookie)).value.released, 0);
    await issue(800, { front: "/assets/collectibles/missing.webp" }, 400);
    await issue(801, { existingQrCode: original });
    await issue(801, {}, 409);
    await issue(803, { existingQrCode: original }, 409);
    assert.equal(await sql("SELECT count(*) n FROM collectible_editions WHERE edition=803").first("n"), 0);
    const codes = (await exportCards()).value;
    assert.deepEqual(codes, [{ serial: 1, qr: original }]);
    await call(adminPath + "/801/export", "POST", a.cookie, undefined, 403);
    const page = (await call(album, "GET", a.cookie)).value;
    assert.equal(page.released, 1);
    assert.equal(page.cards[0].front, null);
    await call(album + "/801/art/front", "GET", a.cookie, undefined, 404);
    await call(album + "/801/art/back", "GET", a.cookie);
    assert.equal((await mf.dispatchFetch(origin + front)).status, 404);
  });
  await t.test("imutabilidade do QR, exportação e alteração de metadados", async () => {
    await assert.rejects(sql("UPDATE collectible_copies SET token=? WHERE edition=801", randomUUID()).run());
    await assert.rejects(sql("DELETE FROM collectible_copies WHERE edition=801").run());
    await assert.rejects(sql("DELETE FROM collectible_editions WHERE edition=801").run());
    await assert.rejects(sql("INSERT INTO collectible_editions(edition,title,game,print_run,front,back) VALUES(900,'X','Y',2,'a','b')").run());
    await call(adminPath + "/801", "PATCH", admin.cookie, { title: "Arte corrigida", game: input.game, front, back });
    assert.equal((await exportCards()).value[0].qr, original);
    await issue(802);
    assert.notEqual((await exportCards(802)).value[0].qr, original);
  });
  await t.test("mesmo QR resgatado por vinte integrantes, idempotência concorrente e posse permanente", async () => {
    const people = [a, b, c, noAttendance, admin];
    for (let i = 6; i <= 20; i++) people.push(await user("Integrante " + i));
    const results = await Promise.all(people.map(p => redeem(p, original, 200)));
    assert.ok(results.every(r => r.value.alreadyOwned === false));
    assert.equal(await sql("SELECT count(*) n FROM collectible_claims WHERE edition=801").first("n"), 20);
    const used = await sql("SELECT used FROM collectible_quota").first("used");
    const repeated = await Promise.all(people.map(p => redeem(p, original, 200)));
    assert.ok(repeated.every(r => r.value.alreadyOwned === true));
    assert.equal(await sql("SELECT used FROM collectible_quota").first("used"), used + 20);
    assert.equal(await sql("SELECT count(*) n FROM collectible_claims WHERE edition=801").first("n"), 20);
    const prior = await sql("SELECT claimed_at FROM collectible_claims WHERE edition=801 AND member=?", a.id).first("claimed_at");
    const again = await Promise.all([redeem(a, original, 200), redeem(a, original, 200)]);
    assert.ok(again.every(r => r.value.alreadyOwned === true));
    assert.equal(await sql("SELECT claimed_at FROM collectible_claims WHERE edition=801 AND member=?", a.id).first("claimed_at"), prior);
    assert.equal((await call(album, "GET", a.cookie)).value.collected, 1);
    assetsAvailable = false;
    for (const side of ["front","back"]) {
      const saved = await call(album + "/801/art/" + side, "GET", a.cookie);
      assert.deepEqual(saved.value, data);
    }
    assetsAvailable = true;
    await redeem(blocked, original, 403);
    await redeem(undefined, original, 401);
    await redeem(a, "CDG-CARD:" + randomUUID(), 404);
    await redeem(a, "QR inválido", 400);
    const credential = (await call("/credential/qr", "GET", a.cookie)).value.qr;
    await redeem(a, credential, 400);
    await assert.rejects(sql("UPDATE collectible_claims SET claimed_at=claimed_at+1 WHERE edition=801 AND member=?", a.id).run());
    await assert.rejects(sql("DELETE FROM collectible_claims WHERE edition=801 AND member=?", a.id).run());
    await assert.rejects(sql("INSERT OR REPLACE INTO collectible_claims VALUES(801,?,unixepoch()+1)", a.id).run());
    await sql("UPDATE members SET status='blocked' WHERE id=?", a.id).run();
    await redeem(a, original, 403);
    await sql("UPDATE members SET status='active' WHERE id=?", a.id).run();
    assert.equal((await redeem(a, original, 200)).value.alreadyOwned, true);
    assert.equal((await call(adminPath, "GET", admin.cookie)).value.editions.find(e => e.edition === 801).claimed, 20);
  });
  await t.test("proteção de franquia e falha fechada", async () => {
    await sql("UPDATE collectible_quota SET used=767").run();
    const reserve = await Promise.all(Array.from({ length: 3 }, () => call(album, "GET", b.cookie, undefined, null)));
    assert.deepEqual(reserve.map(result => result.status).sort(), [200, 429, 429]);
    assert.equal(reserve.find(result => result.status === 200).value.remaining, 0);
    assert.ok(reserve.filter(result => result.status === 429).every(result => result.value.code === "collectibles_daily_quota_reached"));
    await sql("UPDATE collectible_quota SET day=day-1").run();
    await call(album, "GET", b.cookie);
    assert.equal(await sql("SELECT used FROM collectible_quota").first("used"), 1);
    await db.exec("ALTER TABLE collectible_quota RENAME TO collectible_quota_fixture;");
    await call(album, "GET", b.cookie, undefined, 503);
    await mf.setOptions(convertV4MiniflareOptions(settings));
    await call(album, "GET", b.cookie, undefined, 503);
  });
});
