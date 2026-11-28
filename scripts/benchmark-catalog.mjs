import { chromium } from "@playwright/test";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const builds = process.argv.slice(2);
if (!builds.length) throw Error("Informe os diretórios dos builds a comparar.");
const types = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", woff2: "font/woff2" };
const game = {
  id: 1970, title: "Catálogo benchmark", year: 1995, alternatives: [], platforms: ["Super Nintendo"],
  platformIds: [19], platformOptions: [], genres: [], genreIds: [], genreOptions: [],
  themes: [], themeIds: [], themeOptions: [], franchises: [], publishers: [], developers: [],
  modes: [], screenshots: [], artworks: [], similar: [], externalRatingCount: 0,
  criticRatingCount: 0, combinedRatingCount: 0,
};
const personal = { status: null, wishlist: false, favorite: false, rating: null };
const fixtures = {
  "/me": { id: "benchmark", name: "Benchmark", status: "active", role: "member" },
  "/catalog": { enabled: true, maxYear: 2006 },
  "/catalog/filters": { platforms: [], genres: [], themes: [] },
  "/catalog/personal": { [game.id]: personal },
  "/catalog/explore": { items: [{ ...game, personal }], next: null, metric: "igdb_visits" },
  ["/catalog/games/" + game.id]: { ...game, personal },
};
const browser = await chromium.launch();
try {
  for (const build of builds) {
    const root = resolve(build);
    const server = createServer(async (request, response) => {
      const pathname = new URL(request.url, "http://localhost").pathname;
      const file = resolve(root, "." + (pathname === "/" ? "/index.html" : pathname));
      try {
        if (!file.startsWith(root + sep)) throw Error("Arquivo fora do build");
        response.setHeader("Content-Type", types[file.split(".").at(-1)] ?? "application/octet-stream");
        response.end(await readFile(file));
      } catch { response.statusCode = 404; response.end(); }
    });
    await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
    const base = "http://127.0.0.1:" + server.address().port;
    const samples = {};
    try {
      for (let trial = 0; trial < 10; trial++) {
        const context = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, isMobile: true });
        const page = await context.newPage();
        let requests = [];
        await page.route("**/api/**", async (route) => {
          const url = new URL(route.request().url());
          const endpoint = url.pathname.slice(4);
          const response = url.searchParams.has("personal") && endpoint.startsWith("/catalog/games/")
            ? { personal } : fixtures[endpoint] ?? [];
          const body = JSON.stringify(response);
          requests.push({ endpoint, bytes: Buffer.byteLength(body), metadata: endpoint.startsWith("/catalog") && !url.searchParams.has("personal") && endpoint !== "/catalog/personal" });
          await delay(endpoint.startsWith("/catalog") && endpoint !== "/catalog/personal" && !url.searchParams.has("personal") ? 85 : 25);
          await route.fulfill({ body, contentType: "application/json" }).catch(() => {});
        });
        const link = page.getByRole("link", { name: new RegExp(game.title) }).first();
        const heading = page.getByRole("heading", { name: game.title, exact: true });
        async function measure(label, action, shown) {
          requests = [];
          const start = performance.now();
          await action();
          await shown.waitFor();
          const ms = performance.now() - start;
          await delay(145);
          (samples[label] ??= []).push({ ms, requests: requests.length,
            metadata: requests.filter((request) => request.metadata).length, bytes: requests.reduce((sum, entry) => sum + entry.bytes, 0) });
        }
        await measure("catalogoFrio", () => page.goto(base + "/#/jogos"), link);
        await measure("catalogoReaberto", () => page.reload(), link);
        const search = page.getByRole("searchbox", { name: "Buscar jogos" });
        await measure("pesquisaInedita", async () => {
          await search.fill("Chrono Trigger");
          await page.waitForResponse((response) => new URL(response.url()).searchParams.get("q") === "Chrono Trigger");
        }, link);
        await measure("pesquisaReaberta", () => page.reload(), link);
        await measure("fichaFria", () => link.click(), heading);
        await measure("fichaReaberta", () => page.reload(), heading);
        await context.close();
      }
      for (const [scenario, values] of Object.entries(samples)) {
        const sorted = values.map(({ ms }) => ms).sort((a, b) => a - b);
        const mean = (key) => Math.round(values.reduce((sum, value) => sum + value[key], 0) / values.length * 10) / 10;
        console.log(JSON.stringify({ build, scenario, avg: mean("ms"), median: Math.round((sorted[4] + sorted[5]) / 2),
          p95: Math.round(sorted[9]), requests: mean("requests"), metadata: mean("metadata"), bytes: mean("bytes") }));
      }
    } finally { await new Promise((closed) => server.close(closed)); }
  }
} finally { await browser.close(); }
