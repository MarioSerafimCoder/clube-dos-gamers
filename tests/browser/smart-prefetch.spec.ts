import { test, expect, type Page } from "@playwright/test";
import { fixture } from "../fixtures/navigation";

test.beforeEach(async ({ page }) => {
  const home = await page.request.get("/");
  const entry = (await home.text()).match(/src="([^"]*index-[^"]+\.js)"/)?.[1];
  expect(entry).toBeTruthy();
  expect(await (await page.request.get(entry!)).text()).toContain("__CDG_PERFORMANCE__");
});
test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
const go = (page: Page, route: string) => page.evaluate(route => { location.hash = route; }, route);
const events = (page: Page) => page.evaluate(() => window.__CDG_PERFORMANCE__?.snapshot().events ?? []);
const flush = (page: Page) => page.evaluate(() => (window as any).flushPrefetchIdle());
const started = async (page: Page) => (await events(page)).filter(event => event.name === "prefetch:started:module");
async function controlledIdle(page: Page) {
  await page.addInitScript(() => {
    let next = 0;
    const idle = new Map<number, IdleRequestCallback>();
    window.requestIdleCallback = callback => { idle.set(++next, callback); return next; };
    window.cancelIdleCallback = id => { idle.delete(id); };
    Object.assign(window, { flushPrefetchIdle: () => {
      const entry = idle.entries().next().value;
      if (entry) { idle.delete(entry[0]); entry[1]({ didTimeout: false, timeRemaining: () => 50 }); }
    } });
  });
}
async function drain(page: Page, name: string) {
  await expect.poll(async () => { await flush(page); return (await events(page)).some(event => event.name === name); }).toBe(true);
}

test("prefetch: primeiro post/P0 antes dos módulos; navegação compartilha import e cache fresco; Worker bloqueado", async ({ page }) => {
  const { calls } = await fixture(page); await controlledIdle(page);
  let releaseFeed = () => {}, releaseCurrent = () => {}, releaseModule = () => {}, moduleReads = 0, feedWaiting = false, currentWaiting = false;
  await page.route(/\/api\/posts(?:\?.*)?$/, async route => {
    await new Promise<void>(resolve => { releaseFeed = resolve; feedWaiting = true; }); await route.fallback();
  });
  await page.route("**/api/cycles/current", async route => {
    await new Promise<void>(resolve => { releaseCurrent = resolve; currentWaiting = true; }); await route.fallback();
  });
  await page.route(/\/assets\/profile-[^/]+\.js$/, async route => {
    moduleReads++; await new Promise<void>(resolve => { releaseModule = resolve; }); await route.continue();
  });
  await page.goto("/"); await expect.poll(() => feedWaiting).toBe(true); await flush(page); expect(await started(page)).toHaveLength(0);
  releaseFeed(); await expect(page.locator("article.post:visible").first()).toBeVisible();
  // Start the existing home idle work; current-cycle remains a real foreground query.
  for (let i = 0; i < 4; i++) await flush(page);
  await expect.poll(() => currentWaiting).toBe(true);
  expect(await started(page)).toHaveLength(0);
  releaseCurrent();
  await drain(page, "prefetch:started:module"); await expect.poll(() => moduleReads).toBe(1);
  expect(await started(page)).toHaveLength(1);
  expect(calls.filter(call => /GET \/api\/members\//.test(call))).toHaveLength(0);
  expect(calls.filter(call => /GET \/api\/posts\?author=/.test(call))).toHaveLength(0);
  expect((await events(page)).some(event => event.name === "prefetch:skipped-fresh:query")).toBe(true);
  expect((await events(page)).some(event => event.name === "prefetch:blocked-budget:query")).toBe(true);
  await go(page, "/perfil/navigation-a"); releaseModule();
  await expect(page.locator(".credential-progress:visible")).toBeVisible();
  await expect.poll(async () => (await events(page)).filter(event => event.name === "prefetch:used:module").length).toBe(1);
  expect(moduleReads).toBe(1);
  const before = calls.filter(call => /progress-summary|posts\?author=/.test(call)).length;
  await go(page, "/"); await expect(page.locator("article.post:visible").first()).toBeVisible();
  await go(page, "/perfil/navigation-a"); await expect(page.locator(".credential-progress:visible")).toBeVisible();
  expect(calls.filter(call => /progress-summary|posts\?author=/.test(call))).toHaveLength(before);
});

test("prefetch: saveData/conexão lenta/oculto/offline bloqueiam; fallback sem APIs funciona", async ({ page }) => {
  await fixture(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "connection", { configurable: true, value: undefined });
    Object.defineProperty(window, "requestIdleCallback", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
  });
  await page.goto("/"); await expect(page.locator("article.post:visible").first()).toBeVisible();
  await page.waitForTimeout(180); expect(await started(page)).toHaveLength(0);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData: true, effectiveType: "4g" } });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(180); expect(await started(page)).toHaveLength(0);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "connection", { configurable: true, value: { effectiveType: "2g" } });
    window.dispatchEvent(new Event("online"));
  });
  await page.waitForTimeout(180); expect(await started(page)).toHaveLength(0);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "connection", { configurable: true, value: undefined });
    window.dispatchEvent(new Event("online"));
    document.querySelector<HTMLAnchorElement>('a[aria-label="Meu perfil"]')?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
  });
  await expect.poll(async () => (await started(page)).length).toBeGreaterThan(0);
});

