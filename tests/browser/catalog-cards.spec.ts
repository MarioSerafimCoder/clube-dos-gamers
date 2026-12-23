import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

test.use({ serviceWorkers: "block" });

const member = { id: "catalog-cards", name: "Integrante", role: "member", status: "active", onboardingStep: 10, profile: "{}" };
const emptyState = { status: null as string | null, favorite: false, wishlist: false, rating: null };
const games = [
  { id: 1, title: "Chrono Trigger", year: 1995, externalRating: 91, genres: ["RPG"], genreOptions: [{ id: 12, name: "RPG" }] },
  { id: 2, title: "The Legend of Zelda: A Link to the Past", year: 1991, externalRating: 89, genres: ["Aventura"], genreOptions: [{ id: 31, name: "Aventura" }] },
  { id: 3, title: "Um título muito longo para verificar o limite de duas linhas no catálogo", year: 1996, externalRating: 0, genres: ["Plataforma"] },
  { id: 4, title: "Jogo sem metadados" },
  { id: 5, title: "Capa indisponível", year: 1994, genres: ["Corrida"] },
  { id: 6, title: "Outra aventura", year: 1998, externalRating: 100, genres: ["Aventura"] },
].map((game) => ({ platforms: ["Super Nintendo"], platformIds: [19], genres: [], ...game,
  cover: game.id === 4 ? undefined : `/fixtures/catalog-cover-${game.id}.svg`,
  ...(game.id === 4 ? { platforms: [], platformIds: [] } : {}),
}));

async function fixture(page: Page) {
  type Nomination = { id: number; game: number; externalId: number; title: string; member: string; memberName: string };
  const state = { poll: { id: 7, month: "2099-01", status: "open", closes: 4102444800, options: [] as Nomination[] },
    personal: Object.fromEntries(games.map(game => [game.id, { ...emptyState, ...(game.id === 1 ? { status: "playing", clubCycle: 2 } : {}) }])),
    rejectAction: false, rejectNomination: false, delay: 0, loading: false, pagination: false, requests: [] as string[] };
  await page.route("**/fixtures/catalog-cover-*.svg", route => {
    if (route.request().url().includes("-5.svg")) return route.fulfill({ status: 404 });
    // Local illustrative covers, never images or data from club members.
    const zelda = route.request().url().includes("-2.svg");
    return route.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="${zelda ? "#334b3f" : "#20364c"}"/><circle cx="210" cy="110" r="65" fill="${zelda ? "#c7a365" : "#be9260"}"/><path d="M0 300 110 125 240 320 300 190v210H0" fill="#132b30"/><path d="m150 160 50 140h-100z" fill="#dbca91"/><path d="M0 345q150-80 300 0v55H0" fill="#10242c"/></svg>` });
  });
  await page.route("**/api/**", async route => {
    const { pathname, searchParams } = new URL(route.request().url());
    state.requests.push(route.request().method() + " " + pathname + "?" + searchParams);
    if (pathname === "/api/me") return route.fulfill({ json: member });
    if (pathname === "/api/catalog") return route.fulfill({ json: { enabled: true, maxYear: 2006 } });
    if (pathname === "/api/catalog/filters") return route.fulfill({ json: { platforms: [{ id: 19, name: "Super Nintendo" }], genres: [{ id: 12, name: "RPG" }], themes: [] } });
    if (pathname === "/api/catalog/explore") {
      while (state.loading) await new Promise(resolve => setTimeout(resolve, 25));
      const more = searchParams.get("offset") === "24";
      return route.fulfill({ json: { items: more ? games.map(game => ({ ...game, id: game.id + 100, title: "Página 2 · " + game.title })) : games,
        next: state.pagination && !more ? "24" : null, metric: "rated" } });
    }
    if (pathname === "/api/catalog/personal") return route.fulfill({ json: state.personal });
    if (pathname === "/api/polls/monthly") return route.fulfill({ json: state.poll });
    if (/\/catalog\/games\/\d+\/state$/.test(pathname)) {
      if (state.delay) await new Promise(resolve => setTimeout(resolve, state.delay));
      if (state.rejectAction) return route.fulfill({ status: 503, json: { error: "Não foi possível salvar. Tente novamente." } });
      Object.assign(state.personal[Number(pathname.split("/")[4])], route.request().postDataJSON());
      return route.fulfill({ json: {} });
    }
    if (pathname === "/api/catalog/import") return route.fulfill({ json: { id: route.request().postDataJSON().externalId } });
    if (pathname.startsWith("/api/polls/7/nominations")) {
      if (state.rejectNomination) return route.fulfill({ status: 503, json: { error: "Falha ao indicar. Tente novamente." } });
      const id = Number(pathname.split("/")[5]);
      if (route.request().method() === "DELETE") state.poll.options = state.poll.options.filter(item => item.id !== id);
      else {
        const game = games.find(game => game.id === route.request().postDataJSON().game)!;
        state.poll.options = state.poll.options.filter(item => item.id !== id);
        state.poll.options.push({ id: game.id + 10, game: game.id, externalId: game.id, title: game.title, member: member.id, memberName: member.name });
      }
      return route.fulfill({ json: {} });
    }
    if (/\/catalog\/games\/\d+$/.test(pathname)) return route.fulfill({ json: { ...(games.find(game => game.id === Number(pathname.split("/")[4])) ?? games[0]), alternatives: [], similar: [{ id: 2, title: games[1].title, year: 1991, platforms: ["Super Nintendo"], cover: games[1].cover }], artworks: [], screenshots: [], themes: [], publishers: [], developers: [], franchises: [], modes: [], personal: state.personal[1] } });
    if (pathname === "/api/posts") return route.fulfill({ json: { items: [], next: null, revision: 0 } });
    if (pathname === "/api/recommendations") return route.fulfill({ json: { groups: [] } });
    return route.fulfill({ json: [] });
  });
  return state;
}

