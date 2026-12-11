import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

test.use({ serviceWorkers: "block" });

const game = {
  id: 123,
  title: "Aventura do Clube",
  year: 1991,
  platforms: ["Mega Drive", "Master System"],
  platformIds: [29, 64],
  genres: ["Plataforma"],
  cover: "/fixtures/video-cover.svg",
  artworks: ["/fixtures/video-art.svg"],
  screenshots: ["/fixtures/video-shot.svg"],
  video: { id: "AAAAAAAAAAA", kind: "trailer" },
};

async function fixture(page: Page, { error, playing = true, brokenPoster = false, brokenCover = false }: { error?: number; playing?: boolean; brokenPoster?: boolean; brokenCover?: boolean } = {}) {
  const requests: string[] = [];
  const metadata: { detail: Record<string, unknown> } = { detail: game };
  page.on("request", request => requests.push(request.url()));
  await page.route("**/fixtures/video-*.svg", route => {
    if (brokenPoster && route.request().url().endsWith("video-shot.svg")) return route.fulfill({ status: 404 });
    if (brokenCover && route.request().url().endsWith("video-cover.svg")) return route.fulfill({ status: 404 });
    return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#357586"/><circle cx="480" cy="98" r="68" fill="#ffd279"/><path d="M0 340 170 90 270 225 390 116 640 330v30H0" fill="#23483b"/><path d="M0 325L125 280 232 310 385 240l255 61v59H0" fill="#14312d"/><path d="m330 265 28-65 40 65z" fill="#ffac76"/></svg>' });
  });
  await page.route("https://i.ytimg.com/**", route => brokenPoster ? route.fulfill({ status: 404 }) : route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#357586"/></svg>' }));
  await page.route("https://www.youtube-nocookie.com/**", route => route.fulfill({
    contentType: "text/html",
    body: '<main>Player simulado</main>' + (error && !route.request().url().includes("BBBBBBBBBBB") ? '<script>addEventListener("message",e=>{if(JSON.parse(e.data).func==="addEventListener") parent.postMessage(JSON.stringify({event:"onError",info:' + error + '}),e.origin)})</script>' : playing ? '<script>addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.func==="addEventListener"&&m.args[0]==="onStateChange")parent.postMessage(JSON.stringify({event:"onStateChange",info:1}),e.origin)})</script>' : ""),
  }));
  await page.route("**/api/**", route => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname === "/api/me") return route.fulfill({ json: { id: "player-test", name: "Integrante", role: "member", status: "active", onboardingStep: 10, profile: "{}" } });
    if (pathname === "/api/catalog") return route.fulfill({ json: { enabled: true, maxYear: 2006 } });
    if (pathname === "/api/catalog/filters") return route.fulfill({ json: { platforms: [], genres: [], themes: [] } });
    if (pathname === "/api/catalog/explore") return route.fulfill({ json: { items: [{ ...game, video: undefined, platformIds: [] }], next: null } });
    if (pathname === "/api/catalog/personal") return route.fulfill({ json: {} });
    if (pathname === "/api/catalog/games/123/nomination") return route.fulfill({ json: { eligible: true, available: true, reason: null, entry: null } });
    if (pathname === "/api/polls/monthly") return route.fulfill({ json: { id: 1, status: "open", month: "2099-01", closes: 4102444800, options: [] } });
    if (pathname === "/api/catalog/games/123" || pathname === "/api/catalog/games/124") {
      return route.fulfill({ json: searchParams.has("personal")
        ? { personal: { status: null, favorite: true, wishlist: false, rating: null } }
        : pathname.endsWith("/123") ? metadata.detail : { id: 124, title: "Ficha sem vídeo", video: null } });
    }
    if (pathname === "/api/posts") return route.fulfill({ json: { items: [], next: null, revision: 0 } });
    return route.fulfill({ json: null });
  });
  return { requests, metadata };
}

