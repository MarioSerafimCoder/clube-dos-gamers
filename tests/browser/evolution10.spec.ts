import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (navigator.serviceWorker) Object.defineProperty(navigator.serviceWorker, "register", {
      configurable: true,
      value: () => Promise.reject(new Error("Service worker desativado para interceptar a API deste teste")),
    });
  });
});

test("a abertura mantém a revelação da marca até a sessão responder", async ({ page }) => {
  let releaseScript!: () => void;
  let releaseSession!: () => void;
  const scriptReady = new Promise<void>((resolve) => { releaseScript = resolve; });
  const sessionReady = new Promise<void>((resolve) => { releaseSession = resolve; });
  await page.route("**/assets/index-*.js", async (route) => {
    await scriptReady;
    await route.continue();
  });
  await page.route("**/api/me", async (route) => {
    await sessionReady;
    await route.fulfill({ status: 401, json: { error: "Entre para continuar" } });
  });
  try {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/", { waitUntil: "commit" });
    const splash = page.getByRole("status", { name: "Carregando o Clube dos Gamers" });
    const reveal = splash.locator(".app-startup-reveal");
    await expect(splash).toBeVisible();
    await expect(reveal).toHaveCSS("background-image", /clube-dos-gamers-reveal\.svg/);
    const sessionRequest = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/me");
    releaseScript();
    await sessionRequest;
    await expect(splash).toBeVisible();
    await page.evaluate(() => { document.documentElement.dataset.reducedMotion = "true"; });
    await expect(reveal).toHaveCSS("background-image", /clube-dos-gamers-reveal-static\.svg/);
    releaseSession();
    await expect(page.getByRole("button", { name: "Entrar no clube", exact: true })).toBeVisible();
    await expect(splash).toBeHidden();
  } finally {
    releaseScript();
    releaseSession();
  }
});

test("o feed principal recupera a primeira leitura e consulta o jogo depois", async ({ page }) => {
  const reads: string[] = [];
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    reads.push(path);
    if (path === "/api/me")
      return route.fulfill({ json: { id: "feed-retry", name: "Perfil de teste", role: "member", status: "active" } });
    if (path === "/api/posts") {
      if (reads.filter((item) => item === path).length === 1)
        return route.fulfill({ status: 503, contentType: "text/html", body: "<h1>Service unavailable</h1>" });
      return route.fulfill({ json: { items: [], next: null, revision: 1 } });
    }
    return route.fulfill({ status: 404, json: { error: "Indisponível" } });
  });
  await page.goto("/");
  const failure = page.getByRole("alert").filter({ hasText: "Não foi possível carregar as publicações" });
  await expect(failure).toBeVisible();
  await expect.poll(() => reads.includes("/api/cycles/current")).toBeTruthy();
  expect(reads.indexOf("/api/posts")).toBeLessThan(reads.indexOf("/api/cycles/current"));
  await failure.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByText("Compartilhe o que está jogando, uma descoberta ou uma lembrança com o Clube dos Gamers.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Criar publicação", exact: true })).toBeVisible();
  await expect(failure).toHaveCount(0);
  expect(reads.filter((path) => path === "/api/posts")).toHaveLength(2);
});

test("receita legada usa iniciais no perfil e cabeçalho", async ({ page }) => {
  const character = JSON.stringify({
    version: 1, body: "skin-05", hair: "afro-06", eyes: "classic", mouth: "grin",
    top: "tee-red", bottom: "shorts-blue", shoes: "sandals", face: "none", head: "headphones",
  });
  const member = { id: "mobile-avatar", name: "Perfil de teste", role: "member", status: "active", profile: "{}", character };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/me" || path === "/api/members/" + member.id) return route.fulfill({ json: member });
    if (path === "/api/posts") return route.fulfill({ json: { items: [], next: null, revision: 0 } });
    if (path.endsWith("/progress-summary")) return route.fulfill({ json: { xp: 25, level: 1, title: "Novato", played: 0 } });
    if (path.endsWith("/achievements") || path === "/api/notifications") return route.fulfill({ json: [] });
    return route.fulfill({ status: 404, json: { error: "Indisponível" } });
  });
  await page.goto("/");
  const header = page.getByRole("link", { name: "Meu perfil" });
  await expect(header.locator(".avatar")).toHaveText("PD");
  await header.click();
  await expect(page.locator(".credential-avatar .avatar")).toHaveText("PD");
  await expect(page.locator(".credential-avatar canvas")).toHaveCount(0);
});

