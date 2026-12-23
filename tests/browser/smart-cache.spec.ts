import { test, expect } from "@playwright/test";
import { fixture } from "../fixtures/navigation";
test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
const go = (page: import("@playwright/test").Page, route: string) => page.evaluate(route => { location.hash = route; }, route);
const profile = (page: import("@playwright/test").Page) => page.locator('[data-retained-section="profile"]');
const summary = { xp: 0, level: 1, title: "Jogador", badgeCount: 0, badgeCodes: [], credential: { number: 1, joined: 1700000000 } };

test("cache: stale preserva progresso em revalidação/503 e retry exato não refaz perfil básico", async ({ page }) => {
  const { calls } = await fixture(page);
  let reads = 0, release = () => {};
  await page.route("**/api/members/navigation-a/progress-summary?credential=1", async route => {
    reads++;
    if (reads === 2) { await new Promise<void>(resolve => { release = resolve; }); return route.fulfill({ status: 503, json: { error: "Progress temporarily unavailable" } }); }
    return route.fulfill({ json: { ...summary, xp: reads === 1 ? 0 : 40 } });
  });
  await page.goto("/#/perfil/navigation-a");
  await expect(profile(page).locator(".credential-progress")).toBeVisible();
  await go(page, "/"); await expect(page.locator("article.post:visible").first()).toBeVisible();
  await go(page, "/perfil/navigation-a");
  await expect(profile(page)).toBeVisible(); expect(reads).toBe(1);
  await go(page, "/");
  await page.evaluate(() => { const now = Date.now.bind(Date); Date.now = () => now() + 61000; });
  await go(page, "/perfil/navigation-a");
  await expect.poll(() => reads).toBe(2);
  await expect(profile(page).locator(".credential-progress")).toBeVisible();
  await expect(profile(page).locator(".credential-status[role=status]")).toHaveCount(0);
  release();
  await expect(page.getByText("Progress temporarily unavailable", { exact: true })).toBeVisible();
  await expect(profile(page).locator(".credential-progress")).toBeVisible();
  await page.getByRole("button", { name: "Tentar novamente", exact: true }).click();
  await expect(profile(page).locator(".credential-xp-count")).toContainText("40");
  expect(reads).toBe(3);
  expect(calls.filter(call => call === "GET /api/members/navigation-a")).toHaveLength(0);
});

