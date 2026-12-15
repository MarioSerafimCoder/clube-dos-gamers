import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test("IndexedDB travado não bloqueia metadados autenticados", async ({ page }) => {
  await page.addInitScript(() => { indexedDB.open = (() => ({})) as unknown as typeof indexedDB.open; });
  await page.route("**/api/**", route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/me") return route.fulfill({ json: { id: "cache-test", name: "Integrante", role: "member", status: "active" } });
    if (url.pathname === "/api/catalog/games/42" && url.searchParams.has("metadata")) return route.fulfill({ json: { id: 42, title: "Ficha sem bloqueio", platforms: [], screenshots: [], artworks: [] } });
    return route.fulfill({ json: null });
  });
  await page.goto("/#/jogo/igdb-42");
  await expect(page.getByRole("heading", { name: "Ficha sem bloqueio" })).toBeVisible();
});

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
    if (url.pathname === "/api/posts") return route.fulfill({ json: { items: [], next: null, revision: 0 } });
    if (url.searchParams.has("personal")) return route.fulfill({ json: { personal: { status: null, wishlist: false, favorite: false, rating: null } } });
    return route.fulfill({ json: [] });
  });
  const inspect = (operation: "expire" | "count") => page.evaluate(async (operation) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("clube-igdb-public");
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

test("clique no catálogo abre a ficha durante indisponibilidade da IGDB", async ({ page }) => {
  let status = 503;
  let detailRequests = 0;
  const summary = { id: 42, title: "Jogo do catálogo", year: 1998, platforms: ["PlayStation"], platformIds: [7] };
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/me") return route.fulfill({ json: { id: "catalog-test", name: "Integrante", role: "member", status: "active" } });
    if (url.pathname === "/api/catalog") return route.fulfill({ json: { enabled: true, maxYear: 2006 } });
    if (url.pathname === "/api/catalog/filters") return route.fulfill({ json: { platforms: [], genres: [], themes: [] } });
    if (url.pathname === "/api/catalog/personal") return route.fulfill({ json: {} });
    if (url.pathname === "/api/catalog/explore") return route.fulfill({ json: { items: [summary], next: null } });
    if (url.pathname === "/api/catalog/games/42" && url.searchParams.has("metadata")) {
      detailRequests++;
      return route.fulfill({ status, json: status === 200
        ? { ...summary, synopsis: "Sinopse carregada" }
        : { error: "IGDB temporariamente indisponível" } });
    }
    if (url.pathname === "/api/posts") return route.fulfill({ json: { items: [], next: null, revision: 0 } });
    if (url.searchParams.has("personal")) return route.fulfill({ json: { personal: { status: null, wishlist: false, favorite: false, rating: null } } });
    return route.fulfill({ json: [] });
  });
  await page.goto("/#/jogos");
  await page.getByRole("link", { name: "Jogo do catálogo", exact: true }).click();
  await expect.poll(() => detailRequests).toBe(1);
  await expect(page.getByRole("heading", { name: summary.title })).toBeVisible();
  await expect(page.getByRole("button", { name: "Salvar em Quero jogar" })).toBeEnabled();

  await page.reload();
  await expect.poll(() => detailRequests).toBe(2);
  await expect(page.getByRole("heading", { name: summary.title })).toBeVisible();
  status = 200;
  await page.getByRole("button", { name: "Atualizar detalhes" }).click();
  await expect(page.getByRole("heading", { name: "Sobre o jogo" })).toBeVisible();
  await expect(page.getByText("Sinopse carregada")).toBeVisible();
  await expect(page.getByRole("button", { name: "Atualizar detalhes" })).toHaveCount(0);
});