test("curtir e salvar destacam o estado no celular mesmo com movimento reduzido", async ({ page }, testInfo) => {
  let liked = false, saved = false;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/me") return route.fulfill({ json: { id: "mobile-actions", name: "Teste", status: "active", role: "member",
      appearance: { theme: "retro", consoleTheme: "gameboy", mode: "light", reducedMotion: false, sound: false, volume: 30, haptic: false } } });
    if (path === "/api/posts") return route.fulfill({ json: { revision: 1, next: null, items: [
      { id: 40, author: "another-member", authorName: "Integrante", body: "Teste de ações", created: 1700000000,
        link: null, game: null, meeting: null, images: [], mentions: [], spoiler: 0, pinned: 0, likes: Number(liked), likedByMe: liked,
        savedByMe: saved, comments: 0 },
    ] } });
    if (path === "/api/posts/40/like") {
      liked = route.request().method() === "PUT";
      return route.fulfill({ json: { likedByMe: liked, likes: Number(liked) } });
    }
    if (path === "/api/posts/40/save") {
      saved = route.request().method() === "PUT";
      return route.fulfill({ json: { saved } });
    }
    return route.fulfill({ status: 404, json: { error: "Indisponível" } });
  });
  await page.goto("/");
  const post = page.locator("article.post").filter({ hasText: "Teste de ações" });
  const like = post.locator(".post-like"), save = post.locator(".post-save");
  const activate = (button: typeof like) => testInfo.project.use.hasTouch ? button.tap() : button.click();
  await expect(like).toHaveAttribute("aria-pressed", "false");
  await expect(save).toHaveAttribute("aria-pressed", "false");
  await activate(like);
  await activate(save);
  await expect(like).toHaveCSS("background-color", "rgb(159, 33, 68)");
  await expect(save).toHaveCSS("background-color", "rgb(34, 98, 61)");
  await expect(like.locator(".post-action-icon")).toHaveCSS("animation-name", "post-action-pulse");
  await expect(save.locator(".post-action-icon")).toHaveCSS("animation-name", "post-action-pulse");
  await page.evaluate(() => { document.documentElement.dataset.reducedMotion = "true"; });
  await expect(like.locator(".post-action-icon")).toHaveCSS("animation-name", "none");
  await expect(save.locator(".post-action-icon")).toHaveCSS("animation-name", "none");
  await expect(like).toHaveCSS("background-color", "rgb(159, 33, 68)");
  await expect(save).toHaveCSS("background-color", "rgb(34, 98, 61)");
  await activate(like);
  await activate(save);
  await expect(like).toHaveAttribute("aria-pressed", "false");
  await expect(save).toHaveAttribute("aria-pressed", "false");
  await expect(like).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(save).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("trocar o filtro do acervo descarta uma página antiga em trânsito", async ({ page }) => {
  const game = (id: number, title: string) => ({ id, game: id, title, month: "2026-12", platform: "SNES",
    year: 1994, genre: "RPG", details: "{}", participants: 0, activeMembers: 1, participation: "{}" });
  let started!: () => void;
  let release!: () => void;
  const oldRequested = new Promise<void>((resolve) => { started = resolve; });
  const oldResponse = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/me")
      return route.fulfill({ json: { id: "archive-race", name: "Teste", role: "member", status: "active" } });
    if (url.pathname === "/api/archive") {
      if (url.searchParams.has("before")) {
        started();
        await oldResponse;
        return route.fulfill({ json: [game(1, "Página do filtro anterior")] }).catch(() => {});
      }
      if (url.searchParams.has("platform")) return route.fulfill({ json: [game(80, "Jogo do novo filtro")] });
      return route.fulfill({ json: Array.from({ length: 30 }, (_, index) => game(60 - index, "Jogo original " + index)) });
    }
    return route.fulfill({ status: 404, json: { error: "Indisponível" } });
  });
  await page.goto("/#/jogos/acervo");
  await expect(page.getByRole("heading", { name: "Jogo original 0", exact: true })).toBeVisible();
  const nextPage = page.getByRole("button", { name: "Carregar mais jogos", exact: true });
  await nextPage.click();
  await oldRequested;
  const cancelled = page.waitForEvent("requestfailed", (request) => new URL(request.url()).searchParams.has("before"));
  try {
    await page.getByLabel("Plataforma").fill("SNES");
    await page.getByRole("button", { name: "Filtrar acervo" }).click();
    await expect(page.getByRole("heading", { name: "Jogo do novo filtro", exact: true })).toBeVisible();
    await cancelled;
  } finally {
    release();
  }
  await expect(nextPage).toHaveCount(0);
  await expect(page.getByText("Página do filtro anterior")).toHaveCount(0);
});

