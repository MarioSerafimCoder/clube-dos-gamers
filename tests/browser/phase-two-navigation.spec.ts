import { expect, test } from "@playwright/test";
import { fixture } from "../fixtures/navigation";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce" });

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route(url => url.origin !== origin, route => route.abort());
  await fixture(page);
});

test("Arcade Moderno · voltar do jogo do mês recupera o Início", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "modern");
  await page.getByRole("link", { name: /Ver detalhes/ }).tap();
  await expect(page).toHaveURL(/#\/ciclo\/1$/);
  await page.getByRole("link", { name: "Voltar ao início" }).tap();
  await expect(page).toHaveURL(url => url.hash === "" || url.hash === "#/");
  await expect(page.locator("#post-10")).toBeAttached();
});

test("Arcade Moderno · voltar da ficha conserva filtro e página do acervo", async ({ page }) => {
  await page.goto("/#/perfil/navigation-a/acervo");
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "modern");
  await page.getByRole("button", { name: /^Favoritos/ }).tap();
  await page.getByRole("button", { name: "Próximos jogos" }).tap();
  const first = page.locator(".collection-game:visible").first();
  await expect(first).toContainText("Navigation game 31");
  const link = first.locator('a[href="#/jogo/31"]');
  await link.tap();
  await expect(page).toHaveURL(/#\/jogo\/31$/);
  await page.getByRole("link", { name: "Voltar ao perfil" }).tap();
  await expect(page).toHaveURL(/#\/perfil\/navigation-a\/acervo$/);
  await expect(page.getByRole("button", { name: /^Favoritos/ })).toHaveAttribute("aria-pressed", "true");
  await expect(first).toContainText("Navigation game 31");
});

test("Arcade Moderno · ficha aberta por link direto tem destino de retorno", async ({ page }) => {
  await page.goto("/#/jogo/31");
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "modern");
  await page.getByRole("link", { name: "Todos os jogos" }).tap();
  await expect(page).toHaveURL(/#\/jogos$/);
});
