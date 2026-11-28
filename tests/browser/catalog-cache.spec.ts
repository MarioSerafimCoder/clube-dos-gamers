import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test("limita o IndexedDB e exibe a ficha vencida durante falha e recuperação", async ({ page }) => {
  let status = 200;
  let calls = 0;
  let title = "Ficha em cache";
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/me") return route.fulfill({ json: { id: "cache-test", name: "Integrante", role: "member", status: "active" } });
    if (url.pathname === "/api/catalog/games/42" && url.searchParams.has("metadata")) {
      calls++;
      return route.fulfill({ status, json: status === 200
        ? { id: 42, title, platforms: [], artworks: [], screenshots: [], alternatives: [], similar: [], genres: [], themes: [], publishers: [], developers: [], franchises: [], modes: [] }
        : { error: "IGDB indisponível" } });
    }
    if (url.searchParams.has("personal")) return route.fulfill({ json: { personal: { status: null, wishlist: false, favorite: false, rating: null } } });
    return route.fulfill({ json: [] });
  });
  const inspect = (operation: "expire" | "count") => page.evaluate(async (operation) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("clube-igdb-public", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = database.transaction("entries", operation === "count" ? "readonly" : "readwrite");
    const complete = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    const store = tx.objectStore("entries");
    const amount = await new Promise<number>((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => {
        if (operation === "expire") {
          const detail = request.result.find((row) => row.key === "detail:42");
          if (detail) store.put({ ...detail, until: 0 });
          for (let n = 0; n < 455; n++) store.put({ key: "dummy:" + n, value: {}, bytes: 2, accessed: 0, until: 0 });
        }
        resolve(request.result.length);
      };
      request.onerror = () => reject(request.error);
    });
    await complete;
    database.close();
    return amount;
  }, operation);
  await page.goto("/#/jogo/igdb-42");
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect.poll(() => inspect("count")).toBe(1);
  await page.reload();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  expect(calls).toBe(1);
  await inspect("expire");
  status = 503;
  await page.reload();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect.poll(() => calls).toBe(2);
  status = 200;
  title = "Ficha atualizada";
  await page.reload();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect.poll(() => inspect("count")).toBe(450);
});