test("grade preserva spoilers, abre uma publicação e reverte curtida recusada", async ({ page }) => {
  const author = { id: "grid-owner", name: "Jogador", nickname: "jogador", profile: "{}", avatar: null, cover: null };
  const posts = [1, 2, 3, 4, 5, 6].map((id) => ({ id, author: author.id, authorName: author.name, body: id === 2 ? "Texto secreto" : "Publicação " + id,
    link: null, game: null, meeting: null, spoiler: id === 2 ? 1 : 0, pinned: 0, created: 1700000000 + id,
    images: id < 3 ? [id, id + 10] : id === 4 ? [id] : [], mentions: [], likes: 0, likedByMe: false, comments: 0 }));
  let commentsReads = 0, fail = true;
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url()), path = url.pathname;
    if (path === "/api/me") return route.fulfill({ json: { ...author, role: "member", status: "active" } });
    if (path === "/api/members/" + author.id) return route.fulfill({ json: author });
    if (path.endsWith("/progress-summary")) return route.fulfill({ json: {
      xp: 25, level: 1, title: "Novato", played: 1, credential: null, badgeCodes: ["registered-1"], badgeCount: 1,
    } });
    if (path === "/api/progression/xp") return route.fulfill({ json: { rules: [], today: [], history: [] } });
    if (path === "/api/posts") return route.fulfill({ json: { items: posts, next: null, revision: 1 } });
    if (path.endsWith("/comments")) { commentsReads++; return route.fulfill({ json: [] }); }
    if (path.endsWith("/like")) { await new Promise((resolve) => setTimeout(resolve, 250)); return route.fulfill({ status: fail ? 503 : 200, json: fail ? { error: "Falha simulada" } : { likes: 1, likedByMe: true } }); }
    if (path.startsWith("/api/images/")) {
      const edge = url.searchParams.get("variant") === "thumb" ? 192 : 200;
      return route.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="${edge}" height="${edge}"><rect width="100%" height="100%" fill="purple"/></svg>` });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/#/perfil/" + author.id);
  await expect(page.locator(".profile-post-tile")).toHaveCount(6);
  for (const theme of ["snes", "playstation", "gameboy", "gameboy-color", "megadrive"]) {
    for (const mode of ["light", "dark"]) {
      const contrast = await page.locator(".profile-text-tile").first().evaluate((tile, { theme, mode }) => {
        document.documentElement.dataset.consoleTheme = theme;
        document.documentElement.dataset.appearanceMode = mode;
        function luminance(rgb: string) {
          const [r, g, b] = rgb.match(/\d+/g)!.map(Number).map(v => v / 255)
            .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
          return .2126 * r + .7152 * g + .0722 * b;
        }
        const ink = luminance(getComputedStyle(tile).color);
        const surface = luminance(getComputedStyle(tile.parentElement!).backgroundColor);
        return (Math.max(ink, surface) + .05) / (Math.min(ink, surface) + .05);
      }, { theme, mode });
      expect(contrast, theme + " " + mode).toBeGreaterThanOrEqual(4.5);
    }
  }
  const xpGuide = page.getByRole("button", { name: "Como ganhar XP?" });
  const meter = page.getByRole("progressbar", { name: "Experiência neste nível" });
  await expect(meter).toHaveAttribute("aria-valuenow", "25");
  await expect(meter).toHaveAttribute("aria-valuemax", "30");
  await expect(page.locator(".credential-badge")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  for (const width of [320, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const columns = await page.locator(".profile-post-grid").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").length);
    expect(columns).toBe(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const button = await xpGuide.boundingBox();
    const edit = await page.getByRole("button", { name: "Opções do perfil" }).boundingBox();
    const xpBar = await meter.boundingBox();
    expect(button!.width).toBeGreaterThanOrEqual(44);
    expect(button!.height).toBeGreaterThanOrEqual(44);
    expect(button!.x + button!.width).toBeGreaterThan(xpBar!.x);
    expect(button!.y).toBeLessThan(xpBar!.y + xpBar!.height);
    expect(edit!.y).toBeGreaterThanOrEqual(button!.y + button!.height - 2);
  }
  await xpGuide.click();
  const xpDialog = page.getByRole("dialog", { name: "Como ganhar XP?" });
  await expect(xpDialog).toBeVisible();
  await xpDialog.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect.poll(() => page.locator(".profile-post-tile img").first().evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(192);
  expect(commentsReads).toBe(0);
  await expect(page.getByText("Texto secreto", { exact: true })).toHaveCount(0);
  await expect(page.locator(".profile-post-tile").nth(1).locator("img")).toHaveCount(0);
  await page.locator(".profile-post-tile").first().click();
  const dialog = page.getByRole("dialog", { name: "Publicação", exact: true });
  const like = dialog.getByRole("button", { name: "0 Curtidas", exact: true });
  await like.click();
  await expect(dialog.getByRole("button", { name: "1 Curtidas", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByText("Falha simulada")).toBeVisible();
  await expect(like).toHaveAttribute("aria-pressed", "false");
  fail = false;
  await dialog.locator(".post-carousel img").first().dblclick();
  await expect(dialog.getByRole("button", { name: "0 Curtidas", exact: true })).toHaveAttribute("aria-pressed", "false");
  await dialog.getByRole("button", { name: "0 Curtidas", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "1 Curtidas", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("button", { name: "1 Curtidas", exact: true })).toBeEnabled();
  await dialog.getByRole("button", { name: "Próxima publicação" }).click();
  await expect(dialog.locator("details.spoiler")).toBeVisible();
  await dialog.locator("details.spoiler summary").click();
  await expect(dialog.getByText("Texto secreto")).toBeVisible();
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(page.locator(".profile-post-tile")).toHaveCount(6);
  await expect(page.getByRole("group", { name: "Visualização das publicações" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Lista", exact: true })).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".profile-post-tile").first().click();
  expect(await dialog.locator("article.post").evaluate((node) => getComputedStyle(node).animationName)).toBe("none");
});

test("o acervo mantém favorito e avaliação após recarregar", async ({ page }) => {
  const origin = `http://127.0.0.1:${process.env.CLUB_TEST_PORT ?? "8788"}`;
  const registration = await page.request.post("/api/register", { headers: { Origin: origin }, data: {
    email: "acervo-e10@example.test", name: "Acervo de teste", password: "senha-local-acervo-123456!",
  } });
  expect(registration.ok()).toBeTruthy();
  const me = await (await page.request.get("/api/me")).json();
  const game = 90901;
  const initial = await page.request.patch("/api/catalog/games/" + game + "/state", {
    headers: { Origin: origin }, data: { wishlist: true },
  });
  expect(initial.ok()).toBeTruthy();
  await page.goto("/#/perfil/" + me.id);
  await page.getByRole("link", { name: "Acervo", exact: true }).click();
  const card = page.locator(".collection-game").filter({ hasText: "Jogo IGDB #" + game });
  const favorite = card.getByRole("button", { name: "Favoritar jogo" });
  await favorite.click();
  await expect(favorite).toHaveAttribute("aria-pressed", "true");
  await card.getByRole("button", { name: "Avaliar jogo", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Avaliar com 4 estrelas" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const rating = card.getByRole("button", { name: "Sua avaliação: 4 de 5. Alterar avaliação" });
  await expect(rating).toBeEnabled();
  await page.reload();
  await page.getByRole("link", { name: "Acervo", exact: true }).click();
  await expect(favorite).toHaveAttribute("aria-pressed", "true");
  await expect(rating).toBeVisible();
  await expect(card.getByRole("button", { name: "Salvar em Quero jogar" })).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByRole("button", { name: "Adicionar a uma lista" })).toHaveCount(0);
  await page.waitForFunction(() => performance.getEntriesByType("resource").some(entry => new URL(entry.name).pathname === "/api/game-lists"));
  const listReads: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/api/game-lists") listReads.push(request.url());
  });
  await page.getByRole("link", { name: "Listas", exact: true }).click();
  await expect(page.getByText("Nenhuma lista nesta seção.")).toBeVisible();
  expect(listReads).toHaveLength(0);
});

