import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
test("Fluxos do clube, APIs reais e oito larguras", async ({
  page,
  context,
}, testInfo) => {
  test.setTimeout(300000);
  page.setDefaultTimeout(10000);
  const screenshots = testInfo.project.name ? ".local/screenshots/" + testInfo.project.name : ".local/screenshots";
  mkdirSync(screenshots, { recursive: true });
  let requests: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith("/api/") && !url.pathname.startsWith("/api/images/"))
      requests.push(r.method() + " " + url.pathname);
  });
  const sample = async (label: string) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    console.log(label, JSON.stringify(requests));
    requests = [];
  };
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const serviceWorkers = navigator.serviceWorker;
    const register = serviceWorkers.register.bind(serviceWorkers);
    Object.defineProperty(window, "__enableServiceWorker", {
      value: () => Object.defineProperty(serviceWorkers, "register", { configurable: true, value: register }),
    });
    Object.defineProperty(serviceWorkers, "register", {
      configurable: true,
      value: () => Promise.resolve(undefined),
    });
    const feedPerf = { firstPostAt: null as number | null, lcp: 0, cls: 0, longTasks: 0 };
    Object.defineProperty(window, "__feedPerf", { value: feedPerf });
    const detectPost = new MutationObserver(() => {
      if (feedPerf.firstPostAt === null && document.querySelector(".post")) {
        feedPerf.firstPostAt = performance.now();
        detectPost.disconnect();
      }
    });
    detectPost.observe(document, { childList: true, subtree: true });
    if (PerformanceObserver.supportedEntryTypes.includes("largest-contentful-paint"))
      new PerformanceObserver((entries) => { for (const entry of entries.getEntries()) feedPerf.lcp = Math.max(feedPerf.lcp, entry.startTime); })
        .observe({ type: "largest-contentful-paint", buffered: true });
    if (PerformanceObserver.supportedEntryTypes.includes("layout-shift"))
      new PerformanceObserver((entries) => { for (const entry of entries.getEntries()) feedPerf.cls += (entry as PerformanceEntry & { value: number }).value; })
        .observe({ type: "layout-shift", buffered: true });
    if (PerformanceObserver.supportedEntryTypes.includes("longtask"))
      new PerformanceObserver((entries) => { for (const entry of entries.getEntries()) feedPerf.longTasks += entry.duration; })
        .observe({ type: "longtask", buffered: true });
  });
  let personal = { status: null as string | null, wishlist: false, favorite: false, rating: null as number | null };
  let experiences: { id: number; status: "played" | "finished"; occurred: number }[] = [];
  let myReview: { id: number; post: number; score: number | null; created: number; updated: number; body: string; spoiler: number } | null = null;
  const browseRequests: string[] = [];
  const catalogGame = (id: number, title: string) => ({
    id, title, year: 1995, release: "1995-01-01", alternatives: ["Título alternativo"],
    platforms: ["Super Nintendo"], platformOptions: [{ id: 19, name: "Super Nintendo" }], platformIds: [19],
    genres: ["RPG"], genreOptions: [{ id: 12, name: "RPG" }], genreIds: [12],
    themes: ["Terror"], themeOptions: [{ id: 19, name: "Terror" }], themeIds: [19],
    franchises: ["Franquia"], publishers: ["Distribuidora"], developers: ["Desenvolvedora"],
    modes: ["Um jogador"], category: "Jogo principal", synopsis: "Uma aventura retrô para explorar.",
    storyline: "Uma história de amizade.", source: "https://www.igdb.com/games/fixture", cover: undefined,
    screenshots: ["/icon.svg", "/icon.svg"], artworks: ["/icon.svg"],
    similar: [{ id: 1971, title: "Outro jogo", year: 1996, platforms: ["Super Nintendo"], cover: "/icon.svg" }],
    externalRating: 84, externalRatingCount: 100, criticRating: 78, criticRatingCount: 15,
    combinedRating: 83, combinedRatingCount: 115,
  });
  const detailGame = (id: number) => ({ ...catalogGame(id, id === 1970 ? "Jogo retrô fictício" : "Outro jogo"),
    personal: { ...personal }, ratingAverage: personal.rating, ratingCount: personal.rating ? 1 : 0,
    reviewCount: myReview ? 1 : 0, myReview, experiences: [...experiences],
  });
  const chronoCover = "https://images.igdb.com/igdb/image/upload/t_cover_big/co3plw.jpg";
  let chronoPreviewEnabled = false;
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url()), path = url.pathname, method = route.request().method();
    if (path === "/api/cycles/current" && method === "GET" && chronoPreviewEnabled) {
      return route.fulfill({ json: {
        id: 1, month: "2026-12", game: 1, title: "Chrono Trigger", platform: "Super Nintendo", year: 1995,
        genre: "RPG", details: JSON.stringify({ cover: chronoCover }), rating: 4.5, participants: 1,
        activeMembers: 1, participation: JSON.stringify({ playing: 1 }), myProgress: "playing", myRating: 5,
      } });
    }
    if (path === "/api/catalog" && method === "GET") return route.fulfill({ json: { enabled: true, maxYear: 2006 } });
    if (path === "/api/catalog/filters" && method === "GET") return route.fulfill({ json: {
      platforms: [{ id: 19, name: "Super Nintendo" }, { id: 7, name: "PlayStation" }],
      genres: [{ id: 12, name: "RPG" }, { id: 4, name: "Ação" }],
      themes: [{ id: 19, name: "Terror" }, { id: 17, name: "Fantasia" }],
    } });
    if (path === "/api/catalog/explore" && method === "GET") {
      browseRequests.push(url.href);
      const noResults = url.searchParams.get("q")?.toLowerCase().includes("nada");
      const next = url.searchParams.get("offset") === "24";
      const items = noResults ? [] : [detailGame(next ? 1971 : 1970)];
      return route.fulfill({ json: { items, next: noResults || next ? null : "24", metric: "igdb_visits" } });
    }
    if (path === "/api/catalog/personal" && method === "GET")
      return route.fulfill({ json: { 1970: personal, 1971: personal } });
    if (path === "/api/catalog/games/1970" && method === "GET") return route.fulfill({ json: detailGame(1970) });
    if (path === "/api/catalog/games/1971" && method === "GET") return route.fulfill({ json: detailGame(1971) });
    if (path === "/api/catalog/games/1970/state" && ["PUT", "PATCH"].includes(method)) {
      const input = route.request().postDataJSON();
      const response = await route.fetch();
      if (response.ok) {
        personal = { ...personal, ...Object.fromEntries(Object.entries(input).filter(([key]) => ["status", "wishlist", "favorite"].includes(key))) };
        if (input.experience) experiences = [{ id: experiences.length + 1, status: input.experience, occurred: Math.floor(Date.now() / 1000) }, ...experiences];
      }
      return route.fulfill({ response });
    }
    if (path === "/api/catalog/games/1970/rating" && (method === "PUT" || method === "DELETE")) {
      const response = await route.fetch();
      if (response.ok) personal.rating = method === "DELETE" ? null : route.request().postDataJSON().score;
      return route.fulfill({ response });
    }
    if (path === "/api/catalog/games/1970/reviews" && method === "POST") {
      const input = route.request().postDataJSON();
      const response = await route.fetch();
      if (response.ok) {
        const result = await response.json();
        const now = Math.floor(Date.now() / 1000);
        myReview = { id: result.id, post: result.post, score: input.score, created: now, updated: now, body: input.body, spoiler: +input.spoiler };
        return route.fulfill({ response, json: result });
      }
      return route.fulfill({ response });
    }
    if (path.startsWith("/api/catalog/reviews/") && (method === "PATCH" || method === "DELETE")) {
      const response = await route.fetch();
      if (response.ok && method === "PATCH") {
        const input = route.request().postDataJSON();
        if (myReview) myReview = { ...myReview, body: input.body, score: input.score, spoiler: +input.spoiler };
      }
      if (response.ok && method === "DELETE") myReview = null;
      return route.fulfill({ response });
    }
    if (path === "/api/catalog/import" && method === "POST") return route.fulfill({ json: { id: 1 } });
    return route.continue();
  });
  await page.route(chronoCover, (route) => route.fulfill({
    contentType: "image/svg+xml",
    headers: { "access-control-allow-origin": "*" },
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="56" viewBox="0 0 40 56"><rect width="40" height="56" fill="#252226"/><path d="M8 8h24v40H8z" fill="#93b779"/></svg>',
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  await page.getByLabel("Seu nome", { exact: true }).fill("Alex do Clube");
  await page
    .getByLabel("E-mail", { exact: true })
    .fill("frontend@example.test");
  await page
    .getByLabel("Senha", { exact: true })
    .fill("senha-local-e2e-123456!");
  await page.getByRole("button", { name: "Criar minha conta" }).click();
  await expect(
    page.getByRole("button", { name: "Criar", exact: true }),
  ).toBeVisible();
  async function api(path: string, body: unknown, method = "POST") {
    return page.evaluate(
      async ({ path, body, method }) => {
        const response = await fetch("/api" + path, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!response.ok) throw Error(await response.text());
        return response.json();
      },
      { path, body, method },
    );
  }
  let celebrationCaptured = false;
  async function dismissCelebrations() {
    const toast = page.locator(".celebration-toast");
    const deadline = Date.now() + 45000;
    let emptySince = 0;
    while (Date.now() < deadline) {
      const close = page.getByRole("button", { name: "Fechar celebração", exact: true });
      if (await close.isVisible().catch(() => false)) {
        if (!celebrationCaptured) {
          await toast.screenshot({ path: screenshots + "/celebration-390.png", animations: "disabled" });
          celebrationCaptured = true;
        }
        await close.click().catch(() => {});
        emptySince = 0;
      } else if (await toast.count() === 0) {
        if (!emptySince) emptySince = Date.now();
        if (Date.now() - emptySince >= 600) return;
      }
      await page.waitForTimeout(100);
    }
    throw new Error("As celebrações do fluxo de teste não foram encerradas");
  }
  const game = await api("/games", {
    title: "Aventura da Ilha",
    platform: "16 bits",
    genre: "Aventura",
    year: 1994,
    details: {
      synopsis:
        "Uma ilha cheia de segredos e caminhos para descobrir. Jogo fictício do ambiente de testes.",
      developer: "Estúdio do Clube",
      trivia: "A jornada vale tanto quanto a chegada.",
      legal: "Dados fictícios para desenvolvimento.",
    },
  });
  const currentMonth = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Fortaleza", year: "numeric", month: "2-digit",
  }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
  const month = `${currentMonth.year}-${currentMonth.month}`;
  await api("/cycles", { game: game.id, month });
  const meeting = await api("/meetings", {
    title: "Uma noite de jogos",
    starts: Math.floor(Date.now() / 1000) + 86400,
    location: "Sede do clube",
    address: "Endereço fictício de testes",
    maps: null,
    description: "Traga seu controle e uma boa história.",
    slots: [Math.floor(Date.now() / 1000) + 90000],
  });
  const poll = await api("/polls", {
    title: "Nossa próxima aventura",
    opens: Math.floor(Date.now() / 1000) - 60,
    closes: Math.floor(Date.now() / 1000) + 86400,
  });
  await api("/polls/" + poll.id + "/nominations", {
    game: game.id,
    reason: "Vamos explorar essa ilha juntos.",
  });
  await api(
    "/admin/settings",
    { welcome: "Cada pessoa joga no seu ritmo. O encontro é de todos." },
    "PUT",
  );
  await api("/posts", { body: "Publicação sintética para medição do carregamento do feed." });
  const sampleFeedPerformance = async (label: string) => {
    const metrics = await page.evaluate(() => {
      const perf = (window as unknown as { __feedPerf: { firstPostAt: number | null; lcp: number; cls: number; longTasks: number } }).__feedPerf;
      const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const api = resources.filter((entry) => {
        const path = new URL(entry.name).pathname;
        return path.startsWith("/api/") && !path.startsWith("/api/images/");
      });
      const firstPost = perf.firstPostAt;
      const beforePost = firstPost === null ? [] : api.filter((entry) => entry.responseEnd <= firstPost + 1);
      const auth = api.find((entry) => new URL(entry.name).pathname === "/api/me");
      const initialScripts = firstPost === null ? [] : resources.filter((entry) => entry.name.includes("/assets/") && /\.js(?:\?|$)/.test(entry.name) && entry.responseEnd <= firstPost + 1);
      const fcp = performance.getEntriesByName("first-contentful-paint")[0];
      return {
        firstPostFromNavigationMs: firstPost === null ? null : +firstPost.toFixed(1),
        firstPostAfterAuthMs: firstPost === null || !auth ? null : +Math.max(0, firstPost - auth.responseEnd).toFixed(1),
        apiRequestsBeforeFirstPost: beforePost.length,
        apiTransferBytesBeforeFirstPost: beforePost.reduce((sum, entry) => sum + entry.transferSize, 0),
        initialJsTransferBytes: initialScripts.reduce((sum, entry) => sum + entry.transferSize, 0),
        fcpMs: fcp ? +fcp.startTime.toFixed(1) : null,
        lcpMs: +perf.lcp.toFixed(1), cls: +perf.cls.toFixed(4), longTaskMs: +perf.longTasks.toFixed(1),
      };
    });
    console.log(label + " performance", JSON.stringify(metrics));
  };
  requests = [];
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase("clube-feed-v1");
    request.onsuccess = () => resolve(); request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Cache do feed ainda está em uso"));
  }));
  await page.reload();
  await expect(page.locator(".post").first()).toBeVisible();
  await sampleFeedPerformance("home cold cache");
  await sample("home cold cache");
  requests = [];
  await page.reload();
  await expect(page.locator(".post").first()).toBeVisible();
  await sampleFeedPerformance("home warm cache");
  await sample("home warm cache");
  const homeCycle = await page.evaluate(async () => {
    const response = await fetch("/api/cycles/current");
    return response.ok ? await response.json() as { id: number; title: string; platform: string; year: number } : null;
  });
  expect(homeCycle).not.toBeNull();
  const homeMonthCard = page.locator(".month-card").first();
  await expect(homeMonthCard).toBeVisible();
  await expect(homeMonthCard).toHaveClass(/compact/);
  await expect(homeMonthCard.locator(".eyebrow")).toHaveText("JOGO DO MÊS");
  await expect(homeMonthCard.locator(".month-content h2")).toHaveText(homeCycle!.title);
  await expect(homeMonthCard).toContainText(homeCycle!.platform);
  await expect(homeMonthCard).toContainText(String(homeCycle!.year));
  await expect(homeMonthCard.locator(".month-content a.button")).toHaveAttribute("href", "#/ciclo/" + homeCycle!.id);
  expect(await page.evaluate(() => {
    const card = document.querySelector(".month-card"), post = document.querySelector("article.post");
    return Boolean(card && post && card.compareDocumentPosition(post) & Node.DOCUMENT_POSITION_FOLLOWING);
  })).toBeTruthy();
  await expect(page.locator(".month-card footer")).toHaveCount(0);
  await expect(page.locator(".poll-card, .meeting-card, .composer-prompt, .home-highlights, .right-sidebar")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  const quickActionTrigger = page.getByRole("button", { name: "Criar", exact: true });
  const openComposer = async () => {
    if (testInfo.project.name.includes("webkit")) await quickActionTrigger.evaluate((button) => (button as HTMLButtonElement).click());
    else await quickActionTrigger.click();
    await page.getByRole("button", { name: /Publicar no feed/ }).click();
  };
  if (testInfo.project.name.includes("webkit"))
    await quickActionTrigger.evaluate((button) => (button as HTMLButtonElement).click());
  else await quickActionTrigger.click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Criar no clube" })).toBeVisible();
  await page.screenshot({ path: screenshots + "/quick-actions-390.png", fullPage: true });
  const createSheet = page.getByRole("dialog", { name: "Criar no clube" });
  await expect(createSheet.locator(".quick-action")).toHaveCount(3);
  await expect(createSheet.getByText("Registrar jogo")).toHaveCount(0);
  const actionRows = await createSheet.locator(".quick-action").evaluateAll((rows) => rows.map((row) => {
    const box = row.getBoundingClientRect(), copy = row.querySelector("span")!.getBoundingClientRect();
    return [box.height, copy.x - box.x, getComputedStyle(row).textAlign];
  }));
  const heights = actionRows.map(([height]) => height as number), copyOffsets = actionRows.map(([, offset]) => offset as number);
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(2);
  expect(Math.max(...copyOffsets) - Math.min(...copyOffsets)).toBeLessThanOrEqual(1);
  expect(actionRows.every(([, , alignment]) => alignment === actionRows[0][2])).toBeTruthy();
  await createSheet.getByRole("button", { name: "Fechar" }).click();
  await expect(createSheet).toHaveCount(0);
  await quickActionTrigger.evaluate((button) => (button as HTMLButtonElement).click());
  const handle = (await createSheet.locator(".modal-swipe-header h2").boundingBox())!;
  await page.mouse.move(handle.x + 4, handle.y + 4);
  await page.mouse.down();
  await page.mouse.move(handle.x + 4, handle.y + 68, { steps: 5 });
  await page.mouse.up();
  await expect(createSheet).toHaveCount(0);
  await quickActionTrigger.evaluate((button) => (button as HTMLButtonElement).click());
  await expect(createSheet).toBeVisible();
  await page.mouse.click(20, 60);
  await expect(createSheet).toHaveCount(0);
  await quickActionTrigger.evaluate((button) => (button as HTMLButtonElement).click());
  await expect(page.getByRole("link", { name: /Criar desafio/ })).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "Fechar" }).click();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/#/clube");
  await expect(page.getByRole("heading", { name: "Clube", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Integrantes", exact: true })).toBeVisible();
  await page.goto("/#/");
  await page.setViewportSize({ width: 390, height: 844 });
  await openComposer();
  await page.getByLabel("O que você anda jogando?").fill("Rascunho local que deve permanecer.");
  await page.getByRole("dialog").getByRole("button", { name: "Fechar" }).click();
  await openComposer();
  await expect(page.getByLabel("O que você anda jogando?")).toHaveValue("Rascunho local que deve permanecer.");
  await page.getByLabel("O que você anda jogando?").fill("Rascunho local para descartar.");
  await page.getByRole("button", { name: "Descartar rascunho" }).click();
  await expect(page.getByRole("dialog").last().getByRole("heading", { name: "Descartar rascunho?" })).toBeVisible();
  await page.getByRole("dialog").last().getByRole("button", { name: "Descartar", exact: true }).click();
  await quickActionTrigger.click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Compartilhar foto/ }).click();
  await (await chooser).setFiles(["tests/fixtures/gameplay.png", "tests/fixtures/photo.jpg"]);
  await expect(page.getByAltText("Prévia 2")).toBeVisible();
  await page.getByLabel("O que você anda jogando?").fill("O melhor da partida é ter uma história para compartilhar.");
  await page
    .getByRole("button", { name: "Publicar", exact: true })
    .last()
    .click();
  await expect(
    page.locator("article.post:visible").getByText(
      "O melhor da partida é ter uma história para compartilhar.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.locator("article.post time").first()).toHaveAttribute("aria-label", /\d{4}/);
  await sample("publicar");
  await page
    .locator("article.post:visible")
    .first()
    .getByRole("button", { name: /Curtidas/ })
    .click();
  await expect(
    page
      .locator("article.post:visible")
      .first()
      .getByRole("button", { name: /Curtidas/ }),
  ).toContainText("1");
  await sample("curtir");
  await page.reload();
  await expect(page.locator("article.post:visible").first().getByRole("button", {name: /Curtidas/})).toHaveAttribute("aria-pressed", "true");
  await sample("reabrir home");
  const socialPost = page.locator("article.post:visible").filter({ hasText: "O melhor da partida é ter uma história para compartilhar." }).first();
  await expect(socialPost.locator(".post-footer .reaction-picker")).toHaveCount(0);
  await socialPost.getByRole("button", { name: "Salvar publicação", exact: true }).click();
  await expect(socialPost.getByRole("button", { name: "Remover dos salvos", exact: true })).toHaveAttribute("aria-pressed", "true");
  await socialPost.screenshot({ path: screenshots + "/social-post-390.png", animations: "disabled" });
  await page.goto("/#/salvos");
  await expect(page.getByRole("heading", { name: "Publicações salvas" })).toBeVisible();
  await expect(page.getByText("O melhor da partida é ter uma história para compartilhar.", { exact: true }).filter({ visible: true })).toBeVisible();
  await page.goto("/#/");
  await expect(page.locator("article.post:visible").first().locator("img[src^='/api/images/']")).toHaveCount(2);
  await page
    .locator("article.post:visible")
    .first()
    .getByRole("button", { name: /Comentários/ })
    .click();
  await sample("abrir comentários");
  await page.getByLabel("Seu comentário").fill("Bora jogar juntos!");
  await page.getByRole("button", { name: "Comentar", exact: true }).click();
  await expect(
    page.getByText("Bora jogar juntos!", { exact: true }),
  ).toBeVisible();
  await sample("comentar");
  const rootComment = page.locator(".comment").filter({ hasText: "Bora jogar juntos!" }).first();
  await rootComment.getByRole("button", { name: "Responder" }).click();
  await page.getByLabel("Seu comentário").fill("Resposta em conversa.");
  await page.locator(".comments form").getByRole("button", { name: "Responder", exact: true }).click();
  await expect(page.getByText("Resposta em conversa.", { exact: true })).toBeVisible();
  await expect(page.locator(".comment-reply")).toContainText("Resposta em conversa.");
  await page.locator(".comments").screenshot({ path: screenshots + "/social-comments-390.png", animations: "disabled" });
  await page.locator(".comments-heading").getByRole("button", { name: "Fechar comentários" }).click();
  await page.getByRole("button", { name: "Ampliar foto 1" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.evaluate(() => window.scrollTo({ top: 220, behavior: "instant" }));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(220);
  const homeScroll = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => { location.hash = "/clube"; });
  await expect(page.getByRole("heading", { name: "Clube", exact: true })).toBeVisible();
  await page.evaluate(() => { location.hash = "/"; });
  await expect(page.locator(".post").first()).toBeVisible();
  await expect.poll(() => page.evaluate((saved) => Math.abs(window.scrollY - saved), homeScroll), { timeout: 15000 }).toBeLessThanOrEqual(40);
  await page.goto("/#/ciclo/1");
  await page.getByRole("group", { name: "Seu progresso" }).getByRole("button", { name: "Experimentei", exact: true }).click();
  await expect(
    page.getByText("Experimentei", { exact: true }).last(),
  ).toBeVisible();
  await sample("atualizar participação");
  await page.goto("/#/");
  await expect(page.locator(".month-progress")).toContainText("Experimentei");
  await page.goto("/#/jogos/votacoes");
  await sample("navegar para votação");
  await page.getByRole("button", { name: "Votar neste jogo" }).click();
  await expect(
    page.getByRole("button", { name: "Voto enviado" }),
  ).toBeVisible();
  await sample("votar");
  await page.reload();
  await expect(page.getByRole("button", { name: "Voto enviado" })).toBeVisible();
  await dismissCelebrations();
  const messageClose = page.getByRole("button", { name: "Fechar mensagem", exact: true });
  if (await messageClose.isVisible()) await messageClose.click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => Object.defineProperty(window, "IntersectionObserver", { configurable: true, value: undefined }));
  await page.goto("/#/jogos");
  await expect(page.getByRole("heading", { name: "Encontre um jogo" })).toBeVisible();
  await expect(page.locator(".game-card-copy").filter({ hasText: "Jogo retrô fictício" })).toBeVisible();
  await page.screenshot({ path: screenshots + "/explore-390.png", fullPage: true });
  await page.getByRole("button", { name: /Filtros/ }).click();
  await page.screenshot({ path: screenshots + "/filters-390.png", fullPage: true });
  const filterDialog = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Filtrar jogos" }) });
  await expect(filterDialog).toHaveClass(/filter-dialog/);
  await filterDialog.getByLabel("Super Nintendo", { exact: true }).check();
  await filterDialog.getByText("Gêneros", { exact: true }).click();
  await filterDialog.getByLabel("RPG", { exact: true }).check();
  await filterDialog.getByText("Temas", { exact: true }).click();
  await filterDialog.getByLabel("Terror", { exact: true }).check();
  await filterDialog.getByLabel("Década").selectOption("1990");
  await filterDialog.getByRole("button", { name: "Ver jogos" }).click();
  await expect.poll(() => browseRequests.some((value) => {
    const url = new URL(value);
    return url.searchParams.get("platforms") === "19" && url.searchParams.get("genres") === "12" && url.searchParams.get("themes") === "19" && url.searchParams.get("decade") === "1990";
  })).toBeTruthy();
  await page.screenshot({ path: screenshots + "/explore-filtered-390.png", fullPage: true });
  const searchInput = page.getByLabel("Buscar jogos");
  for (const control of [searchInput, page.locator(".explorer-sort select")]) {
    expect(await control.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
  }
  await searchInput.fill("Jogo retrô");
  await expect.poll(() => browseRequests.some((value) => new URL(value).searchParams.get("q") === "Jogo retrô")).toBeTruthy();
  await expect(page.locator(".game-card-copy").filter({ hasText: "Jogo retrô fictício" })).toBeVisible();
  await page.screenshot({ path: screenshots + "/explore-search-390.png", fullPage: true });
  await searchInput.fill("nada encontrado");
  await expect(page.getByText("Nenhum jogo encontrado com esta busca e estes filtros.")).toBeVisible();
  await page.screenshot({ path: screenshots + "/explore-empty-390.png", fullPage: true });
  await searchInput.fill("");
  await expect(page.locator(".game-card-copy").filter({ hasText: "Jogo retrô fictício" })).toBeVisible();
  // Earlier real API actions can enqueue rewards during the catalog flow.
  // Drain them before testing pagination taps.
  await dismissCelebrations();
  const loadMore = page.getByRole("button", { name: "Carregar mais jogos" });
  await loadMore.evaluate((button) => button.scrollIntoView({ block: "center", behavior: "instant" }));
  await loadMore.click();
  await expect(page.locator(".game-card-copy").filter({ hasText: "Outro jogo" })).toBeVisible();
  await expect.poll(() => browseRequests.some((value) => new URL(value).searchParams.get("offset") === "24")).toBeTruthy();
  await page.locator(".game-card-copy").filter({ hasText: "Jogo retrô fictício" }).click();
  await expect(page.getByRole("heading", { name: "Jogo retrô fictício", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("clube-igdb-public", 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      return await new Promise<{ hasDetail: boolean; leaks: boolean }>((resolve, reject) => {
        const req = db.transaction("entries").objectStore("entries").getAll();
        req.onsuccess = () => resolve({
          hasDetail: req.result.some((row) => row.key === "detail:1970"),
          leaks: req.result.some((row) => /"personal"|"myReview"|"experiences"/.test(JSON.stringify(row.value))),
        });
        req.onerror = () => reject(req.error);
      });
    } finally { db.close(); }
  })).toEqual({ hasDetail: true, leaks: false });
  await context.setOffline(true);
  await expect(page.getByText("Sem conexão · ficha da IGDB armazenada.")).toBeVisible();
  await page.getByRole("link", { name: "Explorar jogos" }).click();
  await expect(page.locator(".game-card-copy").filter({ hasText: "Outro jogo" })).toBeVisible();
  await page.locator(".game-card-copy").filter({ hasText: "Jogo retrô fictício" }).click();
  await expect(page.getByRole("heading", { name: "Jogo retrô fictício", exact: true })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("link", { name: "Explorar jogos" }).click();
  await expect(page.locator(".game-card-copy").filter({ hasText: "Outro jogo" })).toBeVisible();
  await page.locator(".game-card-copy").filter({ hasText: "Jogo retrô fictício" }).click();
  await page.screenshot({ path: screenshots + "/game-detail-390.png", fullPage: true });
  await page.getByRole("combobox", { name: "Seu progresso pessoal" }).selectOption("finished");
  await expect(page.getByRole("combobox", { name: "Seu progresso pessoal" })).toHaveValue("finished");
  await page.getByRole("button", { name: "Salvar em Quero jogar" }).click();
  await expect(page.getByRole("button", { name: "Salvar em Quero jogar" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Favoritar jogo" }).click();
  await expect(page.getByRole("button", { name: "Favoritar jogo" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Avaliar com 4 estrelas" }).click();
  await expect(page.getByRole("button", { name: "Avaliar com 4 estrelas" })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: screenshots + "/game-rating-390.png", fullPage: true });
  await page.getByText("Capturas de tela ·", { exact: false }).click();
  await page.getByRole("button", { name: "Ampliar captura 1" }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Captura 1 de 2" })).toBeVisible();
  await page.screenshot({ path: screenshots + "/game-gallery-390.png", fullPage: true });
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Captura 2 de 2" })).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.getByRole("button", { name: "Compartilhar jogo", exact: true }).click();
  const shareMenu = page.getByRole("dialog", { name: "Compartilhar jogo" });
  await expect(shareMenu.getByRole("button", { name: "Copiar link" })).toBeVisible();
  await shareMenu.getByRole("button", { name: "Publicar no feed" }).click();
  await expect(page.getByRole("dialog", { name: "Nova publicação" }).getByText("Jogo retrô fictício", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).last().click();
  await page.getByRole("button", { name: "Escrever resenha" }).click();
  await page.getByLabel("Sua resenha").fill("Uma aventura que vale a viagem.");
  await page.getByRole("button", { name: "5 de 5 na resenha", exact: true }).click();
  await page.getByRole("button", { name: "Publicar resenha" }).click();
  await expect(page.getByText("Uma aventura que vale a viagem.", { exact: true })).toBeVisible();
  await page.screenshot({ path: screenshots + "/game-reviews-390.png", fullPage: true });
  await page.goto("/#/jogos/explorar");
  await expect(page.getByRole("heading", { name: "Encontre um jogo" })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: screenshots + "/explore-320.png", fullPage: true });
  for (const width of [360, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width >= 768 ? 1000 : 844 });
    await expect(page.locator(".game-card-copy").filter({ hasText: "Jogo retrô fictício" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: screenshots + "/explore-" + width + ".png", fullPage: true });
  }
  await page.goto("/#/encontro/" + meeting.id);
  await page.getByRole("button", { name: "Vou", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Vou", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Adicionar contribuição" }).click();
  await page.getByLabel("Sua contribuição").fill("Suco e controles");
  await page.getByRole("button", { name: "Vou levar", exact: true }).click();
  await expect(
    page.getByText("Suco e controles", { exact: true }),
  ).toBeVisible();
  const me = await page.evaluate(
    async () => await (await fetch("/api/me")).json(),
  );
  await page.goto("/#/perfil/" + me.id);
  await expect(page.getByRole("heading", { name: "Alex do Clube" })).toBeVisible();
  await expect(page.locator(".profile-card .profile-stat")).toHaveCount(3);
  await expect(page.locator(".profile-card .profile-cover")).toHaveCount(0);
  await expect(page.locator(".profile-avatar-button")).toBeVisible();
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width >= 768 ? 960 : 844 });
    await expect(page.locator(".profile-card .profile-stat")).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.locator(".profile-card").screenshot({ path: screenshots + "/profile-card-" + width + ".png", animations: "disabled" });
    if (width === 390) {
      await expect(page.getByRole("button", {name: "Acervo", exact: true})).toBeVisible();
      await page.screenshot({ path: screenshots + "/profile-full-390.png", fullPage: true });
    }
  }
  const originalProfileCopy = await page.evaluate(() => {
    const title = document.querySelector(".profile-identity-copy h1")!, bio = document.querySelector(".profile-bio")!;
    const copy = { title: title.textContent ?? "", bio: bio.textContent ?? "" };
    title.textContent = "Um nome de jogador comprido que precisa quebrar em várias linhas";
    bio.textContent = "Uma biografia mais longa continua legível, ocupa o espaço necessário e não deve empurrar os botões para fora do card em telas estreitas.";
    return copy;
  });
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  const longTitleBox = await page.locator(".profile-identity-copy h1").boundingBox(),
    longBioBox = await page.locator(".profile-bio").boundingBox();
  expect(longTitleBox && longBioBox && longBioBox.y >= longTitleBox.y + longTitleBox.height - 1).toBeTruthy();
  await page.evaluate((copy) => {
    document.querySelector(".profile-identity-copy h1")!.textContent = copy.title;
    document.querySelector(".profile-bio")!.textContent = copy.bio;
  }, originalProfileCopy);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".profile-avatar-button").click();
  const avatarStudio = page.getByRole("region", { name: "Estúdio de avatar" });
  await expect(avatarStudio).toBeVisible();
  await avatarStudio.getByRole("button", { name: "Voltar", exact: true }).click();
  const saveApp = page.getByRole("button", { name: "Salvar app", exact: true });
  if (testInfo.project.name === "mobile-webkit") {
    await page.getByRole("button", {name: "Configurações do perfil"}).click();
    await saveApp.click();
    const instructions = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Salvar app" }) });
    await expect(instructions.getByText("Adicionar à Tela de Início")).toBeVisible();
    await instructions.getByRole("button", { name: "Fechar", exact: true }).click();
  } else {
    await expect(saveApp).toHaveCount(0);
  }
  await page
    .getByRole("button", { name: "Editar perfil", exact: true })
    .click();
  await page.getByLabel("Nickname", { exact: true }).fill("alex-retro");
  await page
    .getByLabel("Biografia", { exact: true })
    .fill("Jogando desde os 16 bits.");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(
    page.getByText("Jogando desde os 16 bits.", { exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 844 });
  await page.reload();
  await page.getByRole("button", { name: "Abrir editor de personagem", exact: true }).click();
  const editor = page.getByRole("region", { name: "Estúdio de avatar" });
  const preview = editor.locator(".studio-stage canvas");
  await expect(preview).toBeVisible();
  const frame = () => preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  await expect(preview).toHaveClass(/studio-moving/);
  await editor.getByRole("button", { name: "Opções", exact: true }).click();
  await editor.getByRole("button", { name: "Pausar animações", exact: true }).click();
  await editor.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(preview).not.toHaveClass(/studio-moving/);
  const before = await frame();
  const choose = (name: string) => editor.getByRole("button", { name, exact: true });
  await choose("Cabelo").click();
  await choose("Cacheado").click();
  await expect.poll(frame).not.toBe(before);
  await choose("Desfazer").click();
  await expect.poll(frame).toBe(before);
  await choose("Refazer").click();
  await expect.poll(frame).not.toBe(before);
  await choose("Opções").click();
  await choose("Restaurar").click();
  await expect.poll(frame).toBe(before);
  await choose("Extras").click();
  await choose("Boné").click();
  await expect.poll(frame).not.toBe(before);
  await choose("Desfazer").click();
  await expect.poll(frame).toBe(before);
  await choose("Roupas").click();
  await choose("Jaleco").click();
  await expect(choose("Jaleco")).toHaveAttribute("aria-pressed", "true");
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await page.getByRole("button", { name: "Abrir editor de personagem", exact: true }).click();
  await choose("Roupas").click();
  await expect(choose("Jaleco")).toHaveAttribute("aria-pressed", "true");

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await editor.screenshot({ path: screenshots + "/avatar-studio-320.png", animations: "disabled" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await editor.screenshot({ path: screenshots + "/avatar-studio-1280.png", animations: "disabled" });
  await choose("Salvar").click();
  await expect(page.getByRole("button", { name: "Abrir editor de personagem", exact: true })).toBeVisible();
  await expect(page.locator(".profile-avatar-button canvas")).toHaveAttribute("width", "96");
  const settingsButton = page.getByRole("button", { name: "Configurações do perfil" });
  const identity = page.locator(".profile-identity");
  const gear = await settingsButton.boundingBox(), identityBox = await identity.boundingBox();
  expect(gear).not.toBeNull();
  expect(identityBox).not.toBeNull();
  expect(Math.abs(gear!.y - identityBox!.y)).toBeLessThan(5);
  expect(Math.abs(gear!.x + gear!.width - identityBox!.x - identityBox!.width)).toBeLessThan(5);
  const sections = page.getByRole("group", { name: "Seções do perfil" });
  await expect(sections.getByRole("button")).toHaveCount(5);
  await expect(sections.locator("button svg")).toHaveCount(5);
  await expect(sections.locator("button span")).toHaveText(["Publicações", "Histórico", "Salvos", "Acervo", "Jornada"]);
  await page.getByRole("button", { name: "Como ganhar XP?" }).click();
  await expect(page.getByRole("dialog", { name: "Como ganhar XP?" })).toContainText("Recompensas no seu nível");
  await page.getByRole("dialog", { name: "Como ganhar XP?" }).getByRole("button", { name: "Fechar", exact: true }).click();

  await page.reload();
  await page.getByRole("button", { name: "Abrir editor de personagem", exact: true }).click();
  await choose("Roupas").click();
  await expect(choose("Jaleco")).toHaveAttribute("aria-pressed", "true");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await choose("Opções").click();
  await choose("Ativar animações").click();
  await choose("Fechar").click();
  await expect(preview).not.toHaveClass(/studio-moving/);
  await choose("Voltar").click();
  await expect(page.locator(".profile-avatar-button canvas")).not.toHaveClass(/character-moving/);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator(".profile-avatar-button canvas")).toHaveClass(/character-moving/);
  await page.setViewportSize({ width: 390, height: 844 });
  const toastClose = page.getByRole("button", { name: "Fechar mensagem", exact: true });
  if (await toastClose.isVisible()) await toastClose.click();
  const profileAchievements = page.getByRole("region", { name: "Conquistas" });
  await expect(profileAchievements).toBeVisible();
  await expect(profileAchievements.locator(".achievement-icon img").first()).toHaveAttribute("src", "/assets/achievements/character-1.png");
  await page.locator(".profile-card").screenshot({ path: screenshots + "/achievement-profile-390.png", animations: "disabled" });
  await page.getByRole("button", { name: "Minha jornada", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Suas conquistas" })).toBeVisible();
  const gallery = page.locator(".achievement-gallery");
  const identityBadge = gallery.getByRole("button", { name: /Identidade desbloqueada/ });
  const identitySprite = identityBadge.locator(".achievement-icon img");
  await expect(identitySprite).toHaveAttribute("src", "/assets/achievements/character-1.png");
  await expect(identitySprite).toHaveJSProperty("naturalWidth", 128);
  const lockedBadge = gallery.getByRole("button", { name: /Lenda retrô/ });
  await expect(lockedBadge.locator(".achievement-icon.is-locked img")).toHaveAttribute("src", "/assets/achievements/finished-100.png");
  await identityBadge.click();
  const achievementDialog = page.getByRole("dialog");
  await expect(achievementDialog.getByText(/Desbloqueada em/)).toBeVisible();
  await achievementDialog.getByRole("button", { name: "Destacar no perfil", exact: true }).click();
  await achievementDialog.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(profileAchievements.getByRole("button", { name: /Identidade desbloqueada/ })).toBeVisible();
  await expect(page.getByText(/1 de 3 em destaque/)).toBeVisible();
  const achievementFilters = page.locator(".journey-filters");
  await achievementFilters.locator("select").nth(1).selectOption("rare");
  await achievementFilters.locator("select").nth(2).selectOption("earned");
  await expect(gallery.getByRole("button")).toHaveCount(0);
  await achievementFilters.locator("select").nth(2).selectOption("all");
  await achievementFilters.locator("select").nth(1).selectOption("all");
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await page.locator(".card").filter({ has: page.getByRole("heading", { name: "Suas conquistas" }) })
    .screenshot({ path: screenshots + "/achievement-collection-390.png", animations: "disabled" });
  await expect(page.getByRole("button", { name: "Missões", exact: true })).toHaveCount(0);
  await expect(page.locator(".journey-item")).toHaveCount(0);
  await page.getByRole("button", { name: "Histórico de XP", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Histórico recente" })).toBeVisible();
  await expect(page.getByText(/\+\d+ XP/).first()).toBeVisible();
  await page.goto("/#/introducao");
  await expect(page.getByRole("heading", { name: "Identidade" })).toBeVisible();
  await page.getByRole("textbox", { name: "Nickname" }).fill("retomado");
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Preferências de jogos" })).toBeVisible();
  await page.getByRole("link", { name: "Continuar mais tarde" }).click();
  await page.goto("/#/configuracoes");
  await expect(page.locator(".theme-entry")).toBeVisible();
  await page.screenshot({ path: screenshots + "/configuracoes-390.png", fullPage: true });
  await page.getByRole("link", { name: "Introdução ao clube" }).click();
  await expect(page.getByRole("heading", { name: "Preferências de jogos" })).toBeVisible();
  await page.getByRole("button", { name: "Voltar", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Nickname" })).toHaveValue("retomado");
  for (const removed of ["diario", "retrospectiva"]) {
    await page.goto("/#/" + removed);
    await expect(page.getByRole("link", { name: "Voltar ao início" })).toBeVisible();
  }
  await page.goto("/#/listas");
  await page.getByRole("button", { name: "Nova lista" }).click();
  await page.getByRole("textbox", { name: "Nome da lista" }).fill("Lista do fim de semana");
  await page.getByRole("button", { name: "Salvar lista", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Lista do fim de semana" })).toBeVisible();
  const localGameSelector = page.getByRole("combobox", { name: "Jogo do clube", exact: true });
  await expect(localGameSelector.locator("option")).not.toHaveCount(1);
  await localGameSelector.selectOption({ index: 1 });
  await page.getByRole("button", { name: "Adicionar jogo do clube" }).click();
  await expect(page.getByRole("button", { name: /^Remover / })).toHaveCount(1);
  await page.goto("/#/jogos/recomendacoes");
  await expect(page.getByRole("heading", { name: "Para jogar em seguida" })).toBeVisible();
  await expect(page.locator("main [role=alert]")).toHaveCount(0);
  await page.goto("/#/desafios");
  await expect(page.getByRole("link", { name: "Voltar ao início" })).toBeVisible();
  await page.goto("/#/memorias");
  await page.locator(".memory-tile").first().click();
  await expect(page.getByRole("dialog").locator(".memory-full")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Fechar", exact: true }).click();
  await page.goto("/#/calendario");
  await expect(page.getByRole("heading", { name: "Calendário gamer" })).toBeVisible();
  await expect(page.locator(".calendar-day")).not.toHaveCount(0);
  await page.goto("/#/admin");
  await expect(page.getByRole("heading", { name: "Integrantes" })).toBeVisible();
  await page.screenshot({ path: screenshots + "/admin-390.png", fullPage: true });
  await page.getByRole("button", { name: "Recursos", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Recursos do clube", exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Web Push", exact: true })).toBeChecked();
  await page.goto("/");
  mkdirSync(screenshots, { recursive: true });
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width >= 768 ? 1000 : 844 });
    await page.evaluate(() => document.fonts.ready);
    await expect(
      page.getByRole("button", { name: "Criar", exact: true }),
    ).toBeVisible();
    const monthCard = page.locator(".month-card").first();
    await expect(monthCard).toBeVisible();
    await expect(monthCard).toHaveClass(/compact/);
    expect(await page.evaluate(() => {
      const card = document.querySelector(".month-card"), post = document.querySelector("article.post");
      return Boolean(card && post && card.compareDocumentPosition(post) & Node.DOCUMENT_POSITION_FOLLOWING);
    })).toBeTruthy();
    await expect(page.locator(".poll-card, .meeting-card, .composer-prompt, .right-sidebar")).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await expect(
      page.getByText(
        "O melhor da partida é ter uma história para compartilhar.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(page.locator(".skeleton")).toHaveCount(0);
    await page.screenshot({
      path: screenshots + "/home-" + width + ".png",
      fullPage: true,
    });
  }
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width >= 768 ? 1000 : 844 });
    await page.goto("/#/clube");
    await expect(page.getByRole("heading", { name: "Clube", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Encontro do mês" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Próximo jogo" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Integrantes" })).toBeVisible();
    if (width === 320) {
      await page.goto("/#/ciclo/" + homeCycle!.id);
      await expect(page.locator(".game-detail h1")).toHaveText(homeCycle!.title);
      await expect(page.getByLabel("Seu progresso")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      await page.goto("/#/clube");
      await expect(page.getByRole("heading", { name: "Encontro do mês" })).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: screenshots + "/clube-" + width + ".png", fullPage: true });
    await page.goto("/#/notificacoes");
    await expect(page.getByRole("heading", { name: "Novidades do clube" })).toBeVisible();
    await expect(page.locator(".notice-time").first()).toBeVisible();
    for (const category of ["Interações", "Conquistas", "Clube", "Todas"])
      await page.getByRole("button", { name: category, exact: true }).click();
    if (width === 320) {
      const result = await api<{ changes: number }>("/notifications/read-all", {}, "PUT");
      expect(result.changes).toBeGreaterThanOrEqual(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: screenshots + "/notificacoes-" + width + ".png", fullPage: true });
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/#/clube");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: screenshots + "/clube-landscape-844.png", fullPage: true });
  await page.goto("/#/notificacoes");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: screenshots + "/notificacoes-landscape-844.png", fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/encontro/" + meeting.id);
  await expect(
    page.getByRole("heading", { name: "Uma noite de jogos", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: screenshots + "/encontro-390.png",
    fullPage: true,
  });
  const currentMemberId = await page.evaluate(async () => (await (await fetch("/api/me")).json()).id as string);
  chronoPreviewEnabled = true;
  const consoleThemes = [
    { id: "snes", name: "Super Nintendo", year: "1990" },
    { id: "playstation", name: "PlayStation", year: "1994" },
    { id: "gameboy", name: "Game Boy", year: "1989" },
    { id: "gameboy-color", name: "Game Boy Color", year: "1998" },
    { id: "megadrive", name: "Mega Drive", year: "1988" },
  ];
  await page.goto("/#/perfil/" + currentMemberId);
  if (!await page.locator(".theme-entry").isVisible()) await page.getByRole("button", { name: "Configurações do perfil" }).click();
  await expect(page.locator(".theme-entry")).toBeVisible();
  await page.locator(".theme-entry").click();
  await expect(page.getByRole("heading", { name: "Escolha seu tema" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Escolha seu tema" })).toBeVisible();
  for (const theme of consoleThemes) {
    await page.goto("/#/perfil/" + currentMemberId + "/temas");
    await expect(page.getByRole("heading", { name: "Escolha seu tema" })).toBeVisible();
    const card = page.getByRole("button", { name: new RegExp(theme.name + ", " + theme.year) });
    requests = [];
    await card.click();
    await expect(page.locator("html")).toHaveAttribute("data-console-theme", theme.id);
    // The independent celebration timer can fire while a theme is being previewed.
    expect(requests.filter(request => request !== "GET /api/celebrations")).toEqual([]);
    if (theme.id === "snes") {
      await page.getByRole("button", { name: "Automático", exact: true }).click();
      await page.emulateMedia({ colorScheme: "dark" });
      await expect(page.locator("html")).toHaveAttribute("data-appearance-mode", "dark");
      await page.emulateMedia({ colorScheme: "light" });
      await expect(page.locator("html")).toHaveAttribute("data-appearance-mode", "light");
      await page.getByRole("button", { name: "Claro", exact: true }).click();
    }
    for (const [mode, label] of [["dark", "Escuro"], ["light", "Claro"]]) {
      await page.getByRole("button", { name: label, exact: true }).click();
      await expect(page.locator("html")).toHaveAttribute("data-appearance-mode", mode);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      await page.screenshot({ path: screenshots + "/theme-" + theme.id + "-" + mode + "-preview.png" });
    }
    await page.getByRole("button", { name: "Aplicar tema" }).click();
    await expect(page.getByRole("button", { name: "✓ Tema aplicado" })).toBeVisible();
    expect(requests.filter((request) => request.includes("/api/posts"))).toEqual([]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: screenshots + "/theme-" + theme.id + "-selector.png", fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));

    await page.goto("/#/");
    await expect(page.locator(".post").first()).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-appearance-mode", "light");
    await expect(page.locator(".month-card .month-content h2")).toHaveText("Chrono Trigger");
    await expect(page.locator(".month-card .month-content")).toContainText("Super Nintendo");
    await expect(page.locator(".month-card .month-content")).toContainText("1995");
    await expect(page.locator(".month-progress")).toContainText("Jogando · Avaliação 5/5");
    const chronoImage = page.locator(".month-card .game-cover img");
    await expect(chronoImage).toHaveAttribute("src", chronoCover);
    await expect.poll(() => chronoImage.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator(".month-progress")).toHaveCSS(
      "color",
      await page.locator(".post small").first().evaluate((element) => getComputedStyle(element).color),
    );
    await page.screenshot({ path: screenshots + "/theme-" + theme.id + "-feed.png" });

    await page.goto("/#/perfil/" + currentMemberId);
    await page.getByRole("button", { name: "Configurações do perfil" }).click();
    await expect(page.locator(".theme-entry")).toBeVisible();
    await page.screenshot({ path: screenshots + "/theme-" + theme.id + "-profile.png" });
    await page.getByRole("dialog", { name: "Configurações do perfil" }).getByRole("button", { name: /personagem/i }).click();
    await expect(page.getByRole("heading", { name: "Meu personagem" })).toBeVisible();
    await page.screenshot({ path: screenshots + "/theme-" + theme.id + "-avatar-studio.png" });
    await page.getByRole("button", { name: "Voltar", exact: true }).click();

    await page.goto("/#/perfil/" + currentMemberId + "/jornada");
    await expect(page.getByRole("heading", { name: "Suas conquistas" })).toBeVisible();
    await page.screenshot({ path: screenshots + "/theme-" + theme.id + "-achievements.png" });
    await page.goto("/#/jogos/explorar");
    await expect(page.getByRole("heading", { name: "Jogos", exact: true })).toBeVisible();
    await page.screenshot({ path: screenshots + "/theme-" + theme.id + "-games.png" });
    await page.goto("/#/clube");
    await expect(page.getByRole("heading", { name: "Encontro do mês" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Próximo jogo" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();

    await page.goto("/#/perfil/" + currentMemberId + "/temas");
    await page.getByRole("button", { name: "Escuro", exact: true }).click();
    await page.getByRole("button", { name: "Aplicar tema" }).click();
    await expect(page.getByRole("button", { name: "✓ Tema aplicado" })).toBeVisible();
    await page.goto("/#/perfil/" + currentMemberId);
    await page.getByRole("button", { name: "Configurações do perfil" }).click();
    await expect(page.locator(".theme-entry")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-appearance-mode", "dark");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: screenshots + "/theme-" + theme.id + "-profile-dark.png" });
    await page.goto("/#/");
    await expect(page.locator("html")).toHaveAttribute("data-console-theme", theme.id);
    await expect(page.locator("html")).toHaveAttribute("data-appearance-mode", "dark");
    await expect(page.locator(".month-card .month-content h2")).toHaveText("Chrono Trigger");
    await expect.poll(() => page.locator(".month-card .game-cover img").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await page.screenshot({ path: screenshots + "/theme-" + theme.id + "-feed-dark.png" });
  }

  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width >= 768 ? 900 : 844 });
    await page.goto("/#/perfil/" + currentMemberId + "/temas");
    await expect(page.getByRole("heading", { name: "Escolha seu tema" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: screenshots + "/theme-selector-" + width + ".png" });
  }
  await page.setViewportSize({ width: 390, height: 844 });

  const otherTab = await context.newPage();
  await otherTab.goto("/#/perfil/" + currentMemberId + "/temas");
  await expect(otherTab.getByRole("heading", { name: "Escolha seu tema" })).toBeVisible();
  await otherTab.getByRole("button", { name: /PlayStation, 1994/ }).click();
  await otherTab.getByRole("button", { name: "Aplicar tema" }).click();
  await expect(otherTab.locator("html")).toHaveAttribute("data-console-theme", "playstation");
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "playstation");
  await otherTab.close();

  await page.getByRole("button", { name: /Mega Drive/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "megadrive");
  await page.getByRole("link", { name: "Voltar ao perfil" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "playstation");

  await page.goto("/#/perfil/" + currentMemberId + "/temas");
  await expect(page.getByRole("heading", { name: "Escolha seu tema" })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("button", { name: /Game Boy, 1989/ }).click();
  await page.getByRole("button", { name: "Aplicar tema" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "gameboy");
  await expect.poll(() => page.evaluate((id) => localStorage.getItem("clube-appearance-pending:" + id), currentMemberId)).not.toBeNull();
  await context.setOffline(false);
  await expect.poll(() => page.evaluate((id) => localStorage.getItem("clube-appearance-pending:" + id), currentMemberId)).toBeNull();
  await expect.poll(async () => page.evaluate(async () => (await (await fetch("/api/appearance")).json()).consoleTheme)).toBe("gameboy");

  await page.goto("/#/configuracoes");
  await page.getByRole("checkbox", { name: "Reduzir movimento", exact: true }).check();
  await page.getByRole("button", { name: "Salvar aparência", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-reduced-motion", "true");
  await page.addInitScript(() => {
    const original = window.fetch.bind(window);
    Object.defineProperty(window, "__themeBeforeMe", { configurable: true, value: "" });
    window.fetch = (input, init) => {
      if (String(input) === "/api/me")
        Object.defineProperty(window, "__themeBeforeMe", { configurable: true, value: document.documentElement.dataset.consoleTheme ?? "" });
      return original(input, init);
    };
  });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "gameboy");
  expect(await page.evaluate(() => (window as Window & { __themeBeforeMe?: string }).__themeBeforeMe)).toBe("gameboy");
  const affinity = page.getByRole("checkbox", { name: "Participar de comparações com outros integrantes" });
  await expect(affinity).toHaveCount(0);
  await page
    .getByRole("button", { name: "Encerrar sessão neste dispositivo" })
    .click();
  await expect(
    page.getByRole("button", { name: "Entrar no clube", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("E-mail", { exact: true })
    .fill("marioserafim.da@gmail.com");
  await page
    .getByLabel("Senha", { exact: true })
    .fill("senha-local-e2e-123456!");
  await page
    .getByRole("button", { name: "Entrar no clube", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Criar", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  await page.goto("/#/configuracoes");
  await page
    .getByRole("button", { name: "Encerrar sessão neste dispositivo" })
    .click();
  await page.screenshot({
    path: screenshots + "/login-390.png",
    fullPage: true,
  });
  // O worker fica registrado durante o teste. A resposta offline deve ser pública e sem dados do feed.
  await page.evaluate(async () => {
    (window as unknown as { __enableServiceWorker: () => void }).__enableServiceWorker();
    await navigator.serviceWorker.register("/sw.js");
  });
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBeTruthy();
  expect(
    await page.evaluate(async () => !!(await caches.match("/offline"))),
  ).toBeTruthy();
  await context.setOffline(true);
  await page.goto("/").catch(() => {});
  await expect(page.getByText("A gente se encontra já.")).toBeVisible();
  await context.setOffline(false);
});
