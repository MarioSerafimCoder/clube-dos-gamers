import { chromium, webkit, devices, request } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { openSync, closeSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { randomBytes, createHash } from "node:crypto";
import os from "node:os";
import { statistics } from "./statistics.mjs";
import { fixtureImage } from "./fixture-image.mjs";

const arg = (key, fallback) => process.argv.find(a => a.startsWith(`--${key}=`))?.split("=")[1] ?? fallback;
const samples = Number(arg("samples", "30"));
const soakMinutes = Number(arg("soak-minutes", "0"));
const matrix = arg("matrix", "all");
const essential = arg("essential", "0") === "1";
if (!Number.isInteger(samples) || samples < 1 || !Number.isFinite(soakMinutes) || soakMinutes < 0) throw Error("Invalid benchmark configuration");
const port = 8791;
const baseURL = `http://127.0.0.1:${port}`;
const output = arg("output", ".local/performance/results.json");
await mkdir(".local/performance", { recursive: true });
const report = { schema: 1, project: "Clube dos Gamers", commit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(), date: new Date().toISOString(), instrumentation: "performance mode, react-dom/profiling; local only", environment: { platform: os.platform(), release: os.release(), arch: os.arch(), cpu: os.cpus()[0]?.model, logicalCPUs: os.cpus().length, node: process.version }, fixture: { kind: "deterministic synthetic LOCAL data, never production or user data", members: 3, posts: 36, images: 3, games: 3, cycle: 1, meeting: 1 }, limitations: ["Local D1/Worker and synthetic data do not measure production latency or quota", "No physical iPhone or installed mobile PWA", "No Lighthouse installed: TBT unavailable", "Event Timing samples are not field INP", "Resource cached bytes are encodedBodySize for transferSize=0, not network savings proved by origin", "Frame gaps are estimates, not GPU dropped-frame measurements"], environments: [], failures: [] };
report.sourceHashes = Object.fromEntries(await Promise.all(["src/performance.ts", "src/api.ts", "src/main.tsx", "src/feed.tsx", "src/profile.tsx", "src/catalog-cache.ts", "src/home-widgets.tsx", "scripts/performance/run.mjs", "scripts/performance/build.mjs", "scripts/performance/statistics.mjs", "scripts/performance/fixture-image.mjs", "pnpm-lock.yaml"].map(async path => [path, createHash("sha256").update(await readFile(path)).digest("hex")])));
report.versions = Object.fromEntries(await Promise.all(["react", "react-dom", "vite", "wrangler", "@playwright/test"].map(async name => [name, JSON.parse(await readFile(`node_modules/${name}/package.json`, "utf8")).version])));
report.parameters = { samples, soakMinutes, matrix, essential };
const log = openSync(".local/performance/server.log", "w");
const server = spawn(process.execPath, ["scripts/e2e-server.mjs"], { env: { ...process.env, CLUB_TEST_PORT: String(port), CLUB_TEST_ASSETS: ".local/performance-dist", WRANGLER_SEND_METRICS: "false", CI: "true" }, stdio: ["ignore", log, log], windowsHide: true });
closeSync(log);
let browser;
const save = () => writeFile(output, JSON.stringify(report, null, 2) + "\n");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  for (let i = 0; ; i++) {
    if (server.exitCode !== null) throw Error("Local server exited");
    if (await fetch(baseURL).then(r => r.ok).catch(() => false)) break;
    if (i > 120) throw Error("Local server unavailable");
    await pause(1000);
  }
  const admin = await request.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL } });
  const password = randomBytes(20).toString("hex");
  async function call(client, path, data, method = "POST") {
    const response = await client.fetch("/api" + path, { method, ...(data === undefined ? {} : { data }) });
    if (!response.ok()) throw Error(`Fixture ${method} ${path.replace(/[0-9]+/g, ":id")} status ${response.status()}`);
    return response.json();
  }
  await call(admin, "/register", { name: "Benchmark A", email: "performance@example.test", password });
  const me = await (await admin.get("/api/me")).json();
  const others = [];
  const otherStates = [];
  for (let i = 0; i < 2; i++) {
    const client = await request.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL } });
    await call(client, "/register", { name: "Benchmark " + (i + 2), email: `fluid-${i}@example.test`, password });
    others.push(await (await client.get("/api/me")).json());
    otherStates.push(await client.storageState());
    await client.dispose();
  }
  const games = [];
  for (let i = 0; i < 3; i++) games.push(await call(admin, "/games", { title: "Benchmark game " + i, platform: "SNES", genre: "RPG", year: 1995, details: { developer: "Clube", synopsis: "", legal: "", trivia: "" } }));
  const cycle = await call(admin, "/cycles", { game: games[0].id, month: "2017-03" });
  const meeting = await call(admin, "/meetings", { title: "Benchmark local", description: "", location: "Local", address: "Local", starts: Math.floor(Date.now() / 1000) - 60, cycle: cycle.id });
  await call(admin, `/admin/meetings/${meeting.id}/phase`, { phase: "in_progress", reason: "Local benchmark" }, "PUT");
  const imageIds = [];
  const photos = [];
  for (const width of [512, 1280, 1920]) photos.push(await fixtureImage(width, Math.round(width * 2 / 3)));
  report.fixture.image = photos[2].metadata;
  report.fixture.imageCorpus = photos.map(photo => photo.metadata);
  for (let i = 0; i < 3; i++) {
    const res = await admin.post("/api/images", { headers: { "Content-Type": "image/jpeg" }, data: photos[i].bytes });
    if (!res.ok()) throw Error("Fixture photo upload failed");
    imageIds.push((await res.json()).id);
  }
  const identityImages = [];
  for (let i = 0; i < 2; i++) {
    const res = await admin.post("/api/images", { headers: { "Content-Type": "image/jpeg" }, data: photos[i].bytes });
    if (!res.ok()) throw Error("Fixture identity image upload failed");
    identityImages.push((await res.json()).id);
  }
  report.fixture.images = 5;
  await call(admin, "/profile", { name: "Benchmark A", nickname: "benchmark", bio: "Local benchmark", avatar: identityImages[0], cover: identityImages[1] }, "PUT");
  const postIds = [];
  await call(admin, `/games/${games[0].id}/preferences`, { favorite: true, wishlist: true }, "PATCH");
  const otherAuthor = await request.newContext({ baseURL, storageState: otherStates[0], extraHTTPHeaders: { Origin: baseURL } });
  await call(otherAuthor, "/posts", { body: "Local other-member publication", link: null, game: null, spoiler: false, mentions: [], images: [] });
  await otherAuthor.dispose();
  report.fixture.posts = 37;
  for (let i = 0; i < 36; i++) postIds.push((await call(admin, "/posts", { body: "Local performance publication " + i, link: null, game: null, spoiler: false, mentions: [], images: i >= 33 ? [imageIds[i - 33]] : [] })).id);
  const storageState = await admin.storageState();
  const profileRoute = "/perfil/" + me.id;
  const routeKind = route => route.split("?")[0].split("/").map(p => /^[0-9]+$/.test(p) || p.length > 24 ? ":id" : p).join("/");
  const configs = [
    { name: "chromium-desktop-local", engine: chromium, viewport: { width: 1440, height: 900 }, cpu: 1, latency: 0, download: -1 },
    { name: "chromium-mobile-historical", engine: chromium, ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, cpu: 4, latency: 80, download: 200000 },
    { name: "chromium-320-local", engine: chromium, viewport: { width: 320, height: 844 }, cpu: 1, latency: 0, download: -1 },
    { name: "webkit-mobile-local", engine: webkit, ...devices["iPhone 13"], viewport: { width: 390, height: 844 }, cpu: null, latency: null, download: null },
    { name: "chromium-pwa-worker-local", engine: chromium, viewport: { width: 390, height: 844 }, cpu: 1, latency: 0, download: -1, sw: true },
  ].filter(c => matrix === "all" || c.name.includes(matrix));
  for (const config of configs) {
    const env = { name: config.name, viewport: config.viewport, cpu: config.cpu, latencyMs: config.latency, downloadBytesPerSecond: config.download, uploadBytesPerSecond: config.latency ? 90000 : -1, serviceWorkers: config.sw ? "allow" : "block", samples: [], cold: [], firstProfileSamples: [], transitions: [], deep: [], interactions: [], instability: [], security: [], soak: [], limitations: [] };
    report.environments.push(env);
    try { browser = await config.engine.launch({ headless: true }); }
    catch { env.limitations.push("Browser executable unavailable"); continue; }
    env.browserVersion = browser.version();
    async function pageInContext() {
      const context = await browser.newContext({ baseURL, storageState, viewport: config.viewport, ...(config.isMobile ? { isMobile: true, hasTouch: true, userAgent: config.userAgent } : {}), serviceWorkers: config.sw ? "allow" : "block" });
      // No external images, video, providers, telemetry or production API calls.
      await context.route(url => !["127.0.0.1", "localhost"].includes(url.hostname), route => route.abort("blockedbyclient"));
      const page = await context.newPage();
      let cdp;
      if (config.engine === chromium) {
        cdp = await context.newCDPSession(page);
        await cdp.send("Network.enable");
        await cdp.send("Performance.enable");
        await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: config.latency, downloadThroughput: config.download, uploadThroughput: config.latency ? 90000 : -1 });
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: config.cpu });
      }
      return { context, page, cdp };
    }
    // Cold uses a fresh HTTP/IndexedDB context for each observation; auth already provisioned.
    for (let i = -1; i < Math.min(samples, config.name.includes("historical") ? 30 : 3); i++) {
      const { context, page } = await pageInContext();
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.locator("article.post:visible").first().waitFor();
      const cold = await page.evaluate(() => ({ firstPostMs: performance.now() }));
      await page.locator(".month-card.compact:visible").waitFor();
      cold.monthCardMs = await page.evaluate(() => performance.now());
      const image = page.locator("article.post:visible .post-carousel img").first();
      await image.waitFor();
      cold.image = await image.evaluate(async el => { const start = performance.now(); await el.decode(); return { readyMs: performance.now(), decodeWaitMs: performance.now() - start, width: el.naturalWidth, height: el.naturalHeight, renderedWidth: el.getBoundingClientRect().width }; });
      cold.web = await page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        const snapshot = window.__CDG_PERFORMANCE__?.snapshot();
        const calls = performance.getEntriesByType("resource").filter(e => ["/api/me", "/api/posts", "/api/cycles/current"].includes(new URL(e.name).pathname));
        return { ttfbMs: nav.responseStart - nav.requestStart, fcpMs: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null, lcpMs: snapshot?.events.filter(e => e.name === "largest-contentful-paint").at(-1)?.value ?? null, cls: snapshot?.events.filter(e => e.name === "layout-shift").reduce((a, e) => a + (e.value || 0), 0) ?? null, waterfall: calls.map(e => ({ route: new URL(e.name).pathname, startMs: e.startTime, durationMs: e.duration, transferBytes: e.transferSize })), longTasks: snapshot?.events.filter(e => e.name === "longtask").length ?? null };
      });
      await page.evaluate(route => { window.__CDG_FIRST_PROFILE__ = performance.now(); location.hash = route; }, profileRoute);
      await page.locator(".profile-credential h1").waitFor();
      const firstProfile = { usefulMs: await page.evaluate(() => performance.now() - window.__CDG_FIRST_PROFILE__) };
      await page.locator(".credential-progress").waitFor();
      firstProfile.mainMs = await page.evaluate(() => performance.now() - window.__CDG_FIRST_PROFILE__);
      await page.locator(".profile-post-tile:visible").first().waitFor();
      firstProfile.gridMs = await page.evaluate(() => performance.now() - window.__CDG_FIRST_PROFILE__);
      if (i >= 0) env.firstProfileSamples.push(firstProfile);
      if (i >= 0) env.cold.push(cold);
      await context.close();
    }
    const { context, page, cdp } = await pageInContext();
    await page.goto("/");
    await page.locator("article.post:visible").first().waitFor();
    const network = [];
    const inflight = new Map();
    page.on("request", req => {
      if (!new URL(req.url()).pathname.startsWith("/api/")) return;
      const key = req.method() + " " + req.url();
      const item = { method: req.method(), route: routeKind(new URL(req.url()).pathname), at: performance.now(), duplicateConcurrent: [...inflight.values()].some(x => x.key === key), status: null, cancelled: false };
      network.push(item); inflight.set(req, { key, item });
    });
    page.on("requestfinished", async req => { const current = inflight.get(req); if (current) { current.item.status = (await req.response())?.status() ?? null; current.item.durationMs = performance.now() - current.item.at; inflight.delete(req); } });
    page.on("requestfailed", req => { const current = inflight.get(req); if (current) { current.item.cancelled = true; inflight.delete(req); } });
    async function navigate(route, useful, main = useful) {
      const startNetwork = network.length;
      await page.evaluate(({ route, useful, main }) => {
        window.__CDG_PERFORMANCE__?.reset(); performance.clearResourceTimings();
        performance.clearMarks("cdg:navigation:start"); performance.clearMeasures("cdg:navigation:useful"); performance.clearMeasures("cdg:navigation:main");
        performance.mark("cdg:navigation:start");
        window.__CDG_NAV__ = { start: performance.now(), useful: null, main: null, visual: null, loadingFrames: 0, frames: [], scroll: window.scrollY };
        location.hash = route;
        let previous = performance.now();
        const observe = () => {
          const state = window.__CDG_NAV__, now = performance.now();
          state.frames.push(now - previous); previous = now;
          const visible = selector => [...document.querySelectorAll(selector)].some(el => el.getClientRects().length > 0);
          if (!state.visual && document.querySelector('#main-content')) state.visual = now - state.start;
          if (visible('.feed-skeletons, .loading, [aria-label="Carregando publicações"]')) state.loadingFrames++;
          if (!state.useful && visible(useful)) { state.useful = now - state.start; performance.measure("cdg:navigation:useful", { start: state.start, end: now }); }
          if (!state.main && visible(main)) { state.main = now - state.start; performance.measure("cdg:navigation:main", { start: state.start, end: now }); }
          if (state.main || now - state.start > 25000) state.done = true;
          else requestAnimationFrame(observe);
        }; requestAnimationFrame(observe);
      }, { route, useful, main });
      await page.waitForFunction(() => window.__CDG_NAV__?.done, { timeout: 30000 });
      const value = await page.evaluate(() => {
        const state = window.__CDG_NAV__, snapshot = window.__CDG_PERFORMANCE__?.snapshot();
        const resources = performance.getEntriesByType("resource");
        return { usefulMs: state.useful, mainMs: state.main, firstFrameWithMainElementMs: state.visual, loadingFrames: state.loadingFrames, frameGapMs: Math.max(...state.frames), scrollY: window.scrollY, diagnostic: snapshot, resources: { requests: resources.length, transferBytes: resources.reduce((a, e) => a + e.transferSize, 0), cachedEncodedBytes: resources.filter(e => e.transferSize === 0).reduce((a, e) => a + e.encodedBodySize, 0) } };
      });
      if (route.startsWith("/perfil/") && !route.endsWith("/conquistas") && !route.endsWith("/acervo")) {
        value.images = await page.evaluate(async () => {
          const images = [...document.querySelectorAll("#main-content img")].filter(el => { const rect = el.getBoundingClientRect(); return rect.width && rect.top < innerHeight && rect.bottom > 0; });
          const start = performance.now();
          const results = await Promise.all(images.map(async el => { try { await el.decode(); return true; } catch { return false; } }));
          return { visibleImages: images.length, failed: results.filter(ok => !ok).length, decodeWaitMs: performance.now() - start, visualCompleteMs: performance.now() - window.__CDG_NAV__.start, estimatedDecodedBytes: images.reduce((a, el) => a + el.naturalWidth * el.naturalHeight * 4, 0) };
        });
      }
      value.network = network.slice(startNetwork).map(({ at, ...item }) => item);
      if (!value.mainMs) throw Error("Useful/main content not observed for " + routeKind(route));
      return value;
    }
    // B first visit, then a separate warm-up, then C >=30 revisits.
    env.firstProfile = await navigate(profileRoute, ".profile-credential h1", ".credential-progress");
    await page.locator(".credential-progress").waitFor();
    await page.locator(".profile-post-tile:visible").first().waitFor();
    env.firstProfile.completeGridMs = await page.evaluate(() => performance.now() - window.__CDG_NAV__.start);
    for (let i = -1; i < samples; i++) {
      await navigate("/", "article.post");
      const value = await navigate(profileRoute, ".profile-credential h1", ".credential-progress");
      if (i >= 0) env.samples.push(value);
    }
    for (let i = 0; i < 3; i++) for (const [route, selector] of [["/", "article.post"], ["/jogos", ".games-tabs"], ["/clube", ".club-members-grid"], [profileRoute, ".credential-progress"], ["/", "article.post"]]) env.transitions.push({ route: routeKind(route), ...await navigate(route, selector) });
    await save();
    if (!essential) {
    for (const [label, route, selector] of [["other-profile", "/perfil/" + others[0].id, ".profile-credential h1"], ["publication", "/?post=" + postIds.at(-1), "article.post"], ["game", "/jogo/" + games[0].id, ".game-detail h1"], ["meeting-lobby", "/encontro/" + meeting.id, "#main-content h1"], ["collection", profileRoute + "/acervo", ".collection-filters"], ["achievements", profileRoute + "/conquistas", ".profile-navigation"]]) {
      try {
        const value = await navigate(route, selector);
        if (label === "meeting-lobby") { await page.locator(".player-lobby").waitFor(); value.lobbyReadyMs = await page.evaluate(() => performance.now() - window.__CDG_NAV__.start); }
        if (label === "achievements") { await page.locator(".profile-achievements").waitFor(); value.achievementsReadyMs = await page.evaluate(() => performance.now() - window.__CDG_NAV__.start); }
        env.deep.push({ label, ...value }); await navigate("/", "article.post");
      }
      catch { env.deep.push({ label, error: "Main content unavailable" }); }
    }
    await navigate("/perfil/" + others[0].id, ".profile-credential h1");
    await page.locator(".profile-post-tile:visible").first().click();
    await page.locator(".profile-post-dialog article.post").waitFor();
    await page.getByRole("button", { name: "Fechar", exact: true }).last().click();
    await page.locator(".profile-post-dialog").waitFor({ state: "hidden" });
    env.deep.push({ label: "other-profile-publication-close", profilePreserved: await page.locator(".profile-credential:visible").isVisible() });
    await navigate(profileRoute + "/acervo", ".collection-filters");
    await page.getByRole("button", { name: /^Favoritos/ }).click();
    await page.locator(".collection-game").first().waitFor();
    await page.evaluate(() => window.scrollTo(0, 300));
    const collectionScrollBefore = await page.evaluate(() => window.scrollY);
    await page.locator(".collection-artwork").first().click();
    await page.locator(".game-detail").waitFor();
    await page.goBack();
    await page.locator(".collection-filters").waitFor();
    env.deep.push({ label: "collection-game-back", favoriteFilterPreserved: await page.getByRole("button", { name: /^Favoritos/ }).getAttribute("aria-pressed") === "true", scrollBefore: collectionScrollBefore, scrollAfter: await page.evaluate(() => window.scrollY) });
    // Real API mutations: response confirmation, UI feedback measured independently below.
    await navigate("/", "article.post");
    async function uiAction(label, locator, path, method) {
      await locator.evaluate(element => {
        const old = element.getAttribute("aria-pressed");
        element.addEventListener("pointerdown", () => {
          window.__CDG_ACTION__ = { start: performance.now(), visualMs: null };
          const observe = () => {
            const state = window.__CDG_ACTION__;
            if (element.disabled || element.getAttribute("aria-pressed") !== old) state.visualMs = performance.now() - state.start;
            else if (performance.now() - state.start < 10000) requestAnimationFrame(observe);
          }; requestAnimationFrame(observe);
        }, { once: true });
      });
      const responseWait = page.waitForResponse(res => new URL(res.url()).pathname === "/api" + path && res.request().method() === method);
      await locator.click();
      const response = await responseWait;
      const timing = await page.evaluate(() => ({ visualFeedbackMs: window.__CDG_ACTION__?.visualMs ?? null, serverConfirmationMs: window.__CDG_ACTION__ ? performance.now() - window.__CDG_ACTION__.start : null }));
      env.interactions.push({ label, ...timing, status: response.status(), feedbackDefinition: "first observed pressed-state change or disabled pending button at rAF, starting at pointerdown" });
    }
    const topPost = page.locator(`#post-${postIds.at(-1)}:visible`);
    for (const label of ["ui-like", "ui-unlike"]) await uiAction(label, topPost.getByRole("button", { name: /Curtidas/ }), `/posts/${postIds.at(-1)}/like`, label === "ui-like" ? "PUT" : "DELETE");
    for (const label of ["ui-save", "ui-unsave"]) await uiAction(label, topPost.getByRole("button", { name: label === "ui-save" ? "Salvar publicação" : "Remover dos salvos", exact: true }), `/posts/${postIds.at(-1)}/save`, label === "ui-save" ? "PUT" : "DELETE");
    env.eventTiming = await page.evaluate(() => ({ entries: window.__CDG_PERFORMANCE__?.snapshot().events.filter(e => e.name === "event").map(e => ({ durationMs: e.duration })) ?? [], inpMs: null, note: "raw Event Timing; no session-level interaction grouping/field INP" }));
    for (const [label, path, method, data] of [["comment", `/posts/${postIds.at(-1)}/comments`, "POST", { body: "Local benchmark comment", parent: null }], ["edit-profile", "/profile", "PUT", { name: "Benchmark A", nickname: "benchmark", bio: "Local benchmark" }], ["game-state", `/games/${games[0].id}/preferences`, "PATCH", { favorite: true, wishlist: false }]]) {
      const start = performance.now();
      const response = await page.request.fetch("/api" + path, { method, headers: { Origin: baseURL }, ...(data ? { data } : {}) });
      env.interactions.push({ label, serverConfirmationMs: performance.now() - start, status: response.status(), visualFeedbackMs: null, limitation: "API interaction, not a UI latency measurement" });
    }
    for (const status of [401, 403, 404, 429, 503]) {
      const ctx = await pageInContext();
      await ctx.page.goto("/#" + profileRoute);
      await ctx.page.locator(".credential-progress").waitFor();
      await ctx.page.evaluate(() => { location.hash = "/"; });
      await ctx.page.locator("article.post:visible").first().waitFor();
      await ctx.page.evaluate(() => { const now = Date.now.bind(Date); Date.now = () => now() + 180000; });
      await ctx.page.route("**/api/members/*/progress-summary", r => r.fulfill({ status, contentType: "application/json", body: JSON.stringify({ error: "Local fault injection" }) }));
      if (status === 401) await ctx.page.route("**/api/me", r => r.fulfill({ status: 401, json: { error: "Local expired session" } }));
      await ctx.page.evaluate(route => { location.hash = route; }, profileRoute);
      await ctx.page.waitForTimeout(1200);
      env.instability.push({ kind: "stale-cache-fault", status, credentialVisible: await ctx.page.locator(".profile-credential").isVisible(), progressVisible: await ctx.page.locator(".credential-progress").isVisible(), profileLoading: await ctx.page.locator(".credential-status[role=status]").isVisible() });
      await ctx.context.close();
    }
    await context.setOffline(true);
    const offlineStart = performance.now();
    await page.evaluate(route => { location.hash = route; }, profileRoute);
    await page.waitForTimeout(300);
    env.instability.push({ kind: "offline-revisit", waitMs: performance.now() - offlineStart, credentialVisible: await page.locator(".profile-credential").isVisible() });
    await context.setOffline(false);
    const timeoutPage = await pageInContext();
    await timeoutPage.page.route(/\/api\/posts(?:\?|$)/, async route => { await pause(16000); await route.abort().catch(() => {}); });
    await timeoutPage.page.goto("/");
    await timeoutPage.page.waitForTimeout(15500);
    env.instability.push({ kind: "feed-timeout", errorVisible: await timeoutPage.page.getByText("O feed demorou para responder.", { exact: true }).isVisible(), skeletonVisible: await timeoutPage.page.locator(".feed-skeletons").isVisible() });
    await timeoutPage.context.close();
    await navigate("/", "article.post");
    await navigate(profileRoute, ".credential-progress");
    if (soakMinutes > 0 && config.name.includes("historical")) {
      const soakStart = performance.now();
      for (let i = 0; performance.now() - soakStart < soakMinutes * 60000; i++) {
        await navigate(i % 2 ? profileRoute : "/", i % 2 ? ".credential-progress" : "article.post");
        if (i % 6 === 0) {
          const heap = cdp ? await cdp.send("Performance.getMetrics") : null;
          const dom = cdp ? await cdp.send("Memory.getDOMCounters") : null;
          env.soak.push({ elapsedMs: performance.now() - soakStart, heapUsedBytes: heap?.metrics.find(m => m.name === "JSHeapUsedSize")?.value ?? null, scriptDurationSeconds: heap?.metrics.find(m => m.name === "ScriptDuration")?.value ?? null, ...dom, requests: network.length, ...await page.evaluate(() => ({ liveDOM: document.querySelectorAll("*").length, diagnosticDropped: window.__CDG_PERFORMANCE__?.snapshot().dropped })) });
          console.log("SOAK", config.name, Math.round((performance.now() - soakStart) / 1000), "seconds");
          await save();
        }
        await pause(5000);
      }
      env.soakDurationMs = performance.now() - soakStart;
      if (cdp) {
        await cdp.send("HeapProfiler.collectGarbage");
        const heap = await cdp.send("Performance.getMetrics");
        env.postSoakGC = { explicitlyForcedAfterMeasurement: true, heapUsedBytes: heap.metrics.find(m => m.name === "JSHeapUsedSize")?.value ?? null, ...await cdp.send("Memory.getDOMCounters") };
      }
    }
    if (config === configs.at(-1)) {
    const isolated = await browser.newContext({ baseURL, storageState: otherStates[1], serviceWorkers: "block" });
    const privatePage = await isolated.newPage();
    await privatePage.goto("/");
    await privatePage.locator("article.post:visible").first().waitFor();
    const nonAdmin = await privatePage.request.get("/api/admin/members");
    env.security.push({ kind: "admin-authorization", nonAdminStatus: nonAdmin.status() });
    // The UI clears private DOM before the sign-out response clears cookies.
    await Promise.all([
      privatePage.waitForResponse(res => new URL(res.url()).pathname === "/api/auth/sign-out" && res.ok()),
      privatePage.getByRole("button", { name: "Sair do clube", exact: true }).first().click(),
    ]);
    await privatePage.waitForFunction(() => document.querySelectorAll("article.post").length === 0);
    env.security.push({ kind: "ui-logout", privateArticlesVisible: await privatePage.locator("article.post:visible").count(), feedDiskEntries: await privatePage.evaluate(async () => { const db = await new Promise(resolve => { const r = indexedDB.open("clube-feed-v1", 1); r.onsuccess = () => resolve(r.result); }); const count = await new Promise(resolve => { const r = db.transaction("views").objectStore("views").count(); r.onsuccess = () => resolve(r.result); }); db.close(); return count; }) });
    await isolated.clearCookies();
    await isolated.addCookies(otherStates[0].cookies);
    // A hash-only navigation would reuse the signed-out React tree.
    await privatePage.goto("/?switch=1#/perfil/" + others[0].id);
    await privatePage.locator(".profile-credential h1").waitFor();
    env.security.push({ kind: "account-switch", correctIdentity: (await privatePage.locator(".profile-credential h1").textContent()) === "Benchmark 2" });
    const blocked = await admin.put("/api/admin/members/" + others[0].id, { data: { status: "blocked" } });
    const blockedResponse = await privatePage.request.get("/api/posts");
    await privatePage.reload();
    env.security.push({ kind: "blocked-member", mutationStatus: blocked.status(), privateFeedStatus: blockedResponse.status(), privateArticlesVisible: await privatePage.locator("article.post:visible").count() });
    await isolated.close();
    const removed = await admin.delete("/api/posts/" + postIds.at(-1));
    const removedRead = await admin.get("/api/posts/" + postIds.at(-1));
    await navigate("/", "article.post");
    await navigate(profileRoute, ".credential-progress");
    await page.locator(".profile-post-tile:visible").first().click();
    const staleDeletedContentVisible = await page.locator(".profile-post-dialog .post-body").textContent().then(text => text === "Local performance publication 35").catch(() => null);
    env.security.push({ kind: "deleted-post", deleteStatus: removed.status(), readStatus: removedRead.status(), staleDeletedContentVisible });
    const signout = await page.request.post("/api/auth/sign-out", { headers: { Origin: baseURL }, data: {} });
    const denied = await page.request.get("/api/posts");
    env.security.push({ kind: "server-signout", signoutStatus: signout.status(), privateFeedStatus: denied.status(), cacheControl: denied.headers()["cache-control"] });
    await page.reload();
    env.security.push({ kind: "reload-after-signout", privateArticlesVisible: await page.locator("article.post:visible").count() });
    }
    }
    env.networkSummary = { requests: network.length, cancelled: network.filter(r => r.cancelled).length, concurrentDuplicates: network.filter(r => r.duplicateConcurrent).length, statuses: Object.fromEntries([...new Set(network.map(r => r.status))].map(status => [String(status), network.filter(r => r.status === status).length])) };
    env.summary = { revisitUsefulMs: statistics(env.samples.map(s => s.usefulMs)), revisitMainMs: statistics(env.samples.map(s => s.mainMs)), profileRequests: statistics(env.samples.map(s => s.network.length)), loadingFrames: statistics(env.samples.map(s => s.loadingFrames)), coldFirstPostMs: statistics(env.cold.map(s => s.firstPostMs)) };
    env.summary.firstProfileUsefulMs = statistics(env.firstProfileSamples.map(s => s.usefulMs));
    env.summary.firstProfileMainMs = statistics(env.firstProfileSamples.map(s => s.mainMs));
    const queryEvents = env.samples.flatMap(s => s.diagnostic?.events ?? []).filter(e => /^query:(fresh|stale|miss|reuse)$/.test(e.name));
    const outcomes = Object.fromEntries(["fresh", "stale", "miss", "reuse"].map(key => [key, queryEvents.filter(e => e.name === "query:" + key).length]));
    env.summary.queryCache = { ...outcomes, observations: queryEvents.length, freshHitRate: queryEvents.length ? outcomes.fresh / queryEvents.length : null, note: "hook observations, not all app fetches; reuse is separate from cached hits" };
    env.summary.reactRenderMsPerRevisit = statistics(env.samples.map(s => s.diagnostic.events.filter(e => e.name.startsWith("react:")).reduce((a, e) => a + (e.duration || 0), 0)));
    await context.close();
    await browser.close(); browser = undefined;
    await save();
    console.log("BENCHMARK", env.name, JSON.stringify(env.summary));
  }
  await admin.dispose();
} catch (error) {
  // Do not serialize arbitrary error messages or page state; they may contain credentials.
  report.failures.push({ type: error.name, message: String(error.message).replace(/[a-f0-9]{20,}/gi, ":redacted").slice(0, 250) });
  process.exitCode = 1;
} finally {
  await browser?.close();
  report.finishedAt = new Date().toISOString();
  await save();
  if (process.platform === "win32") {
    try { execFileSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }); } catch {}
  } else server.kill("SIGTERM");
}