test("capas IGDB recuperam falha CORS e variante pequena indisponível", async ({ page }) => {
  const cdn = "https://images.igdb.com/igdb/image/upload/";
  const cover = (id: string) => cdn + "t_cover_big/" + id + ".jpg";
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/me") return route.fulfill({ json: { id: "cover-test", name: "Integrante", role: "member", status: "active" } });
    if (path === "/api/catalog") return route.fulfill({ json: { enabled: true, maxYear: 2006 } });
    if (path === "/api/catalog/filters") return route.fulfill({ json: { platforms: [], genres: [], themes: [] } });
    if (path === "/api/catalog/explore") return route.fulfill({ json: {
      items: [
        { id: 1, title: "Capa sem CORS", year: 2004, platforms: ["PC"], cover: cover("cocors") },
        { id: 2, title: "Capa grande", year: 2002, platforms: ["PC"], cover: cover("cobig") },
        { id: 3, title: "Sem capa", year: 2001, platforms: ["PC"] },
      ], next: null,
    } });
    if (path === "/api/catalog/personal") return route.fulfill({ json: {} });
    return route.fulfill({ json: [] });
  });
  await page.route("https://images.igdb.com/**", async (route) => {
    const url = route.request().url();
    const headers = await route.request().allHeaders();
    if (url.includes("cocors") && (headers.origin || headers["sec-fetch-mode"] === "cors")) return route.abort();
    if (url.includes("cobig") && url.includes("t_cover_small")) return route.fulfill({ status: 404 });
    return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="120"><rect width="90" height="120" fill="red"/></svg>' });
  });
  await page.goto("/#/jogos");
  const first = page.getByRole("img", { name: "Capa de Capa sem CORS" });
  const second = page.getByRole("img", { name: "Capa de Capa grande" });
  await expect.poll(() => first.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(first).not.toHaveAttribute("crossorigin", "anonymous");
  await expect.poll(() => second.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(second).toHaveAttribute("src", cover("cobig"));
  await expect(page.locator(".game-cover").filter({ hasText: "Sem capa" })).toBeVisible();
});

test("capa usa a rota protegida quando a CDN falha no navegador", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/me") return route.fulfill({ json: { id: "cover-test", name: "Integrante", role: "member", status: "active" } });
    if (path === "/api/catalog") return route.fulfill({ json: { enabled: true, maxYear: 2006 } });
    if (path === "/api/catalog/filters") return route.fulfill({ json: { platforms: [], genres: [], themes: [] } });
    if (path === "/api/catalog/explore") return route.fulfill({ json: { items: [{ id: 1, title: "Capa recuperada", year: 1998, platforms: ["PC"], cover: "https://images.igdb.com/igdb/image/upload/t_cover_big/co123.jpg" }], next: null } });
    if (path === "/api/catalog/cover/cover_big/co123") return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="120"/>' });
    if (path === "/api/catalog/personal") return route.fulfill({ json: {} });
    return route.fulfill({ json: [] });
  });
  await page.route("https://images.igdb.com/**", (route) => route.abort());
  await page.goto("/#/jogos");
  const cover = page.getByRole("img", { name: "Capa de Capa recuperada" });
  await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(cover).toHaveAttribute("src", "/api/catalog/cover/cover_big/co123");
});

for (const status of [403, 404, 429, 500]) test(`capa recupera erro HTTP ${status} da CDN`, async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/me") return route.fulfill({ json: { id: "cover-test", name: "Integrante", role: "member", status: "active" } });
    if (path === "/api/catalog") return route.fulfill({ json: { enabled: true, maxYear: 2006 } });
    if (path === "/api/catalog/filters") return route.fulfill({ json: { platforms: [], genres: [], themes: [] } });
    if (path === "/api/catalog/explore") return route.fulfill({ json: { items: [{ id: 1, title: "Capa HTTP", year: 1998, platforms: ["PC"], cover: "https://images.igdb.com/igdb/image/upload/t_cover_big/co123.jpg" }], next: null } });
    if (path === "/api/catalog/cover/cover_big/co123") return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="120"/>' });
    if (path === "/api/catalog/personal") return route.fulfill({ json: {} });
    return route.fulfill({ json: [] });
  });
  await page.route("https://images.igdb.com/**", (route) => route.fulfill({ status }));
  await page.goto("/#/jogos");
  const cover = page.getByRole("img", { name: "Capa de Capa HTTP" });
  await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(cover).toHaveAttribute("src", "/api/catalog/cover/cover_big/co123");
});