test("cache: perfil confirmado vence GET antigo e propaga identidade sem invalidar diretório", async ({ page }) => {
  const { calls } = await fixture(page);
  let reads = 0, release = () => {};
  await page.addInitScript(() => {
    const native = fetch.bind(window);
    window.fetch = (input, init) => native(input, String(input) === "/api/members/navigation-a" ? { ...init, signal: undefined } : init);
  });
  await page.route("**/api/members/navigation-a", async route => {
    reads++;
    await new Promise<void>(resolve => { release = resolve; });
    return route.fulfill({ json: { id: "navigation-a", name: "Old name", nickname: null, avatar: null, cover: null, profile: "{}" } });
  });
  await page.route("**/api/profile", route => route.fulfill({ json: { id: "navigation-a" } }));
  await page.goto("/#/perfil/navigation-a");
  await expect(profile(page).locator(".credential-progress")).toBeVisible();
  await go(page, "/"); await expect(page.locator("article.post:visible").first()).toBeVisible();
  await page.evaluate(() => { const now = Date.now.bind(Date); Date.now = () => now() + 301000; });
  await go(page, "/perfil/navigation-a");
  await expect.poll(() => reads).toBe(1);
  await expect(profile(page).getByRole("heading", { name: "navigation-a", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Opções do perfil" }).click();
  await page.getByRole("button", { name: "Editar perfil", exact: true }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Confirmed name");
  await page.getByLabel("Nickname", { exact: true }).fill("confirmed");
  await page.getByRole("dialog").getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(profile(page).getByRole("heading", { name: "Confirmed name", exact: true })).toBeVisible();
  release(); await page.waitForTimeout(100);
  await expect(profile(page).getByRole("heading", { name: "Confirmed name", exact: true })).toBeVisible();
  await go(page, "/");
  await expect(page.locator("article.post:visible .author strong").first()).toHaveText("Confirmed name");
  expect(reads).toBe(1);
  expect(calls.filter(call => call === "GET /api/members")).toHaveLength(0);
});

test("cache: estado confirmado do jogo aparece no acervo durante revalidação seletiva", async ({ page }) => {
  const { calls } = await fixture(page);
  let favorite = 1, reads = 0, release = () => {};
  await page.route("**/api/collection?*", async route => {
    reads++;
    if (reads > 1) await new Promise<void>(resolve => { release = resolve; });
    return route.fulfill({ json: { items: [{ id: 1, provider: "club", title: "Cached game", cycle: null, cover: null, status: null, favorite, wishlist: 0, rating: null, review: null }], next: null, counts: { all: 1, favorite } } });
  });
  await page.route("**/api/games/1/preferences", route => { favorite = 0; return route.fulfill({ json: { favorite: 0, wishlist: 0 } }); });
  await page.goto("/#/perfil/navigation-a/acervo");
  const card = page.locator(".collection-game:visible");
  await expect(card).toContainText("Cached game");
  const unrelated = calls.filter(call => call.includes("/api/game-lists") || call.includes("/api/members") || call.includes("/api/polls/monthly")).length;
  await card.getByRole("button", { name: "Favoritar jogo", exact: true }).click();
  await expect.poll(() => reads).toBe(2);
  await expect(card).toBeVisible();
  await expect(card.getByRole("button", { name: "Favoritar jogo", exact: true })).toHaveAttribute("aria-pressed", "false");
  expect(calls.filter(call => call.includes("/api/game-lists") || call.includes("/api/members") || call.includes("/api/polls/monthly")).length).toBe(unrelated);
  release();
});

test("cache: 404 de perfil remove a entidade e revisita não ressuscita o snapshot", async ({ page }) => {
  await fixture(page);
  let reads = 0;
  await page.route("**/api/members/navigation-a", route => { reads++; return route.fulfill({ status: 404, json: { error: "Profile removed" } }); });
  await page.goto("/#/perfil/navigation-a");
  await expect(profile(page).locator(".credential-progress")).toBeVisible();
  await go(page, "/"); await expect(page.locator("article.post:visible").first()).toBeVisible();
  await page.evaluate(() => { const now = Date.now.bind(Date); Date.now = () => now() + 301000; });
  await go(page, "/perfil/navigation-a");
  await expect(page.getByText("Profile removed", { exact: true })).toBeVisible();
  await expect(profile(page).locator(".profile-credential")).toHaveCount(0);
  await go(page, "/"); await expect(page.locator("article.post:visible").first()).toBeVisible();
  await go(page, "/perfil/navigation-a");
  await expect(profile(page).locator(".profile-credential")).toHaveCount(0);
  expect(reads).toBe(1);
});

test("cache: curtida, salvo e comentário refletem no feed; exclusão limpa telas retidas e IndexedDB", async ({ page }) => {
  await fixture(page);
  await page.goto("/");
  const post = page.locator("#post-1:visible");
  await expect(post).toBeVisible();
  await post.getByRole("button", { name: /Curtidas/ }).click();
  await expect(post.getByRole("button", { name: "1 Curtidas" })).toHaveAttribute("aria-pressed", "true");
  await go(page, "/perfil/navigation-a");
  await page.locator(".profile-post-tile:visible").first().click();
  const modal = page.getByRole("dialog");
  await expect(modal.getByRole("button", { name: "1 Curtidas" })).toHaveAttribute("aria-pressed", "true");
  await modal.getByRole("button", { name: "Salvar publicação", exact: true }).click();
  await expect(modal.getByRole("button", { name: "Remover dos salvos", exact: true })).toBeVisible();
  await modal.getByRole("button", { name: "0 Comentários", exact: true }).click();
  await modal.getByLabel("Seu comentário", { exact: true }).fill("Local cache comment");
  await modal.getByRole("button", { name: "Comentar", exact: true }).click();
  await expect(modal.getByRole("button", { name: "1 Comentários", exact: true })).toBeVisible();
  await modal.getByRole("button", { name: "Fechar comentários", exact: true }).last().click();
  await modal.getByRole("button", { name: "Fechar", exact: true }).click();
  await go(page, "/");
  await expect(post.getByRole("button", { name: "1 Comentários", exact: true })).toBeVisible();
  await expect(post.getByRole("button", { name: "Remover dos salvos", exact: true })).toBeVisible();
  await post.getByLabel("Ações da publicação", { exact: true }).click();
  await post.getByRole("button", { name: "Excluir publicação", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir publicação", exact: true }).click();
  await expect(post).toHaveCount(0);
  await go(page, "/perfil/navigation-a");
  await expect(page.locator(".profile-post-tile:visible")).toHaveCount(15);
  await expect.poll(() => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open("clube-feed-v1", 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const rows = await new Promise<any[]>((resolve, reject) => { const r = db.transaction("views").objectStore("views").getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    db.close(); return rows.some(row => row.member === "navigation-a" && row.items.some((post: any) => post.id === 1));
  })).toBe(false);
});

test("cache: IndexedDB travado não bloqueia a rede; limite de vistas usa recência e limpa expirados", async ({ page }) => {
  await fixture(page);
  await page.goto("/");
  await expect(page.locator("article.post:visible").first()).toBeVisible();
  await page.waitForTimeout(250);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open("clube-feed-v1", 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("views", "readwrite"), store = tx.objectStore("views"); store.clear();
      for (let i = 0; i < 8; i++) { const filter = i === 0 ? "author=zzz-old" : "author=recent-" + i; store.put({ key: "navigation-a\u0000" + filter, member: "navigation-a", filter, items: [], next: null, revision: 1, updated: Date.now(), accessed: i === 0 ? 1 : Date.now()+i }); }
      store.put({ key: "navigation-a\u0000expired", member: "navigation-a", filter: "expired", items: [], next: null, revision: 1, updated: Date.now()-8*86400000, accessed: 0 });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    }); db.close();
  });
  await go(page, "/perfil/other-a");
  await expect(page.getByRole("heading", { name: "other-a", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open("clube-feed-v1", 1); r.onsuccess = () => resolve(r.result); });
    const rows = await new Promise<any[]>(resolve => { const r = db.transaction("views").objectStore("views").getAll(); r.onsuccess = () => resolve(r.result); });
    db.close(); return rows.some(row => row.filter === "author=zzz-old" || row.filter === "expired");
  })).toBe(false);
  await page.context().newPage().then(async other => {
    await fixture(other);
    await other.addInitScript(() => { const open = indexedDB.open.bind(indexedDB); indexedDB.open = ((name: string, version?: number) => name === "clube-feed-v1" ? {} : open(name, version)) as typeof indexedDB.open; });
    await other.goto("/"); await expect(other.locator("article.post:visible").first()).toBeVisible(); await other.close();
  });
});