test("só carrega o player após interação e desmonta ao perder conexão ou trocar de jogo", async ({ page, context }) => {
  const { requests } = await fixture(page);
  await page.goto("/#/jogos");
  await expect(page.locator(".catalog-game")).toHaveCount(1);
  expect(requests.some(url => /external-game-|youtube|\/api\/catalog\/games\//.test(url))).toBe(false);
  await page.getByRole("link", { name: game.title, exact: true }).click();
  const trailer = page.getByRole("region", { name: "Trailer" });
  const play = trailer.getByRole("button", { name: "Reproduzir Trailer" });
  const frame = trailer.locator("iframe");
  await expect(trailer.locator("img")).toHaveAttribute("loading", "lazy");
  await expect(frame).toHaveCount(0);
  expect(requests.some(url => /youtube-nocookie/.test(url))).toBe(false);
  await play.click();
  await expect(frame).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\/AAAAAAAAAAA\?/);
  await expect(frame).toHaveAttribute("referrerpolicy", "strict-origin-when-cross-origin");
  await expect(trailer.frameLocator("iframe").getByText("Player simulado")).toBeVisible();
  await expect(page).toHaveURL(/#\/jogo\/igdb-123$/);
  await context.setOffline(true);
  await expect(frame).toHaveCount(0);
  await expect(play).toBeDisabled();
  await expect(trailer.getByText("Sem conexão para reproduzir o vídeo.")).toBeVisible();
  await context.setOffline(false);
  await expect(play).toBeEnabled();
  await expect(frame).toHaveCount(0);
  await play.click();
  await expect(frame).toHaveCount(1);
  await page.evaluate(() => { location.hash = "#/jogo/igdb-124"; });
  await expect(page.getByRole("heading", { name: "Ficha sem vídeo" })).toBeVisible();
  await expect(trailer).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Buscar vídeo no YouTube" })).toHaveAttribute("href", /youtube\.com\/results\?search_query=Ficha\+sem\+v%C3%ADdeo/);
  await page.evaluate(() => { location.hash = "#/jogo/igdb-123"; });
  await expect(play).toBeEnabled();
  await expect(frame).toHaveCount(0);
  expect(requests.filter(url => url.includes("/api/catalog/games/123?metadata=1"))).toHaveLength(1);
});

test("iframe carregado sem reprodução mantém timeout e oferece recuperação", async ({ page }) => {
  await fixture(page, { playing: false });
  await page.goto("/#/jogo/igdb-123");
  await page.clock.install();
  await page.getByRole("button", { name: "Reproduzir Trailer" }).click();
  await expect(page.frameLocator("iframe").getByText("Player simulado")).toBeVisible();
  await expect(page.locator(".game-video-frame")).toHaveAttribute("aria-busy", "true");
  await page.clock.fastForward(13000);
  await expect(page.locator(".game-video").getByRole("alert")).toContainText("Não foi possível carregar");
  await expect(page.locator(".game-video iframe")).toHaveCount(0);
});

test("evento PLAYING confirma reprodução e cancela o timeout", async ({ page }) => {
  await fixture(page);
  await page.goto("/#/jogo/igdb-123");
  await page.clock.install();
  await page.getByRole("button", { name: "Reproduzir Trailer" }).click();
  await expect(page.locator(".game-video-frame")).toHaveAttribute("aria-busy", "false");
  await page.clock.fastForward(13000);
  await expect(page.locator(".game-video iframe")).toHaveCount(1);
  await expect(page.locator(".game-video").getByRole("alert")).toHaveCount(0);
});

test("ativação invalida ficha negativa da revisão anterior sem ação manual", async ({ page }) => {
  const { requests } = await fixture(page);
  await page.goto("/offline");
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("clube-igdb-public", 3);
      req.onupgradeneeded = () => req.result.createObjectStore("entries", { keyPath: "key" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>(resolve => {
      const tx = db.transaction("entries", "readwrite");
      tx.objectStore("entries").put({ key: "detail:123", value: { id: 123, title: "Cache negativo antigo", video: null }, until: Date.now() + 86400000, accessed: Date.now(), bytes: 200 });
      tx.oncomplete = () => { db.close(); resolve(); };
    });
  });
  await page.goto("/#/jogo/igdb-123");
  await expect(page.getByRole("button", { name: "Reproduzir Trailer" })).toBeVisible();
  expect(requests.filter(url => url.includes("/api/catalog/games/123?metadata=1"))).toHaveLength(1);
});

test("verificação expirada informa a suspensão da busca automática", async ({ page }) => {
  const { metadata } = await fixture(page);
  metadata.detail = { ...game, media: { schema: 5, status: "retry", diagnostic: "youtube_free_quota_unverified", updated: Date.now(), expires: Date.now() + 86400000 } };
  await page.goto("/#/jogo/igdb-123");
  await expect(page.getByText("A busca automática de vídeos aguarda verificação da configuração pelo administrador.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reproduzir Trailer" })).toBeVisible();
});

for (const error of [100, 150]) test(`mostra a falha ${error} do embed com miniatura indisponível`, async ({ page }) => {
  await fixture(page, { error, brokenPoster: true });
  await page.goto("/#/jogo/igdb-123");
  const trailer = page.getByRole("region", { name: "Trailer" });
  const play = trailer.getByRole("button", { name: "Reproduzir Trailer" });
  await play.scrollIntoViewIfNeeded();
  await expect(trailer.locator("img")).toHaveCount(0);
  await play.click();
  await expect(trailer.getByRole("alert")).toContainText(error === 100 ? "indisponível" : "restringiu a reprodução");
  await expect(trailer.locator("iframe")).toHaveCount(0);
  await expect(trailer.getByRole("link", { name: "Abrir no YouTube" })).toHaveAttribute("href", "https://www.youtube.com/watch?v=AAAAAAAAAAA");
  await expect(play).toBeDisabled();
  await expect(page).toHaveURL(/#\/jogo\/igdb-123$/);
});

test("sem mídia autêntica usa fundo neutro e não inventa vídeo por título", async ({ page }) => {
  const { requests, metadata } = await fixture(page);
  metadata.detail = { id: 123, title: "Battletoads", year: 1993, platforms: ["Sega Mega Drive/Genesis"], cover: game.cover, video: null };
  await page.goto("/#/jogo/igdb-123");
  await expect(page.getByRole("heading", { name: "Battletoads", exact: true })).toBeVisible();
  await expect(page.locator(".external-game-hero .game-landscape")).toHaveCount(0);
  await expect(page.locator(".game-video")).toHaveCount(0);
  expect(requests.some(url => /youtube-nocookie|ytimg/.test(url))).toBe(false);
});

test("erro de reprodução avança para outro candidato validado após clique", async ({ page }) => {
  const { metadata } = await fixture(page, { error: 100 });
  metadata.detail = { ...game, videos: [game.video, { id: "BBBBBBBBBBB", kind: "gameplay", validated: true }] };
  await page.goto("/#/jogo/igdb-123");
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Reproduzir Trailer" }).click();
  await expect.poll(() => page.locator("iframe").getAttribute("src")).toContain("BBBBBBBBBBB");
});

test("ficha antiga atualiza somente a mídia solicitada pelo integrante", async ({ page }) => {
  const { requests, metadata } = await fixture(page);
  metadata.detail = { ...game, video: undefined };
  await page.goto("/#/jogo/igdb-123");
  const refresh = page.getByRole("button", { name: "Atualizar mídia" });
  await expect(refresh).toBeEnabled();
  await expect.poll(() => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("clube-igdb-public", 5);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return new Promise<boolean>(resolve => {
      const req = db.transaction("entries").objectStore("entries").get("detail:123");
      req.onsuccess = () => { db.close(); resolve(!!req.result); };
    });
  })).toBe(true);
  metadata.detail = game;
  await page.reload();
  await expect(refresh).toBeEnabled();
  const detailReads = () => requests.filter(url => url.includes("/api/catalog/games/123?metadata=1")).length;
  expect(detailReads()).toBe(1);
  await refresh.click();
  await expect(page.getByRole("button", { name: "Reproduzir Trailer" })).toBeVisible();
  await expect(refresh).toHaveCount(0);
  expect(detailReads()).toBe(2);
});

