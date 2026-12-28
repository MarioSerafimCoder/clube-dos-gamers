import { expect, test } from "@playwright/test";
import { defaultAppearance } from "../../shared/appearance";

test.use({ serviceWorkers: "block" });

test("Super Nintendo aplica os cinco frames às telas do clube", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  const headers = { Origin: "http://127.0.0.1:" + (process.env.CLUB_TEST_PORT ?? "8788") };
  const registration = await page.request.post("/api/register", {
    headers,
    data: { email: "snes@example.test", name: "Jogadora do Clube", password: "senha-local-e2e-123456!" },
  });
  expect(registration.ok()).toBeTruthy();
  await page.route("**/api/cycles/current", route => route.fulfill({ json: {
    id: 1, title: "Aventura 16 bits", platform: "Super Nintendo", genre: "RPG",
    year: 1995, month: "2018-04", details: "{}",
  } }));
  await page.route(url => url.pathname === "/api/catalog", route => route.fulfill({ json: { enabled: true, maxYear: 2006 } }));
  await page.route(url => url.pathname === "/api/catalog/filters", route => route.fulfill({ json: { platforms: [], genres: [], themes: [] } }));
  await page.route(url => url.pathname === "/api/catalog/explore", route => route.fulfill({ json: {
    items: [
      { id: 1, title: "Aventura 16 bits", year: 1995, platforms: ["Super Nintendo"], genres: ["RPG"] },
      { id: 2, title: "Corrida 16 bits", year: 1994, platforms: ["Super Nintendo"], genres: ["Corrida"] },
    ],
    next: null, metric: "rated",
  } }));
  const appearance = await page.request.put("/api/appearance", {
    headers,
    data: { ...defaultAppearance, consoleTheme: "snes" },
  });
  expect(appearance.ok()).toBeTruthy();
  const post = await page.request.post("/api/posts", {
    headers,
    data: { body: "Conversas sobre jogos de 16 bits", spoiler: false, images: [] },
  });
  expect(post.ok()).toBeTruthy();
  await page.goto("/");

  const root = page.locator("html");
  const nav = page.getByRole("navigation", { name: "Navegação principal móvel" });
  const createInk = "rgb(255, 255, 255)";
  const inactive = "rgb(41, 31, 47)";
  const active = "rgb(80, 39, 133)";
  const capture = async (name: string) => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath(name + ".png") });
  };

  await expect(root).toHaveAttribute("data-console-theme", "snes");
  await expect(root).toHaveAttribute("data-appearance-mode", "light");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(222, 219, 230)");
  await expect(page.locator(".month-card.compact")).toContainText("Aventura 16 bits");
  await expect(page.locator(".month-card.compact")).toHaveCSS("background-image", /repeating-linear-gradient/);
  await expect(page.locator(".home-route .post").first()).toContainText("Conversas sobre jogos de 16 bits");
  const home = nav.getByRole("link", { name: "Início" });
  await expect(nav).toHaveCSS("position", "fixed");
  expect((await nav.boundingBox())!.x).toBeGreaterThan(0);
  await expect(nav).toHaveCSS("border-top-left-radius", "30px");
  await expect(home).toHaveCSS("text-decoration-line", "underline");
  await expect(home.locator("svg")).toHaveCSS("color", active);
  await expect(nav.getByRole("button", { name: "Criar" }).locator("svg")).toHaveCSS("color", createInk);
  await capture("01-inicio");

  const games = nav.getByRole("link", { name: "Jogos" });
  await games.click();
  await expect(page.getByRole("heading", { name: "Jogos", exact: true })).toBeVisible();
  await expect(games.locator("svg")).toHaveCSS("color", active);
  await expect(page.locator(".catalog-game .game-cover").first()).toHaveCSS("border-top-width", "3px");
  await expect(nav.getByRole("link", { name: "Início" }).locator("svg")).toHaveCSS("color", inactive);
  await capture("02-jogos");

  await nav.getByRole("button", { name: "Criar" }).click();
  const actions = page.getByRole("dialog", { name: "Criar no clube" });
  await expect(actions).toBeVisible();
  await expect(actions.getByRole("button", { name: /Compartilhar foto/ })).toBeVisible();
  await expect(actions.getByRole("link", { name: /Avaliar jogo/ })).toBeVisible();
  await expect(page.locator(".bottom-nav .nav-publish svg")).toHaveCSS("color", createInk);
  await actions.getByRole("button", { name: /Publicar no feed/ }).click();
  const composer = page.getByRole("dialog", { name: "Nova publicação" });
  await expect(composer).toBeVisible();
  await composer.getByRole("button", { name: "Continuar sem foto" }).click();
  await composer.getByLabel("O que você anda jogando?").fill("Teste visual local.");
  await expect(composer.getByRole("button", { name: "Publicar", exact: true })).toHaveCSS("background-image", /linear-gradient/);
  await capture("03-criar");
  await page.setViewportSize({ width: 320, height: 700 });
  const publish = await composer.getByRole("button", { name: "Publicar", exact: true }).boundingBox();
  const close = composer.getByRole("button", { name: "Fechar", exact: true });
  const closeBounds = await close.boundingBox();
  expect(publish!.x + publish!.width).toBeLessThan(closeBounds!.x);
  expect(closeBounds!.x + closeBounds!.width).toBeLessThanOrEqual(320);
  await close.click();
  await page.setViewportSize({ width: 390, height: 844 });

  const club = nav.getByRole("link", { name: "Clube" });
  await club.click();
  await expect(page.getByRole("region", { name: "Encontro do mês" })).toHaveCSS("background-image", /repeating-linear-gradient/);
  await expect(club.locator("svg")).toHaveCSS("color", active);
  await capture("04-clube");

  const profile = nav.getByRole("link", { name: "Perfil" });
  await profile.click();
  await expect(page.getByRole("heading", { name: "Jogadora do Clube" })).toBeVisible();
  await expect(page.locator(".credential-paper")).toHaveCSS("background-image", /repeating-linear-gradient/);
  await expect(profile.locator("svg")).toHaveCSS("color", active);
  const crown = page.locator(".credential-border");
  expect(await crown.evaluate(el => getComputedStyle(el, "::before").backgroundImage)).toContain("/design/snes-profile/carcaca.png");
  await expect(page.locator(".console-stage")).toHaveCSS("background-image", /snes-profile\/panorama/);
  await expect(page.locator(".profile-section-tabs a")).toHaveCount(3);
  await expect(page.locator(".credential-present svg")).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Experiência neste nível" })).toBeVisible();
  await capture("05-perfil");
  await page.getByRole("button", { name: "Mostrar QR" }).click();
  const credential = page.getByRole("dialog", { name: "Sua carteirinha" });
  await expect(credential.getByRole("img", { name: "QR de presença" })).toBeVisible();
  await credential.getByRole("button", { name: "Fechar" }).click();

  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await expect(root).toHaveAttribute("data-appearance-mode", "dark");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(32, 26, 52)");
  await expect(profile.locator("svg")).toHaveCSS("color", active);
  await expect(club.locator("svg")).toHaveCSS("color", inactive);
  await capture("06-perfil-escuro");
});
