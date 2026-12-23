import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { staticVersion } from "../scripts/version-service-worker.mjs";

test("mudanças em caminhos estáticos fixos rotacionam a versão publicada", async t => {
  const dir = await mkdtemp(join(tmpdir(),"club-sw-"));
  t.after(() => rm(dir,{recursive:true,force:true}));
  await mkdir(join(dir,"assets","collectibles"),{recursive:true});
  await writeFile(join(dir,"assets","icon.png"),"original");
  const first = await staticVersion(dir);
  await writeFile(join(dir,"assets","index-12345678.js"),"bundle");
  await writeFile(join(dir,"assets","collectibles","private.webp"),"fixture");
  assert.equal(await staticVersion(dir),first);
  await writeFile(join(dir,"assets","icon.png"),"alterado");
  assert.notEqual(await staticVersion(dir),first);
});

test("Cache do service worker limita as entradas, conserva a leitura quando a escrita falha e reutiliza hashes", async () => {
  const code = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  const caches = new Map(), handlers = new Map();
  const imageCache = "clube-dos-gamers-igdb-images-v1";
  const hashedCache = "clube-dos-gamers-static-hashed-v1";
  let now = 10 * 86400000, puts = 0, network = 0, failPut = false;
  const open = async name => {
    if (!caches.has(name)) caches.set(name, new Map());
    const entries = caches.get(name);
    return {
      match: async request => entries.get(request.url)?.clone(),
      keys: async () => [...entries.keys()].map(url => ({ url })),
      put: async (request, response) => {
        if (failPut) throw Error("QuotaExceededError");
        puts++;
        entries.set(request.url, response.clone());
      },
      delete: async request => entries.delete(request.url),
    };
  };
  runInNewContext(code, {
    URL, Response, Date: { now: () => now },
    self: { addEventListener: (name, handler) => handlers.set(name, handler),
      location: { origin: "https://club.test" }, clients: { claim: async () => {} } },
    caches: { open, keys: async () => [...caches.keys()], delete: async name => caches.delete(name) },
    fetch: async request => {
      network++;
      const response = new Response("new:" + network, { headers: { "Content-Type": request.destination === "image" ? "image/jpeg" : "text/javascript" } });
      return Object.defineProperty(response, "type", { value: "cors" });
    },
  });
  async function issue(request) {
    const pending = [];
    let response;
    handlers.get("fetch")({ request, waitUntil: p => pending.push(p), respondWith: p => { response = p; } });
    const content = await (await response).text();
    for (const promise of pending) await promise;
    return content;
  }
  const image = index => ({ url: "https://images.igdb.com/igdb/image/upload/t_cover_small/co" + index + ".jpg",
    destination: "image", mode: "cors", method: "GET" });
  for (let index = 0; index < 120; index++) await issue(image(index));
  assert.equal(puts, 120);
  for (let hit = 0; hit < 40; hit++) assert.equal(await issue(image(119)), "new:120");
  assert.equal(puts, 120);
  assert.equal(network, 120);
  now += 31 * 86400000;
  failPut = true;
  assert.equal(await issue(image(0)), "new:1");
  assert.equal(await issue(image(0)), "new:1");
  assert.equal(caches.get(imageCache).size, 120);
  failPut = false;
  await issue(image(120));
  assert.equal(caches.get(imageCache).size, 120);
  assert.equal(caches.get(imageCache).has(image(0).url), false);

  const hashed = index => ({ url: "https://club.test/assets/index-" + String(index).padStart(8, "0") + ".js", method: "GET" });
  for (let index = 0; index < 165; index++) await issue(hashed(index));
  assert.equal(caches.get(hashedCache).size, 160);
  const version = await issue(hashed(164));
  await open("clube-dos-gamers-static-v7");
  let activation;
  handlers.get("activate")({ waitUntil: pending => { activation = pending; } });
  await activation;
  assert.equal(caches.has("clube-dos-gamers-static-v7"), false);
  assert.equal(await issue(hashed(164)), version);
  assert.equal(caches.get(hashedCache).size, 160);
});
