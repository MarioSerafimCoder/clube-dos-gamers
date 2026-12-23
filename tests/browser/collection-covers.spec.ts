import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

test.use({ serviceWorkers: "block" });

test("Tobal 2 exibe a capa IGDB recuperada para o acervo", async ({ page }) => {
  const member = { id: "cover-member", name: "Jogadora", role: "member", status: "active", onboardingStep: 10, profile: "{}" };
  await page.route("https://images.igdb.com/igdb/image/upload/t_cover_big/co2u6p.jpg", route => route.fulfill({
    contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#284c45"/></svg>',
  }));
  await page.route("**/api/**", route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/me" || pathname === "/api/members/cover-member") return route.fulfill({ json: member });
    if (pathname === "/api/members/cover-member/achievements" || pathname === "/api/members/cover-member/progress-summary") return route.fulfill({ json: [] });
    if (pathname === "/api/game-lists") return route.fulfill({ json: { items: [] } });
    if (pathname === "/api/collection") return route.fulfill({ json: { items: [{ id: 1662, provider: "igdb", cycle: null,
      title: "Tobal 2", cover: "https://images.igdb.com/igdb/image/upload/t_cover_big/co2u6p.jpg", status: "want", wishlist: 1, favorite: 0, rating: null, review: null }], next: null, counts: { all: 1, want: 1 } } });
    return route.fulfill({ json: null });
  });
  await page.goto("/#/perfil/cover-member");
  await page.getByRole("link", { name: "Acervo", exact: true }).click();
  const cover = page.getByRole("img", { name: "Capa de Tobal 2" });
  await expect(cover).toBeVisible();
  await expect(cover).toHaveAttribute("src", "https://images.igdb.com/igdb/image/upload/t_cover_big/co2u6p.jpg");
  await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

for (const width of [320, 390, 1280]) test(`capas e ações integradas no Clube e acervo em ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  const member = { id: "cover-member", name: "Jogadora", role: "member", status: "active", onboardingStep: 10, profile: "{}" };
  const titles = ["Chrono Trigger", "The Legend of Zelda: A Link to the Past"];
  const covers = ["/fixtures/chrono-cover.svg", "/fixtures/zelda-cover.svg"];
  let rating = 3, favorite = false, rejectRating = false, rejectFavorite = false;
  const catalogReads: string[] = [], errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    if (new URL(request.url()).pathname.startsWith("/api/catalog/")) catalogReads.push(request.url());
  });
  await page.route("**/fixtures/*-cover.svg", route => route.fulfill({ contentType: "image/svg+xml", body:
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#20483b"/><circle cx="150" cy="160" r="100" fill="#ad9555"/><path d="M0 300 150 100 300 300" fill="#15312d"/><path d="m150 170 40 100h-80z" fill="#ecd999"/></svg>' }));
  await page.route("**/api/**", route => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname === "/api/me") return route.fulfill({ json: member });
    if (pathname === "/api/members") return route.fulfill({ json: [] });
    if (pathname === "/api/members/" + member.id) return route.fulfill({ json: member });
    if (pathname === "/api/members/" + member.id + "/achievements") return route.fulfill({ json: [] });
    if (pathname === "/api/members/" + member.id + "/progress-summary") return route.fulfill({ json: { level: 1, title: "Iniciante", xp: 10, played: 0 } });
    if (pathname === "/api/posts") return route.fulfill({ json: { items: [], next: null, revision: 0 } });
    if (pathname === "/api/settings") return route.fulfill({ json: [] });
    if (pathname === "/api/game-lists") return route.fulfill({ json: { items: [], next: null } });
    if (pathname === "/api/polls/monthly") return route.fulfill({ json: { id: 1, status: "open", closes: 4102444800, options: [] } });
    if (pathname === "/api/club/month") return route.fulfill({ json: { poll: null, meeting: null, draw: null,
      cycle: { id: 7, title: titles[0], platform: "Super Nintendo", year: 1995, details: JSON.stringify({ cover: covers[0] }) } } });
    if (pathname === "/api/collection") return route.fulfill({ json: {
      items: titles.map((title, index) => ({ id: index + 1, provider: "igdb", cycle: null,
        title: index === 0 && searchParams.get("filter") === "all" ? title : "Jogo IGDB #" + (index + 1),
        cover: index === 0 && searchParams.get("filter") === "all" ? covers[0] : null,
        status: index === 0 ? "playing" : "want", wishlist: 1, favorite: index === 0 && favorite ? 1 : 0,
        rating: index === 0 ? rating : null, review: null })),
      next: null, ...(searchParams.get("counts") === "0" ? {} : { counts: { all: 2, want: 2 } }),
    } });
    if (pathname === "/api/catalog/games/1/rating") {
      if (rejectRating) return route.fulfill({ status: 503, json: { error: "Falha ao avaliar" } });
      rating = route.request().postDataJSON().score;
      return route.fulfill({ json: {} });
    }
    if (pathname === "/api/catalog/games/1/state") {
      if (rejectFavorite) return route.fulfill({ status: 503, json: { error: "Falha ao favoritar" } });
      favorite = route.request().postDataJSON().favorite;
      return route.fulfill({ json: {} });
    }
    return route.fulfill({ status: 404, json: { error: "Indisponível no teste" } });
  });
  await page.goto("/#/clube");
  const monthly = page.locator(".club-current-game");
  await expect(monthly).toHaveAttribute("href", "#/ciclo/7");
  await expect(monthly).toContainText("Chrono Trigger");
  await expect.poll(() => monthly.getByRole("img", { name: "Capa de Chrono Trigger" }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  mkdirSync(".local/screenshots", { recursive: true });
  await page.screenshot({ path: `.local/screenshots/club-cover-${width}.png`, fullPage: true });

  // Public metadata previously seen in the catalog, with no personal fields.
  await page.evaluate(async ({ title, cover }) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("clube-igdb-public");
      request.onupgradeneeded = () => request.result.createObjectStore("entries", { keyPath: "key" });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const tx = request.result.transaction("entries", "readwrite");
        tx.objectStore("entries").put({ key: "summary:2", value: { id: 2, title, cover }, until: Date.now() + 60000, accessed: Date.now(), bytes: 200 });
        tx.oncomplete = () => { request.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, { title: titles[1], cover: covers[1] });
  await page.goto("/#/perfil/" + member.id);
  await page.getByRole("link", { name: "Acervo", exact: true }).click();
  const filters = page.getByRole("group", { name: "Filtros do acervo" });
  await expect(filters.getByRole("button")).toHaveText([/^Todos/, /^Quero jogar/, /^Favoritos/]);
  expect(await filters.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(page.locator(".profile-section-tabs [aria-current]")).toHaveCount(1);
  const cards = page.locator(".collection-game");
  for (let index = 0; index < titles.length; index++) {
    await expect(cards.nth(index).getByRole("img", { name: "Capa de " + titles[index] })).toBeVisible();
  }
  await page.getByRole("button", { name: "Quero jogar 2", exact: true }).click();
  for (let index = 0; index < titles.length; index++) {
    const image = cards.nth(index).getByRole("img", { name: "Capa de " + titles[index] });
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  expect(catalogReads).toEqual([]);
  await expect(cards.getByRole("button", { name: "Adicionar a uma lista" })).toHaveCount(0);
  await expect(cards.getByRole("button", { name: /compartilhar/i })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Listas de jogos", exact: true })).toBeVisible();
  const card = cards.first();
  const favoriteButton = card.getByRole("button", { name: "Favoritar jogo" });
  await favoriteButton.click();
  await expect(favoriteButton).toHaveAttribute("aria-pressed", "true");
  await expect(favoriteButton).toBeEnabled();
  rejectFavorite = true;
  await favoriteButton.click();
  await expect(card.getByRole("alert")).toContainText("Falha ao favoritar");
  await expect(favoriteButton).toHaveAttribute("aria-pressed", "true");
  rejectFavorite = false;
  await favoriteButton.click();
  await expect(favoriteButton).toBeEnabled();
  await expect(favoriteButton).toHaveAttribute("aria-pressed", "false");
  await card.getByRole("button", { name: "Sua avaliação: 3 de 5. Alterar avaliação" }).click();
  const dialog = page.getByRole("dialog", { name: "Sua avaliação" });
  const stars = dialog.getByRole("button", { name: "Avaliar com 4 estrelas" });
  const starSize = await stars.boundingBox();
  expect(starSize!.width).toBeGreaterThanOrEqual(43.99);
  expect(starSize!.height).toBeGreaterThanOrEqual(43.99);
  await stars.click();
  await expect(dialog).toHaveCount(0);
  const rated = card.getByRole("button", { name: "Sua avaliação: 4 de 5. Alterar avaliação" });
  await expect(rated).toBeFocused();
  await rated.click();
  rejectRating = true;
  await dialog.getByRole("button", { name: "Avaliar com 2 estrelas" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Falha ao avaliar");
  await expect(dialog.getByRole("button", { name: "Avaliar com 4 estrelas" })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(rated).toBeFocused();
  rejectRating = false;
  await rated.click();
  await dialog.getByRole("button", { name: "Avaliar com 5 estrelas" }).click();
  await expect(dialog).toHaveCount(0);
  const geometry = await card.evaluate(element => {
    const artwork = element.querySelector(".collection-artwork")!.getBoundingClientRect();
    const caption = element.querySelector(".collection-caption")!.getBoundingClientRect();
    const actions = element.querySelector(".game-icon-actions")!.getBoundingClientRect();
    return { contained: actions.top >= artwork.top && actions.right <= artwork.right && caption.bottom <= artwork.bottom,
      separated: actions.bottom <= caption.top, overflow: document.documentElement.scrollWidth > window.innerWidth };
  });
  expect(geometry).toEqual({ contained: true, separated: true, overflow: false });
  if (width === 390) {
    const contrast = await card.evaluate(element => {
      const root = document.documentElement;
      const originalTheme = root.dataset.consoleTheme, originalMode = root.dataset.appearanceMode;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const context = canvas.getContext("2d")!;
      const sample = (color:string) => {
        context.clearRect(0,0,1,1);
        context.fillStyle = color;
        context.fillRect(0,0,1,1);
        return [...context.getImageData(0,0,1,1).data];
      };
      const luminance = (color: string) => {
        const rgb = sample(color).slice(0, 3).map(value => value / 255)
          .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
        return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
      };
      const backgroundColors = (node: Element): string[] => {
        for (let current: Element | null = node; current; current = current.parentElement) {
          const style = getComputedStyle(current);
          const stops = style.backgroundImage.match(/rgba?\([^)]*\)|color\(srgb[^)]*\)/g) ?? [];
          if (stops.length && stops.every(stop => sample(stop)[3] === 255)) return stops;
          if (sample(style.backgroundColor)[3] === 255) return [style.backgroundColor];
        }
        return ["rgb(255,255,255)"];
      };
      const measurements: number[] = [];
      for (const theme of ["snes", "playstation", "gameboy", "gameboy-color", "megadrive", "modern"]) for (const mode of ["light", "dark"]) {
        root.dataset.consoleTheme = theme; root.dataset.appearanceMode = mode;
        for (const selector of [".collection-rating strong", ".collection-rating > span > small", ".nominate-action button"]) {
          const node = element.querySelector(selector)!;
          const foreground = luminance(getComputedStyle(node).color);
          for (const color of backgroundColors(node)) {
            const background = luminance(color);
            measurements.push((Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05));
          }
        }
        for (const selector of [".collection-caption", ".collection-caption small", ".game-favorite-action"]) {
          if (getComputedStyle(element.querySelector(selector)!).color !== "rgb(255, 255, 255)") throw new Error("Cor da sobreposição divergente: " + selector);
        }
      }
      root.dataset.consoleTheme = originalTheme; root.dataset.appearanceMode = originalMode;
      return Math.min(...measurements);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
  }
  await page.mouse.move(0, 0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `.local/screenshots/collection-covers-${width}.png`, fullPage: true });
  expect(errors).toEqual([]);
});