const phase = "after";
for (const width of [320, 375, 390, 430, 768, 1440]) test(`cards do catálogo: temas e geometria em ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 950 });
  const state = await fixture(page);
  await page.goto("/#/jogos");
  const cards = page.locator(".explore-grid > .explore-game");
  await expect(cards).toHaveCount(games.length);
  await expect(cards.first().getByRole("button", { name: "Favoritar jogo" })).toBeEnabled();
  await page.evaluate(() => document.fonts.ready);
  const screenshots = testInfo.project.name ? `.local/screenshots/${testInfo.project.name}` : ".local/screenshots";
  mkdirSync(screenshots, { recursive: true });
  for (const theme of ["snes", "playstation", "gameboy", "gameboy-color", "megadrive", "modern"]) {
    for (const mode of ["light", "dark"]) {
      await page.evaluate(({ theme, mode }) => {
        document.documentElement.dataset.consoleTheme = theme;
        document.documentElement.dataset.appearanceMode = mode;
      }, { theme, mode });
      await page.screenshot({ path: `${screenshots}/catalog-${phase}-${width}-${theme}-${mode}.png`, fullPage: true, animations: "disabled" });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      const geometry = await cards.evaluateAll(elements => elements.map(card => {
        const cover = card.querySelector(".game-cover")!.getBoundingClientRect();
        const rect = card.getBoundingClientRect();
        const title = card.querySelector(".game-card-copy strong")!;
        return { x: rect.x, y: rect.y, height: rect.height, ratio: cover.width / cover.height, inset: cover.x - rect.x,
          titleHeight: title.getBoundingClientRect().height, lineHeight: parseFloat(getComputedStyle(title).lineHeight),
          buttons: [...card.querySelectorAll(".game-icon-actions button")].map(button => ({ width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height })) };
      }));
      if (width <= 430) expect(geometry.filter(card => card.y === geometry[0].y)).toHaveLength(2);
      for (const card of geometry) {
        expect(card.ratio).toBeCloseTo(3 / 4, 2);
        expect(card.inset).toBeLessThanOrEqual(1);
        expect(card.titleHeight).toBeLessThanOrEqual(card.lineHeight * 2 + 1);
        for (const button of card.buttons) { expect(button.width).toBeGreaterThanOrEqual(44); expect(button.height).toBeGreaterThanOrEqual(44); }
        for (const peer of geometry.filter(peer => peer.y === card.y)) expect(peer.height).toBeCloseTo(card.height, 0);
      }
      const contrasts = await cards.first().evaluate(card => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext("2d")!;
        const luminance = (color: string) => {
          ctx.clearRect(0,0,1,1);
          ctx.fillStyle = color;
          ctx.fillRect(0,0,1,1);
          const rgb = [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(n => {
            const value = n / 255;
            return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
          });
          return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
        };
        const contrast = (foreground: string, background: string) => {
          const a = luminance(foreground), b = luminance(background);
          return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        };
        const surface = getComputedStyle(card).backgroundColor;
        const action = getComputedStyle(card.querySelector(".nominate-action > button")!);
        const tag = getComputedStyle(card.querySelector(".catalog-tags > span")!);
        // Console themes can use an opaque gradient over a transparent base.
        // Every rendered color stop must meet the text contrast threshold.
        const stops = action.backgroundImage.match(/rgba?\([^)]*\)|color\(srgb[^)]*\)/g) ?? [];
        const backgrounds = stops.length ? stops : [action.backgroundColor];
        return [contrast(getComputedStyle(card.querySelector("strong")!).color, surface),
          contrast(getComputedStyle(card.querySelector("small")!).color, surface),
          Math.min(...backgrounds.map(background => contrast(action.color, background))), contrast(tag.color, tag.backgroundColor)];
      });
      for (const contrast of contrasts) expect(contrast).toBeGreaterThanOrEqual(4.5);
    }
  }
  await page.evaluate(() => { document.documentElement.dataset.consoleTheme = "snes"; document.documentElement.dataset.appearanceMode = "dark"; });
  const first = (await cards.first().boundingBox())!;
  const second = (await cards.nth(1).boundingBox())!;
  await page.screenshot({ path: `${screenshots}/catalog-cards-${phase}-${width}.png`, clip: { x: first.x, y: first.y, width: second.x + second.width - first.x, height: Math.max(first.height, second.height) }, animations: "disabled" });
  expect(state.requests.filter(request => /GET \/api\/catalog\/games\//.test(request))).toHaveLength(0);
});

test("ações sobre a capa respondem imediatamente, persistem e revertem falhas sem navegar", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  const state = await fixture(page);
  state.delay = 500;
  await page.goto("/#/jogos");
  const card = page.locator(".catalog-game").first();
  const favorite = card.getByRole("button", { name: "Favoritar jogo" });
  const save = card.getByRole("button", { name: "Salvar em Quero jogar" });
  await favorite.click();
  await expect(favorite).toHaveAttribute("aria-pressed", "true");
  await expect(card.locator(".game-icon-actions")).toHaveAttribute("aria-busy", "true");
  await expect(favorite).toBeDisabled();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(favorite).toBeEnabled();
  await expect(save).toHaveAttribute("aria-pressed", "true");
  await expect(save).toBeEnabled();
  await expect(page).toHaveURL(/#\/jogos$/);
  await page.reload();
  await expect(favorite).toHaveAttribute("aria-pressed", "true");
  await expect(save).toHaveAttribute("aria-pressed", "true");
  state.rejectAction = true;
  await favorite.click();
  await expect(favorite).toHaveAttribute("aria-pressed", "false");
  await expect(card.getByRole("alert")).toContainText("Não foi possível salvar");
  await expect(favorite).toHaveAttribute("aria-pressed", "true");
  const error = (await card.getByRole("alert").boundingBox())!;
  const artwork = (await card.locator(".game-cover").boundingBox())!;
  expect(error.y).toBeGreaterThanOrEqual(artwork.y + artwork.height);
  await expect(page).toHaveURL(/#\/jogos$/);
  for (const theme of ["snes", "playstation", "gameboy", "gameboy-color", "megadrive"]) {
    for (const mode of ["light", "dark"]) {
      const colors = await card.evaluate((element, { theme, mode }) => {
        document.documentElement.dataset.consoleTheme = theme;
        document.documentElement.dataset.appearanceMode = mode;
        const surface = getComputedStyle(element), error = getComputedStyle(element.querySelector(".error")!);
        return { text: surface.color, background: surface.backgroundColor, errorText: error.color, errorBackground: error.backgroundColor };
      }, { theme, mode });
      expect(colors.errorText).toBe(colors.text);
      expect(colors.errorBackground).toBe(colors.background);
    }
  }
  state.rejectAction = false;
  await save.click();
  await expect(save).toHaveAttribute("aria-pressed", "false");
  await expect(save).toBeEnabled();
  await expect(card.getByRole("alert")).toHaveCount(0);
});

test("nota IGDB, metadados ausentes, fallback e progresso preservam seus significados", async ({ page }) => {
  await fixture(page);
  await page.goto("/#/jogos");
  const cards = page.locator(".catalog-game");
  await expect(cards.nth(0).getByLabel("Avaliação IGDB: 9,1 de 10")).toBeVisible();
  await expect(cards.nth(2).getByLabel("Avaliação IGDB: 0,0 de 10")).toBeVisible();
  await expect(cards.nth(5).getByLabel("Avaliação IGDB: 10,0 de 10")).toBeVisible();
  await expect(cards.nth(3).locator(".catalog-rating")).toHaveCount(0);
  await expect(cards.nth(3).locator(".catalog-tags")).toHaveCount(0);
  await expect(cards.nth(3)).toContainText("Ano indisponível");
  await cards.nth(4).scrollIntoViewIfNeeded();
  await expect(cards.nth(4).locator(".game-cover img")).toHaveCount(0);
  await expect(cards.nth(4).getByRole("link", { name: "Capa indisponível", exact: true })).toBeVisible();
  await expect(cards.nth(0).locator(".catalog-progress")).toContainText("Jogando");
  await expect(cards.nth(0).locator(".catalog-progress")).toContainText("Jogo do clube");
  await expect(cards.nth(0).locator(".catalog-tags")).toContainText("RPG");
});

test("indicação mantém adicionar, remover, limite de três, substituição e indicação de outro membro", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/#/jogos");
  const card = page.locator(".catalog-game").first();
  await card.getByRole("button", { name: "Indicar para sorteio" }).click();
  await expect(card.getByRole("button", { name: "Remover minha indicação" })).toHaveAttribute("aria-pressed", "true");
  await card.getByRole("button", { name: "Remover minha indicação" }).click();
  await expect(card.getByRole("button", { name: "Indicar para sorteio" })).toBeVisible();
  state.rejectNomination = true;
  await card.getByRole("button", { name: "Indicar para sorteio" }).click();
  await expect(card.getByRole("alert")).toContainText("Falha ao indicar");
  await expect(card.getByRole("button", { name: "Indicar para sorteio" })).toHaveAttribute("aria-pressed", "false");
  state.rejectNomination = false;
  state.poll.options = games.slice(1, 4).map(game => ({ id: game.id + 10, game: game.id, externalId: game.id, title: game.title, member: member.id, memberName: member.name }));
  state.poll.options.push({ id: 15, game: 5, externalId: 5, title: games[4].title, member: "outro", memberName: "Outra integrante" });
  await page.reload();
  await expect(page.locator(".catalog-game").nth(4)).toContainText("Este jogo já foi indicado por outro membro e está participando do próximo sorteio.");
  await card.getByRole("button", { name: "Substituir uma indicação" }).click();
  const dialog = page.getByRole("dialog", { name: "Substituir indicação" });
  await expect(dialog.locator(".nomination-replacements > button")).toHaveCount(3);
  await dialog.getByRole("button", { name: games[1].title, exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Remover minha indicação" })).toBeVisible();
  expect(state.poll.options.filter(option => option.member === member.id)).toHaveLength(3);
  expect(state.requests.some(request => request.startsWith("PUT /api/polls/7/nominations/12"))).toBeTruthy();
  expect(state.poll.options.some(option => option.externalId === 2)).toBeFalsy();
});

test("skeleton acompanha a capa e o fechamento da votação não deixa ação vazia", async ({ page }) => {
  const state = await fixture(page);
  state.loading = true;
  state.poll.status = "closed";
  await page.goto("/#/jogos");
  const loading = page.getByLabel("Carregando jogos");
  await expect(loading).toHaveAttribute("aria-busy", "true");
  const cover = (await loading.locator(".catalog-skeleton-cover").first().boundingBox())!;
  expect(cover.width / cover.height).toBeCloseTo(3 / 4, 2);
  state.loading = false;
  await expect(page.locator(".catalog-game").first().locator(".game-cover")).toBeVisible();
  await expect(page.locator(".catalog-game .nominate-action")).toHaveCount(0);
});

test("similares da ficha mantêm os estilos compartilhados sem o novo layout", async ({ page }) => {
  await fixture(page);
  await page.goto("/#/jogo/igdb-1");
  const related = page.locator(".related-game-grid .explore-game");
  await expect(related).toHaveCount(1);
  await expect(related.getByRole("link", { name: "Ver elegibilidade" })).toBeVisible();
  await expect(related.getByRole("button", { name: "Indicar", exact: true })).toHaveCount(0);
  expect(await related.locator(".game-cover").evaluate(element => getComputedStyle(element).borderRadius)).toBe("5px");
  await expect(page.locator(".catalog-game")).toHaveCount(0);
});

test("gêneros múltiplos e semelhantes fora do recorte verificam elegibilidade antes de indicar", async ({page}) => {
  await fixture(page);
  const eligibilityReads: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/nomination")) eligibilityReads.push(path);
  });
  const detailed = (game: typeof games[number], extra: Record<string,unknown>) => ({
    ...game, alternatives:[], artworks:[], screenshots:[], similar:[], themes:[],
    publishers:[], developers:[], franchises:[], modes:[], maxYear:2006, ...extra,
  });
  await page.route(/\/api\/catalog\/games\/\d+\?personal=1/, route => route.fulfill({json:{personal:emptyState}}));
  await page.route(/\/api\/catalog\/games\/\d+\?metadata=1/, route => {
    const url = new URL(route.request().url());
    if (!url.searchParams.has("metadata")) return route.fallback();
    if (url.pathname.endsWith("/1")) return route.fulfill({json:detailed(games[0],{
      genres:["Raciocínio","Aventura","RPG"], similar:[{id:2,title:games[1].title,year:2010,platforms:["PC"],cover:games[1].cover}],
    })});
    if (url.pathname.endsWith("/2")) return route.fulfill({json:detailed(games[1],{year:2010,platforms:["PC"],platformIds:[6]})});
    return route.fallback();
  });
  await page.route(/\/api\/catalog\/games\/\d+\/nomination\?/, route => route.fulfill({json:{
    eligible:false,available:false,reason:"Este jogo não pertence às plataformas autorizadas para o sorteio.",entry:null,
  }}));
  await page.goto("/#/jogo/igdb-1");
  const chips = page.locator(".game-detail-chips");
  await expect(chips.getByText("Raciocínio",{exact:true})).toBeVisible();
  await expect(chips.getByText("Aventura",{exact:true})).toBeVisible();
  await expect(chips.getByText("RPG",{exact:true})).toHaveCount(0);
  const related = page.locator(".related-game-grid .explore-game");
  await expect(related.getByText("Fora do recorte de exploração")).toBeVisible();
  expect(eligibilityReads).not.toContain("/api/catalog/games/2/nomination");
  await related.getByRole("link",{name:"Ver elegibilidade"}).click();
  await expect(page.getByText("Este jogo não pertence às plataformas autorizadas para o sorteio.")).toBeVisible();
  await expect(page.getByRole("button",{name:/Indicar para o próximo mês/})).toHaveCount(0);
});

test("filtros, ordenação, páginas, rolagem e navegação offline reaproveitam o cache", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => Object.defineProperty(navigator, "connection", { configurable: true, value: { effectiveType: "3g" } }));
  const state = await fixture(page);
  state.pagination = true;
  await page.goto("/#/jogos");
  await page.locator(".explorer-sort select").selectOption("az");
  await page.getByRole("button", { name: /Filtros/ }).click();
  const filters = page.getByRole("dialog", { name: "Filtrar jogos" });
  await filters.getByLabel("Super Nintendo", { exact: true }).check();
  await filters.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect.poll(() => state.requests.some(request => request.includes("platforms=19") && request.includes("sort=az"))).toBeTruthy();
  await page.getByRole("button", { name: "Carregar mais jogos" }).click();
  await expect(page.locator(".catalog-game")).toHaveCount(12);
  const game = page.locator(".game-card-copy").filter({ hasText: "Outra aventura" }).first();
  await game.scrollIntoViewIfNeeded();
  const scroll = await page.evaluate(() => window.scrollY);
  await game.click();
  await expect(page.getByRole("heading", { name: "Outra aventura", exact: true })).toBeVisible();
  const reads = state.requests.filter(request => request.includes("/api/catalog/explore")).length;
  await page.getByRole("link", { name: "Explorar jogos" }).click();
  await expect(page.locator(".catalog-game")).toHaveCount(12);
  await expect.poll(() => page.evaluate(saved => Math.abs(scrollY - saved), scroll)).toBeLessThan(40);
  await expect(page.locator(".explorer-sort select")).toHaveValue("az");
  await expect(page.getByLabel("Filtros ativos")).toContainText("Super Nintendo");
  expect(state.requests.filter(request => request.includes("/api/catalog/explore"))).toHaveLength(reads);
  await context.setOffline(true);
  await expect(page.getByText("Sem conexão · exibindo jogos armazenados.")).toBeVisible();
  await expect(page.locator(".catalog-game").first().getByRole("button", { name: "Favoritar jogo" })).toBeDisabled();
  await game.click();
  await expect(page.getByRole("heading", { name: "Outra aventura", exact: true })).toBeVisible();
  await expect(page.getByText("Sem conexão · ficha da IGDB armazenada.")).toBeVisible();
  await page.getByRole("link", { name: "Explorar jogos" }).click();
  await expect(page.locator(".catalog-game")).toHaveCount(12);
  await context.setOffline(false);
  await expect(page.locator(".catalog-game").first().getByRole("button", { name: "Favoritar jogo" })).toBeEnabled();
});

test("foco e movimento reduzido permanecem acessíveis nos controles sobrepostos", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fixture(page);
  await page.goto("/#/jogos");
  const card = page.locator(".catalog-game").first();
  const cover = card.locator(".catalog-cover-link");
  await cover.focus();
  await page.keyboard.press("Tab");
  const favorite = card.getByRole("button", { name: "Favoritar jogo" });
  await expect(favorite).toBeFocused();
  await expect(favorite).toHaveCSS("transition-duration", "0s");
  await page.keyboard.press("Space");
  await expect(favorite).toHaveAttribute("aria-pressed", "true");
  await expect(favorite).toHaveCSS("animation-name", "none");
  await expect(page).toHaveURL(/#\/jogos$/);
  await page.keyboard.press("Tab");
  await expect(card.getByRole("button", { name: "Salvar em Quero jogar" })).toBeFocused();
});