test("prefetch: logout cancela preparação e conclusão tardia não inicia trabalho privado", async ({ page }) => {
  const { calls } = await fixture(page); await controlledIdle(page);
  let release = () => {}, reads = 0;
  await page.route(/\/assets\/profile-[^/]+\.js$/, async route => {
    reads++; await new Promise<void>(resolve => { release = resolve; }); await route.continue();
  });
  await page.goto("/"); await expect(page.locator("article.post:visible").first()).toBeVisible();
  await drain(page, "prefetch:started:module"); await expect.poll(() => reads).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("clube-auth-invalid")));
  await expect(page.getByRole("button", { name: "Entrar no clube", exact: true })).toBeVisible();
  release(); await page.waitForTimeout(150); await flush(page);
  const log = await events(page);
  expect(log.filter(event => event.name === "prefetch:cancelled:module")).toHaveLength(1);
  expect(log.filter(event => event.name === "prefetch:completed:module")).toHaveLength(0);
  expect(calls.filter(call => /GET \/api\/members\/|posts\?author=/.test(call))).toHaveLength(0);
  expect(await page.locator("[data-retained-section]").count()).toBe(0);
});

test("prefetch: próxima página do catálogo usa só cache local; Worker somente após clique", async ({ page }) => {
  await fixture(page);
  let pages = 0;
  await page.addInitScript(() => { Object.defineProperty(navigator, "connection", { configurable: true, value: Object.assign(new EventTarget(), { effectiveType: "4g", saveData: false }) }); });
  await page.route("**/api/catalog?*", route => route.fulfill({ json: { enabled: true, maxYear: 2006 } }));
  await page.route("**/api/catalog/filters?*", route => route.fulfill({ json: { platforms: [], genres: [], themes: [] } }));
  await page.route("**/api/catalog/explore?*", route => {
    pages++;
    const next = new URL(route.request().url()).searchParams.get("offset") === "24";
    return route.fulfill({ json: { items: [{ id: next ? 102 : 101, title: next ? "Next local catalog" : "First local catalog", platforms: [], genres: [] }], next: next ? null : "24", metric: "rated" } });
  });
  await page.goto("/"); await expect(page.locator("article.post:visible").first()).toBeVisible();
  await go(page, "/jogos/explorar");
  const button = page.getByRole("button", { name: "Carregar mais jogos", exact: true });
  await expect(button).toBeVisible(); await button.scrollIntoViewIfNeeded();
  await expect.poll(async () => (await events(page)).some(event => event.name === "prefetch:blocked-budget:catalog")).toBe(true);
  expect(pages).toBe(1);
  await button.click(); await expect(page.locator('strong[title="Next local catalog"]')).toBeVisible(); expect(pages).toBe(2);
});

test("C04: consumidor real reassina em 150 ms; último consumidor aborta catálogo sem gravar resposta antiga", async ({ page }) => {
  await fixture(page);
  const reads: number[] = []; const releases = new Map<number, () => void>();
  await page.addInitScript(() => {
    const original = window.fetch.bind(window), aborts: string[] = [];
    Object.assign(window, { metadataAborts: aborts });
    window.fetch = (input, init) => {
      if (String(input).includes("metadata=1")) init?.signal?.addEventListener("abort", () => aborts.push(String(input)), { once: true });
      return original(input, init);
    };
  });
  await page.route("**/api/catalog/games/*?metadata=1", async route => {
    const id = Number(new URL(route.request().url()).pathname.split("/").at(-1)); reads.push(id);
    await new Promise<void>(resolve => { releases.set(id, resolve); });
    await route.fulfill({ json: { id, title: "Shared catalog " + id, platforms: [], artworks: [], screenshots: [], video: null } }).catch(() => {});
  });
  await page.goto("/#/jogo/igdb-42"); await expect.poll(() => reads.length).toBe(1);
  await page.evaluate(() => { location.hash = "/"; setTimeout(() => { location.hash = "/jogo/igdb-42"; }, 50); });
  await page.waitForTimeout(120);
  releases.get(42)!(); await expect(page.getByRole("heading", { name: "Shared catalog 42" })).toBeVisible();
  expect(reads.filter(id => id === 42)).toHaveLength(1);
  expect(await page.evaluate(() => (window as any).metadataAborts)).toHaveLength(0);
  await go(page, "/jogo/igdb-43"); await expect.poll(() => reads.includes(43)).toBe(true);
  await go(page, "/"); await expect(page.locator("article.post:visible").first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).metadataAborts.some((path: string) => path.includes("/43?")))).toBe(true);
  releases.get(43)!();
  await go(page, "/jogo/igdb-43"); await expect.poll(() => reads.filter(id => id === 43).length).toBe(2);
  releases.get(43)!(); await expect(page.getByRole("heading", { name: "Shared catalog 43" })).toBeVisible();
});
