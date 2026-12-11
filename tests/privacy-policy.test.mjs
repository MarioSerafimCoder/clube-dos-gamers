import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

test("Política privada bloqueia sitemaps e acesso por origem alternativa", async () => {
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, scriptPath: "dist-worker/index.js",
    compatibilityDate: "2026-11-01", compatibilityFlags: ["nodejs_compat"],
    bindings: { ORIGIN: "http://club.test" },
  }));
  try {
    for (const path of ["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"]) {
      const response = await mf.dispatchFetch("http://club.test" + path);
      assert.equal(response.status, 410);
      assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
    }
    const alternate = await mf.dispatchFetch("http://alternate.test/api/me");
    assert.equal(alternate.status, 404);
    assert.equal(alternate.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
    const sync = await mf.dispatchFetch("http://club.test/api/meetings/1/sync");
    assert.equal(sync.status, 503);
    assert.equal(sync.headers.get("cache-control"), "private, no-store");
    assert.equal((await sync.json()).code, "lobby_sync_unverified");
    for (const file of ["index.html", "public/offline.html"]) {
      assert.match(await readFile(file, "utf8"), /name="robots" content="noindex, nofollow, noarchive"/);
    }
    const robots = await readFile("public/robots.txt", "utf8");
    assert.match(robots, /Allow: \//);
    assert.doesNotMatch(robots, /Disallow:|Sitemap:|<html/i);
    assert.match(await readFile("public/_headers", "utf8"), /X-Robots-Tag: noindex, nofollow, noarchive/);
    for (const file of ["wrangler.json", "wrangler.production.json", "wrangler.production.example.json"]) {
      const config = JSON.parse(await readFile(file, "utf8"));
      assert.equal(config.workers_dev, false);
      assert.equal(config.preview_urls, false);
      assert.ok(config.assets.run_worker_first.includes("/sitemap.xml"));
    }
  } finally { await mf.dispose(); }
});
