import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { packWebpVariants, splitWebpVariants } from "../shared/image-variants.ts";
const webp = Buffer.from("UklGRmAAAABXRUJQVlA4IFQAAAAQCACdASrAAIAAPjEYi0QiIaEQNAAgAwS0t3C6+AAd0OqpNkxDqqTZMQ6qk2TEOqpNkxDqqTZMQ6qk2TEOqpNkxDqqTZMQ6qbAAP7/6dZAAAAAAAA=", "base64");

test("variantes: RIFF preserva principal, extrai miniatura e rejeita truncamento/anexos ambíguos", () => {
  const packed = packWebpVariants(webp, webp), split = splitWebpVariants(packed);
  assert.deepEqual(Buffer.from(split.main), webp); assert.deepEqual(Buffer.from(split.thumbnail), webp);
  assert.equal(splitWebpVariants(packed.slice(0,-1)), undefined);
  const invalid = new Uint8Array(packed.length+2); invalid.set(packed);
  new DataView(invalid.buffer).setUint32(4,invalid.length-8,true);
  assert.equal(splitWebpVariants(invalid), undefined);
  assert.equal(splitWebpVariants(webp).thumbnail, undefined);
});

test("variantes privadas: autorização, ETag, fallback, quota atômica, fingerprint e exclusão", async t => {
  const origin = "http://club.test";
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, scriptPath: "dist-worker/index.js", compatibilityDate: "2026-11-01",
    compatibilityFlags: ["nodejs_compat"], d1Databases: ["DB"],
    ratelimits: { READ_LIMITER: { namespace_id: "84104708", simple: { limit: 240, period: 60 } } },
    bindings: { ORIGIN: origin, ALLOW_PASSWORD_SIGNUP: "true", BETTER_AUTH_SECRET: randomBytes(48).toString("hex") },
    outboundService: () => new Response(null,{ status: 502 }) }));
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("DB");
  for (const file of (await readdir("migrations")).sort()) {
    const sql = await readFile("migrations/"+file,"utf8");
    await db.batch(sql.trim().split(/;\r?\n(?=(?:CREATE|INSERT|ALTER|DROP|UPDATE sqlite_sequence|UPDATE member_credentials) )/).map(s=>db.prepare(s)));
  }
  let sequence=0;
  async function request(path, cookie="", method="GET", data, headers={}) {
    return mf.dispatchFetch(origin+"/api"+path,{method,headers:{Origin:origin,Cookie:cookie,"CF-Connecting-IP":"192.0.2."+(++sequence%250+1),
      "Content-Type":data instanceof Uint8Array ? "image/webp" : "application/json",...headers},body:data instanceof Uint8Array ? data : data===undefined ? undefined : JSON.stringify(data)});
  }
  async function account(email) {
    const response=await request("/register","","POST",{email,name:email,password:randomBytes(18).toString("hex")});
    assert.equal(response.status,200);
    const cookie=response.headers.getSetCookie().map(value=>value.split(";")[0]).join("; ");
    await db.prepare("UPDATE user SET emailVerified=1 WHERE email=?").bind(email).run();
    await db.prepare("UPDATE members SET status='active' WHERE id IN (SELECT id FROM user WHERE email=?)").bind(email).run();
    return {cookie,id:(await (await request("/me",cookie)).json()).id};
  }
  const owner=await account("variants-owner@example.test"), other=await account("variants-other@example.test");
  const packet=packWebpVariants(webp,webp);
  const upload=await request("/images",owner.cookie,"POST",packet); assert.equal(upload.status,201);
  const {id}=await upload.json();
  const denied=await request(`/images/${id}?variant=thumb`,other.cookie); assert.equal(denied.status,404);
  assert.equal((await request(`/images/${id}?variant=thumb`)).status,401);
  const main=await request(`/images/${id}`,owner.cookie), thumb=await request(`/images/${id}?variant=thumb`,owner.cookie);
  assert.deepEqual(Buffer.from(await main.arrayBuffer()),webp); assert.deepEqual(Buffer.from(await thumb.arrayBuffer()),webp);
  assert.equal(thumb.headers.get("cache-control"),"private, max-age=0, must-revalidate"); assert.equal(thumb.headers.get("vary"),"Cookie");
  assert.notEqual(main.headers.get("etag"),thumb.headers.get("etag"));
  assert.equal((await request(`/images/${id}?variant=thumb`,owner.cookie,"GET",undefined,{"If-None-Match":thumb.headers.get("etag")})).status,304);
  const legacy=await request("/images",owner.cookie,"POST",webp); assert.equal(legacy.status,201); const oldId=(await legacy.json()).id;
  assert.deepEqual(Buffer.from(await (await request(`/images/${oldId}?variant=thumb`,owner.cookie)).arrayBuffer()),webp);
  const fingerprints=(await db.prepare("SELECT xp_fingerprint FROM images WHERE id IN (?,?)").bind(id,oldId).all()).results;
  assert.equal(fingerprints[0].xp_fingerprint,fingerprints[1].xp_fingerprint);
  assert.equal((await db.prepare("SELECT bytes FROM image_usage WHERE id=?").bind(id).first()).bytes,packet.length);
  const bad=packet.slice(); bad[webp.length+8]=0;
  assert.equal((await request("/images",owner.cookie,"POST",bad)).status,415);
  assert.equal((await request("/images",owner.cookie,"POST",new Uint8Array(524289))).status,413);
  const publication=await request("/posts",owner.cookie,"POST",{body:"Local variant publication",images:[id]}); assert.equal(publication.status,201);
  const post=(await publication.json()).id;
  assert.equal((await request(`/images/${id}?variant=thumb`,other.cookie)).status,200);
  await db.prepare("UPDATE members SET status='pending' WHERE id=?").bind(other.id).run();
  assert.equal((await request(`/images/${id}?variant=thumb`,other.cookie)).status,403);
  // Leave one byte less than needed. The existing payload quota must roll back the stub too.
  const used=(await db.prepare("SELECT sum(bytes) bytes FROM image_usage WHERE owner=?").bind(owner.id).first()).bytes;
  let remaining=8388608-used-packet.length+1;
  const fill=[];
  while(remaining>0){const bytes=Math.min(98304,remaining);fill.push(db.prepare("INSERT INTO images(owner,bytes,data) VALUES(?,?,zeroblob(?))").bind(owner.id,bytes,bytes));remaining-=bytes;}
  await db.batch(fill);
  const count=await db.prepare("SELECT count(*) n FROM images").first();
  assert.equal((await request("/images",owner.cookie,"POST",packet)).status,409);
  assert.equal((await db.prepare("SELECT count(*) n FROM images").first()).n,count.n);
  assert.equal((await request(`/posts/${post}`,owner.cookie,"DELETE")).status,200);
  assert.equal(await db.prepare("SELECT image FROM image_payloads WHERE image=?").bind(id).first(),null);
  assert.equal((await request(`/images/${id}?variant=thumb`,owner.cookie)).status,404);
});
