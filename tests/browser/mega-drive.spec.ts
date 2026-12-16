import { expect, test } from "@playwright/test";
import { defaultAppearance } from "../../shared/appearance";

test.use({ serviceWorkers: "block" });

test("Mega Drive preserva o conteúdo e aplica o visual aprovado nas cinco áreas", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const headers = { Origin: "http://127.0.0.1:" + (process.env.CLUB_TEST_PORT ?? "8788") };
  const register = await page.request.post("/api/register", {
    headers,
    data: { email: "mega-drive@example.test", name: "Lia Monteiro", password: "senha-local-e2e-123456!" },
  });
  expect(register.ok()).toBeTruthy();
  const appearance = await page.request.put("/api/appearance", {
    headers,
    data: { ...defaultAppearance, consoleTheme: "megadrive" },
  });
  expect(appearance.ok()).toBeTruthy();
  const post = await page.request.post("/api/posts", {
    headers,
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
  const neutral = "rgb(203, 217, 244)";
  const home = nav.getByRole("link", { name: "Início" });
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
  await expect(page.locator(".home-route .post").first()).toContainText("finalmente passei");
  await expect(home.locator("svg")).toHaveCSS("color", selected);
  await expect(nav.getByRole("button", { name: "Criar" }).locator("svg")).toHaveCSS("color", neutral);
  expect(await game.evaluate(card => getComputedStyle(card, "::before").backgroundImage)).toContain("/design/mega-drive-grid.svg");
  await expectDetailsWithinFrame();
  await page.screenshot({ path: testInfo.outputPath("mega-drive-inicio-escuro.png") });

  const games = nav.getByRole("link", { name: "Jogos" });
  await games.click();
  await expect(page.getByRole("heading", { name: "Jogos", exact: true })).toBeVisible();
  await expect(games.locator("svg")).toHaveCSS("color", selected);

  await nav.getByRole("button", { name: "Criar" }).click();
  const actions = page.getByRole("dialog", { name: "Criar no clube" });
  await expect(page.locator(".bottom-nav .nav-publish svg")).toHaveCSS("color", selected);
  await actions.getByRole("button", { name: /Publicar no feed/ }).click();
  const composer = page.getByRole("dialog", { name: "Nova publicação" });
  await expect(composer.locator("textarea")).toHaveCSS("background-color", "rgb(10, 19, 40)");
  await page.setViewportSize({ width: 320, height: 740 });
  const publish = await composer.getByRole("button", { name: "Publicar", exact: true }).boundingBox();
  const close = composer.getByRole("button", { name: "Fechar", exact: true });
  const closeBounds = await close.boundingBox();
  expect(publish!.x + publish!.width).toBeLessThan(closeBounds!.x);
  expect(closeBounds!.x + closeBounds!.width).toBeLessThanOrEqual(320);
  await close.click();

  const club = nav.getByRole("link", { name: "Clube" });
  await club.click();
  await expect(page.getByRole("region", { name: "Encontro do mês" })).toBeVisible();
  await expect(club.locator("svg")).toHaveCSS("color", selected);

  const profile = nav.getByRole("link", { name: "Perfil" });
  await profile.click();
  await expect(page.getByRole("heading", { name: "Lia Monteiro" })).toBeVisible();
  await expect(page.locator(".credential-paper")).toHaveCSS("background-image", /linear-gradient/);
  await expect(profile).toHaveAttribute("aria-current", "page");
  await expect(profile).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(nav).toHaveCSS("background-image", /md-profile\/deck\.webp/);
  await expect(page.locator(".credential-border")).toHaveCSS("background-image", /md-profile\/panel\.webp/);

  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await expect(root).toHaveAttribute("data-appearance-mode", "light");
  await expect(profile).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(profile).toHaveCSS("background-image", /rgb\(0, 118, 255\)/);
  await home.click();
  await expect(game.getByRole("heading")).toHaveText("Horizonte de Aço");
  await expectDetailsWithinFrame();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("mega-drive-inicio-claro.png") });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expectDetailsWithinFrame();
});
