import { test, expect, type Page } from "@playwright/test";
import { fixture } from "../fixtures/navigation";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
const post = (id: number) => ({ id, author: "navigation-a", authorName: "navigation-a",
  body: "Audit publication " + id, images: [], likes: 0, comments: 0, mentions: [], created: 1700000000 + id });
const cards = (page: Page) => page.locator("article.post:visible");
async function feedFixture(page: Page) {
  await fixture(page);
  await page.route("**/api/posts?*", route => {
    const cursor = new URL(route.request().url()).searchParams.get("cursor");
    const items = Array.from({ length: 10 }, (_, index) => post((cursor ? 10 : 20) - index));
    return route.fulfill({ json: { items, next: cursor ? null : "1700000011.11", revision: 20 } });
  });
  await page.route("**/api/posts/updates?*", route => route.fulfill({
    json: { reset: false, revision: 20, posts: [], deleted: [], hasMore: false }
  }));
}
async function paginate(page: Page) {
  const more = page.getByRole("button", { name: "Mais conversas do clube" });
  // The sentinel can load the next page while scrolling toward the button.
  await more.scrollIntoViewIfNeeded().catch(() => {});
  if (await cards(page).count() === 10 && await more.isVisible())
    await more.click({timeout:3000}).catch(async error => {
      if (await cards(page).count() !== 20) throw error;
    });
  await expect(cards(page)).toHaveCount(20);
}

test("feed warm retains loaded pages and applies deletion; idle tabs stop writing", async ({ page, context }) => {
  await context.addInitScript(() => {
    const count = { updated: 0 };
    const send = BroadcastChannel.prototype.postMessage;
    BroadcastChannel.prototype.postMessage = function(data) {
      if (data?.type === "updated") count.updated++;
      return send.call(this, data);
    };
    Object.assign(window, { auditCount: count });
  });
  await feedFixture(page);
  await page.goto("/");
  await expect(cards(page)).toHaveCount(10);
  await paginate(page);
  await page.waitForTimeout(350);
  await page.route("**/api/posts/updates?*", route => route.fulfill({
    json: { reset: false, revision: 21, posts: [post(21)], deleted: [15], hasMore: false }
  }));
  await page.reload();
  await expect(page.locator("#post-21")).toBeVisible();
  await expect(page.locator("#post-15")).toHaveCount(0);
  await expect(cards(page)).toHaveCount(20);
  const other = await context.newPage();
  await feedFixture(other);
  await other.route("**/api/posts/updates?*", route => route.fulfill({
    json: { reset: false, revision: 21, posts: [], deleted: [], hasMore: false }
  }));
  await other.goto("/");
  await expect(cards(other)).toHaveCount(20);
  await page.waitForTimeout(600);
  const counts = async () => Promise.all([page, other].map(tab => tab.evaluate(() =>
    (window as unknown as { auditCount: { updated: number } }).auditCount.updated)));
  const before = await counts();
  await page.waitForTimeout(1000);
  expect(await counts()).toEqual(before);
  await other.close();
});

test("notifications retain the displaced item when a new first page arrives", async ({ page }) => {
  await fixture(page);
  let latest = 60;
  await page.route("**/api/notifications**", route => {
    const query = new URL(route.request().url()).searchParams;
    const upper = Number(query.get("before")) || latest + 1;
    return route.fulfill({ json: Array.from({ length: 30 }, (_, index) => ({
      id: upper - index - 1, kind: "like", message: "Audit notice " + (upper - index - 1),
      ref: "1", seen: 1, created: 1700000000
    })) });
  });
  await page.goto("/#/notificacoes");
  await page.getByText("Mais notificações").click();
  await expect(page.locator(".notice-row")).toHaveCount(60);
  await page.evaluate(() => { location.hash = "/"; });
  await expect(cards(page).first()).toBeVisible();
  latest = 61;
  await page.evaluate(() => { const now = Date.now.bind(Date); Date.now = () => now() + 25000; location.hash = "/notificacoes"; });
  await expect(page.getByText("Audit notice 61", { exact: true })).toBeVisible();
  await expect(page.getByText("Audit notice 31", { exact: true })).toBeVisible();
  await expect(page.locator(".notice-row")).toHaveCount(61);
});

test("private persisted collection waits for verified account and drops denied data", async ({ page }) => {
  await fixture(page);
  await page.goto("/#/perfil/navigation-a/acervo");
  await expect(page.locator(".collection-game").first()).toBeVisible();
  await page.waitForTimeout(450);
  let release!: () => void;
  await page.route("**/api/me", async route => {
    await new Promise<void>(resolve => { release = resolve; });
    return route.fulfill({ json: { id: "navigation-a", name: "navigation-a", status: "active", role: "member" } });
  });
  let finish!: () => void;
  await page.route("**/api/collection?*", async route => {
    await new Promise<void>(resolve => { finish = resolve; });
    return route.fulfill({ status: 403, json: { error: "Denied" } });
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect.poll(() => Boolean(release)).toBe(true);
  await expect(page.locator(".collection-game")).toHaveCount(0);
  release();
  await expect(page.locator(".collection-game").first()).toBeVisible();
  await expect.poll(() => Boolean(finish)).toBe(true);
  finish();
  await expect(page.locator(".collection-game")).toHaveCount(0);
});
test("valid cached feed can paginate after the initial refresh times out", async ({ page }) => {
  await feedFixture(page);
  await page.goto("/");
  await expect(cards(page)).toHaveCount(10);
  await page.waitForTimeout(250);
  let requestStarted = false;
  let release!: () => void;
  await page.route("**/api/posts/updates?*", async route => {
    requestStarted = true;
    await new Promise<void>(resolve => { release = resolve; });
    await route.fulfill({ json: { reset: false, revision: 20, posts: [], deleted: [] } }).catch(() => {});
  });
  await page.reload();
  await expect(cards(page)).toHaveCount(10);
  await expect.poll(() => requestStarted).toBe(true);
  await page.clock.install();
  await page.clock.fastForward(16000);
  await expect(page.getByText("O feed demorou para responder.")).toBeVisible({ timeout: 20000 });
  await paginate(page);
  release();
});
test("an expired session after closing the app purges the old private feed", async ({ page }) => {
  await feedFixture(page);
  await page.goto("/");
  await expect(cards(page)).toHaveCount(10);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("clube-feed-snapshot-owner"))).toBe("navigation-a");
  await page.route("**/api/me", route => route.fulfill({ status: 401, json: { error: "Sessão encerrada" } }));
  await page.reload();
  await expect(page.locator(".auth-form")).toBeVisible();
  await expect.poll(() => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("clube-feed-v1", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const count = await new Promise<number>((resolve, reject) => {
      const request = db.transaction("views").objectStore("views").count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return count;
  })).toBe(0);
});
