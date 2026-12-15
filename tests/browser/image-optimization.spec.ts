import { test, expect } from "@playwright/test";
import { fixture } from "../fixtures/navigation";
test.beforeEach(async ({ page }) => {
  const home = await page.request.get("/");
  const entry = (await home.text()).match(/src="([^"]*index-[^"]+\.js)"/)?.[1];
  expect(entry).toBeTruthy();
  expect(await (await page.request.get(entry!)).text()).toContain("__CDG_PERFORMANCE__");
});
test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });

test("imagem crítica tem prioridade; fotos fora da viewport não competem nem liberam prefetch durante download", async ({ page }) => {
  await fixture(page);
  await page.route(/\/api\/posts(?:\?.*)?$/, route => route.fulfill({ json: { items: Array.from({ length: 8 }, (_, i) => ({
    id: i + 1, author: "navigation-a", authorName: "navigation-a", body: "Local photograph " + i, images: [i + 1], mentions: [], likes: 0, comments: 0, created: 1700000000 - i,
  })), next: null, revision: 1 } }));
  const photos: number[] = [];
  let release = () => {};
  await page.route("**/api/images/*", async route => {
    const id = Number(new URL(route.request().url()).pathname.split("/").at(-1)); photos.push(id);
    if (id === 1) await new Promise<void>(resolve => { release = resolve; });
    return route.fallback({ url: new URL("/api/images/1", route.request().url()).href });
  });
  await page.goto("/"); await expect(page.locator("article.post:visible").first()).toBeVisible();
  const first = page.locator(".post-carousel img").first();
  await expect(first).toHaveAttribute("fetchpriority", "high");
  await expect(first).toHaveAttribute("decoding", "async");
  await expect.poll(() => photos.includes(1)).toBe(true);
  await page.waitForTimeout(200);
  expect(photos).not.toContain(8); // A second photograph may already intersect the viewport.
  expect(photos.length).toBeLessThan(8);
  expect(await page.evaluate(() => window.__CDG_PERFORMANCE__?.snapshot().events.filter(event => event.name === "prefetch:started:module").length)).toBe(0);
  release(); await expect.poll(() => first.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  const last = page.locator(".post-carousel img").nth(7);
  await last.scrollIntoViewIfNeeded(); await expect.poll(() => photos.includes(8)).toBe(true);
});

test("grade preserva imagem privada original/DOM, elimina canvas e descarta mídia no logout", async ({ page }) => {
  const { calls } = await fixture(page);
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    Object.assign(window, { thumbnailConversions: 0 });
    HTMLCanvasElement.prototype.toBlob = function (...args) { (window as any).thumbnailConversions++; return original.apply(this, args); };
  });
  await page.goto("/#/perfil/navigation-a");
  const image = page.locator(".profile-post-tile img").first(); await image.scrollIntoViewIfNeeded();
  await expect(image).toHaveAttribute("src", "/api/images/1?variant=thumb");
  await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
  const node = await image.elementHandle(), reads = calls.filter(call => call === "GET /api/images/1?variant=thumb").length;
  await page.evaluate(() => { location.hash = "/"; }); await expect(page.locator("article.post:visible").first()).toBeVisible();
  await page.evaluate(() => { location.hash = "/perfil/navigation-a"; }); await expect(image).toBeVisible();
  expect(await page.evaluate(node => document.querySelector(".profile-post-tile img") === node, node)).toBe(true);
  expect(calls.filter(call => call === "GET /api/images/1?variant=thumb")).toHaveLength(reads);
  expect(await page.evaluate(() => (window as any).thumbnailConversions)).toBe(0);
  expect(await page.evaluate(() => [...(window as any).navigationURLs.created].length)).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new Event("clube-auth-invalid")));
  await expect(page.locator(".auth-form")).toBeVisible();
  expect(await page.locator('img[src^="/api/images/"]').count()).toBe(0);
});