test("o acervo pagina sem recalcular totais e o seletor alcança listas antigas", async ({ page }) => {
  const reads: string[] = [];
  const game = { id: 100, provider: "igdb", title: "Jogo da primeira página", cycle: null, cover: null, status: null, wishlist: 1, favorite: 0, rating: null, review: null };
  const lists = Array.from({ length: 31 }, (_, index) => ({ id: 31 - index, name: "Lista " + (index + 1) }));
  let savedList: string | undefined;
  await page.route("**/api/**", async (route) => {
    const { pathname, searchParams, search } = new URL(route.request().url());
    if (pathname === "/api/me") return route.fulfill({ json: { id: "library-test", name: "Teste", status: "active", role: "member" } });
    if (pathname === "/api/collection") {
      reads.push(search);
      return route.fulfill({ json: searchParams.has("before")
        ? { items: [{ ...game, id: 90, title: "Jogo da segunda página" }], next: null }
        : { items: [game], next: 100, counts: { all: 25, want: 12 } } });
    }
    if (pathname === "/api/game-lists") return route.fulfill({ json: searchParams.has("before")
      ? { items: lists.slice(30), next: null } : { items: lists.slice(0, 30), next: 2 } });
    if (pathname === "/api/catalog/games/100") return route.fulfill({ json: {
      ...game, year: 2000, platforms: [], genres: [], themes: [], developers: [], publishers: [], franchises: [], modes: [],
      alternatives: [], artworks: [], screenshots: [], similar: [], experiences: [], clubCycles: [],
      personal: { status: null, wishlist: true, favorite: false, rating: null },
    } });
    if (route.request().method() === "POST" && pathname.endsWith("/items")) {
      savedList = pathname;
      return route.fulfill({ status: 201, json: { id: 1 } });
    }
    if (pathname === "/api/posts") return route.fulfill({ json: { items: [], next: null, revision: 0 } });
    return route.fulfill({ status: 404, json: { error: "Indisponível no teste" } });
  });
  await page.goto("/#/perfil/library-test");
  await page.getByRole("link", { name: "Acervo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Quero jogar 12" })).toBeVisible();
  await page.getByRole("button", { name: "Próximos jogos" }).click();
  await expect(page.getByRole("link", { name: "Ver Jogo da segunda página", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Quero jogar 12" })).toBeVisible();
  expect(reads).toEqual(["?filter=all", "?filter=all&counts=0&before=100"]);
  await page.goto("/#/jogo/igdb-100");
  await page.getByRole("button", { name: "Adicionar a uma lista" }).click();
  const picker = page.getByRole("dialog");
  const select = picker.getByLabel("Minha lista");
  await select.selectOption("31");
  await picker.getByRole("button", { name: "Carregar mais listas" }).click();
  await expect(select.locator("option")).toHaveCount(32);
  await expect(select).toHaveValue("31");
  await select.selectOption({ label: "Lista 31" });
  await picker.getByRole("button", { name: "Adicionar jogo", exact: true }).click();
  await expect(picker).toBeHidden();
  expect(savedList).toBe("/api/game-lists/1/items");
});