test("arte da ficha substitui uma capa que falhou", async ({ page }) => {
  await fixture(page, { brokenCover: true });
  await page.goto("/#/jogo/igdb-123");
  const cover = page.locator(".external-cover").getByRole("img", { name: "Capa de Aventura do Clube" });
  await expect(cover).toHaveAttribute("src", "/fixtures/video-art.svg");
  await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test("erro de metadados não vira ficha vazia quando os registros pessoais chegam primeiro", async ({ page }) => {
  await fixture(page);
  await page.route("**/api/catalog/games/123?metadata=1", route => route.fulfill({ status: 503, json: { error: "IGDB indisponível" } }));
  await page.goto("/#/jogo/igdb-123");
  await expect(page.getByText("IGDB indisponível", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Jogo IGDB #123" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Buscar vídeo no YouTube" })).toHaveCount(0);
});

test("resolução automática enriquece a ficha e L1 conserva o resultado completo", async ({ page }) => {
  const { metadata, requests } = await fixture(page);
  metadata.detail = { ...game, video: null, media: { schema: 5, status: "pending", updated: Date.now(), expires: Date.now() + 2000 } };
  await page.goto("/#/jogo/igdb-123");
  await expect(page.getByRole("heading", { name: game.title, exact: true })).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  metadata.detail = { ...game, media: { schema: 5, status: "resolved", updated: Date.now(), expires: Date.now() + 604800000 } };
  await expect(page.getByRole("button", { name: "Reproduzir Trailer" })).toBeVisible();
  const reads = () => requests.filter(url => url.includes("/api/catalog/games/123?metadata=1")).length;
  expect(reads()).toBe(2);
  await page.reload();
  await expect(page.getByRole("button", { name: "Reproduzir Trailer" })).toBeVisible();
  expect(reads()).toBe(2);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const req = indexedDB.open("clube-igdb-public", 5); req.onsuccess = () => resolve(req.result); });
    await new Promise<void>(resolve => {
      const tx = db.transaction("entries", "readwrite"), store = tx.objectStore("entries");
      const req = store.get("detail:123");
      req.onsuccess = () => store.put({ ...req.result, until: 0 });
      tx.oncomplete = () => { db.close(); resolve(); };
    });
  });
  metadata.detail = { id: 123, title: "Resposta parcial", limited: true };
  await page.reload();
  await expect.poll(reads).toBe(3);
  await expect(page.getByRole("heading", { name: game.title, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reproduzir Trailer" })).toBeVisible();
  expect(requests.filter(url => url.includes("youtube-nocookie"))).toHaveLength(0);
});

test("mantém proporção, ordem e largura da ficha nos dez modos de tema", async ({ page }, testInfo) => {
  await fixture(page);
  const response = await page.goto("/#/jogo/igdb-123");
  expect(response?.headers()["content-security-policy"]).toContain("frame-src 'self' https://www.youtube-nocookie.com");
  const preview = page.getByRole("button", { name: "Reproduzir Trailer" });
  await expect(preview).toBeVisible();
  const dir = `.local/screenshots/${testInfo.project.name || "chromium"}/game-detail`;
  mkdirSync(dir, { recursive: true });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 990 });
    for (const theme of ["snes", "playstation", "gameboy", "gameboy-color", "megadrive"]) {
      for (const mode of ["light", "dark"]) {
        await page.evaluate(({ theme, mode }) => {
          document.documentElement.dataset.consoleTheme = theme;
          document.documentElement.dataset.appearanceMode = mode;
        }, { theme, mode });
        const layout = await preview.evaluate(el => {
          const rect = el.getBoundingClientRect();
          const detail = el.closest("article")!.getBoundingClientRect();
          const actions = document.querySelector(".personal-game-card")!.getBoundingClientRect();
          const nomination = document.querySelector(".game-nomination")!.getBoundingClientRect();
          return { width: rect.width, height: rect.height, detailWidth: detail.width,
            overflow: document.documentElement.scrollWidth - innerWidth, inOrder: nomination.bottom <= rect.top && rect.bottom <= actions.top };
        });
        expect(layout.overflow).toBeLessThanOrEqual(0);
        expect(layout.width).toBeCloseTo(layout.detailWidth, 0);
        expect(layout.width / layout.height).toBeCloseTo(16 / 9, 2);
        expect(layout.inOrder).toBe(true);
      }
    }
    await page.evaluate(() => { document.documentElement.dataset.consoleTheme = "snes"; document.documentElement.dataset.appearanceMode = "dark"; });
    await preview.scrollIntoViewIfNeeded();
    await expect.poll(() => preview.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await page.locator(".game-detail-layout").screenshot({ path: `${dir}/${width}.png`, animations: "disabled" });
  }
});
