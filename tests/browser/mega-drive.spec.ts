import { expect, test, type Locator } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { defaultAppearance } from "../../shared/appearance";

test.use({ serviceWorkers: "block" });

test("Mega Drive preserva o conteúdo e aplica o visual aprovado nas cinco áreas", async ({ page, baseURL }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const origin = new URL(baseURL!).origin;
  await page.route(url => url.origin !== origin, route => route.abort("blockedbyclient"));
  const headers = { Origin: origin };
  const register = await page.request.post("/api/register", {
    headers, maxRedirects: 0,
    data: { email: `mega-drive-${randomUUID()}@example.test`, name: "Lia Monteiro de Almeida e Sá", password: "senha-local-e2e-123456!" },
  });
  expect(register.ok()).toBeTruthy();
  const appearance = await page.request.put("/api/appearance", {
    headers, maxRedirects: 0,
    data: { ...defaultAppearance, consoleTheme: "megadrive" },
  });
  expect(appearance.ok()).toBeTruthy();
  const post = await page.request.post("/api/posts", {
    headers, maxRedirects: 0,
    data: { body: "Voltei pra fase 3 e finalmente passei sem perder vida.", spoiler: false, images: [] },
  });
  expect(post.ok()).toBeTruthy();
  await page.route("**/api/cycles/current", route => route.fulfill({ json: {
    id: 1, title: "Horizonte de Aço", platform: "Mega Drive", genre: "Aventura", year: 1994, details: "{}",
  } }));
  await page.goto("/");

  const root = page.locator("html");
  const nav = page.getByRole("navigation", { name: "Navegação principal móvel" });
  const selected = "rgb(255, 219, 99)";
  const home = nav.getByRole("link", { name: "Início" });
  const create = nav.getByRole("button", { name: "Criar" });
  const club = nav.getByRole("link", { name: "Clube" });
  const expectSymbol = async (button: Locator, symbol: string) => {
    await expect(button.locator("svg:visible")).toHaveCount(0);
    const before = await button.evaluate(element => {
      const style = getComputedStyle(element, "::before");
      return { image: style.backgroundImage, content: style.content };
    });
    expect(before.image).toContain(`md-profile/${symbol}.webp`);
    expect(before.content).toBe('""');
  };
  const checkDock = async () => {
    await expectSymbol(club, "club");
    const dock = (await nav.boundingBox())!;
    expect(dock.height).toBe(84);
    const deck = await nav.evaluate(element => {
      const style = getComputedStyle(element, "::before");
      return {
        content: style.content,
        image: style.backgroundImage,
        size: style.backgroundSize,
        position: style.backgroundPosition,
        pointerEvents: style.pointerEvents,
        height: parseFloat(style.height),
        top: parseFloat(style.top) + parseFloat(getComputedStyle(element).borderTopWidth),
      };
    });
    expect(deck.content).toBe('""');
    expect(deck.image).toContain("/md-profile/deck.webp");
    expect(deck.size).toMatch(/ 100%$/);
    expect(deck.position).toBe("50% 0%");
    expect(deck.pointerEvents).toBe("none");
    expect(deck.height).toBeGreaterThan(0);
    expect(deck.top).toBeGreaterThanOrEqual(0);
    const deckBottom = dock.y + deck.top + deck.height;
    const controls = nav.locator(":scope > :is(a, button)");
    await expect(controls).toHaveCount(5);
    for (const control of await controls.all()) {
      const label = control.locator("span").first();
      await expect(label).toBeVisible();
      const bounds = (await control.boundingBox())!;
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x).toBeGreaterThanOrEqual(dock.x);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(dock.x + dock.width);
      expect(bounds.y).toBeGreaterThanOrEqual(deckBottom);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(dock.y + dock.height);
      expect(await label.evaluate(element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const text = range.getBoundingClientRect();
        const target = element.parentElement!.getBoundingClientRect();
        return text.width > 0 && text.left >= target.left && text.right <= target.right;
      })).toBe(true);
    }
    await expect(nav.locator("[aria-current='page'] > span").first()).toHaveCSS("text-decoration-line", "underline");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  };
  const game = page.locator(".month-card.compact");
  const details = game.getByRole("link", { name: /Ver detalhes/ });
  const expectDetailsWithinFrame = async () => {
    await expect(details).toBeVisible();
    expect(await details.evaluate(link => {
      const card = link.closest(".month-card")!;
      const frame = card.getBoundingClientRect();
      const button = link.getBoundingClientRect();
      const frameBottom = frame.bottom - parseFloat(getComputedStyle(card, "::before").bottom);
      return button.left > frame.left && button.right < frame.right && button.bottom < frameBottom;
    })).toBe(true);
  };
  await expect(root).toHaveAttribute("data-console-theme", "megadrive");
  await expect(page.getByRole("heading", { name: "Início", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Feed do clube", level: 2 })).toBeVisible();
  await expect(game.getByRole("heading")).toHaveText("Horizonte de Aço");
  await expect(game.locator(".platform-media, .month-progress, .month-community")).toHaveCount(0);
  await expect(game.locator(":scope > .game-cover")).toHaveCount(1);
  await expect(page.locator(".home-route .post").first()).toContainText("finalmente passei");
  await expect(home).toHaveCSS("color", selected);
  await expectSymbol(home, "home");
  await expectSymbol(create, "plus");
  await checkDock();
  await page.evaluate(async () => {
    for (const file of ["deck.webp", "club.webp"]) {
      const image = new Image();
      image.src = "/design/console/md-profile/" + file;
      await image.decode();
    }
  });
  const header = page.locator(".topbar");
  await expect(header).toHaveCSS("background-image", /md-profile\/vent/);
  expect((await header.boundingBox())!.height).toBeGreaterThanOrEqual(64);
  await expect(header.locator(".brand-logo")).toHaveCSS("opacity", "1");
  expect(await header.evaluate(el => getComputedStyle(el, "::before").backgroundImage)).toContain("megadrive.png");
  expect(await game.evaluate(card => getComputedStyle(card, "::before").backgroundImage)).toContain("/design/mega-drive-grid.svg");
  expect(await game.evaluate(card => getComputedStyle(card, "::before").boxShadow)).toContain("rgb(40, 43, 52)");
  await expectDetailsWithinFrame();
  await page.screenshot({ path: testInfo.outputPath("mega-drive-inicio-escuro.png") });

  const games = nav.getByRole("link", { name: "Jogos" });
  await games.click();
  await expect(page.getByRole("heading", { name: "Jogos", exact: true })).toBeVisible();
  await expect(games).toHaveCSS("color", selected);
  await expectSymbol(games, "pad");

  await create.click();
  const actions = page.getByRole("dialog", { name: "Criar no clube" });
  await expect(create).toHaveAttribute("aria-expanded", "true");
  await actions.getByRole("button", { name: /Publicar no feed/ }).click();
  const composer = page.getByRole("dialog", { name: "Nova publicação" });
  await composer.getByRole("button", { name: "Continuar sem foto" }).click();
  await expect(composer.locator("textarea")).toHaveCSS("background-color", "rgb(10, 19, 40)");
  await composer.getByLabel("O que você anda jogando?").fill("Teste visual local.");
  await page.setViewportSize({ width: 320, height: 740 });
  const publish = await composer.getByRole("button", { name: "Publicar", exact: true }).boundingBox();
  const close = composer.getByRole("button", { name: "Fechar", exact: true });
  const closeBounds = await close.boundingBox();
  expect(publish!.x + publish!.width).toBeLessThan(closeBounds!.x);
  expect(closeBounds!.x + closeBounds!.width).toBeLessThanOrEqual(320);
  await close.click();

  await club.click();
  await expect(page.getByRole("region", { name: "Encontro do mês" })).toBeVisible();
  await expect(club).toHaveCSS("color", selected);
  await expectSymbol(club, "club");

  const profile = nav.getByRole("link", { name: "Perfil" });
  await profile.click();
  await expect(page.getByRole("heading", { name: "Lia Monteiro de Almeida e Sá" })).toBeVisible();
  await expect(page.locator(".credential-paper")).toHaveCSS("background-image", /linear-gradient/);
  await expect(profile).toHaveAttribute("aria-current", "page");
  await expect(profile).toHaveCSS("color", selected);
  await expect(page.locator(".credential-border")).toHaveCSS("background-image", /md-profile\/panel\.webp/);
  for (const [button, symbol] of [[home, "home"], [games, "pad"], [create, "plus"], [profile, "person"]] as const) {
    await expectSymbol(button, symbol);
  }
  await expect(page.getByRole("button", { name: "Opções do perfil" })).toBeVisible();
  await expectSymbol(page.getByRole("button", { name: "Mostrar QR" }), "code");
  await expect(page.getByRole("link", { name: "Histórico" })).toBeVisible();
  await expect(page.locator(".credential-achievements-label")).toBeVisible();
  const checkProfileLayout = async () => {
    await checkDock();
    const controls = page.locator(".profile-credential-controls button, .credential-help, .profile-section-tabs a, .profile-publication-tools a");
    for (const control of await controls.all()) {
      await expect(control).toBeVisible();
      const size = await control.evaluate(el => ({ width: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height, overflow: el.scrollWidth - el.clientWidth }));
      expect(size.width).toBeGreaterThanOrEqual(44);
      expect(size.height).toBeGreaterThanOrEqual(44);
      expect(size.overflow).toBeLessThanOrEqual(1);
    }
    const progress = page.locator(".credential-progress");
    await expect(progress).toBeVisible();
    expect(await progress.evaluate(el => {
      const identity = el.closest(".credential-identity")!;
      return Math.abs(identity.getBoundingClientRect().width - el.getBoundingClientRect().width);
    })).toBeLessThanOrEqual(1);
    const tabs = page.getByRole("navigation", { name: "Seções do perfil" });
    expect(await tabs.evaluate(el => {
      const positions = [...el.querySelectorAll("a")].map(link => Math.round(link.getBoundingClientRect().top));
      return positions.length === 3 && positions.every(position => position === positions[0]);
    })).toBe(true);
  };
  await checkProfileLayout();
  await page.screenshot({ path: testInfo.outputPath("mega-drive-perfil-320.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await checkProfileLayout();
  await page.screenshot({ path: testInfo.outputPath("mega-drive-perfil-390.png") });
  await page.getByRole("button", { name: "Mostrar QR" }).click();
  const credential = page.getByRole("dialog", { name: "Sua carteirinha" });
  await expect(credential).toBeVisible();
  await credential.getByRole("button", { name: "Fechar" }).click();

  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await expect(root).toHaveAttribute("data-appearance-mode", "light");
  await expect(page.locator(".workspace")).toHaveCSS("background-color", "rgb(231, 237, 249)");
  await page.setViewportSize({ width: 320, height: 740 });
  await checkProfileLayout();
  await page.screenshot({ path: testInfo.outputPath("mega-drive-perfil-claro-320.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await checkProfileLayout();
  await page.screenshot({ path: testInfo.outputPath("mega-drive-perfil-claro.png") });
  await page.locator(".profile-section-tabs").getByRole("link", { name: "Acervo" }).click();
  await expect(page.locator(".profile-credential-compact")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mostrar QR" })).toBeVisible();
  await expect(page.locator(".credential-progress")).toHaveCount(0);
  await page.locator(".profile-section-tabs").getByRole("link", { name: "Publicações" }).click();
  await expect(page.locator(".credential-progress")).toBeVisible();
  await expect(profile).toHaveCSS("color", selected);
  await expect(create).toHaveCSS("background-image", /rgb\(184, 0, 16\)/);
  await home.click();
  await expect(game.getByRole("heading")).toHaveText("Horizonte de Aço");
  await checkDock();
  await expectSymbol(home, "home");
  await expectDetailsWithinFrame();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("mega-drive-inicio-claro.png") });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectDetailsWithinFrame();
});
