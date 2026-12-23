import { expect, test } from "@playwright/test";
import { defaultAppearance } from "../../shared/appearance";

test.use({ serviceWorkers: "block" });

for (const consoleTheme of ["gameboy", "snes", "playstation", "megadrive"] as const) {
  test(`Perfil de console • ${consoleTheme}`, async ({ page, baseURL }, info) => {
    const headers = { Origin: new URL(baseURL!).origin };
    const registration = await page.request.post("/api/register", {
      headers,
      data: { name: "Lia Monteiro", email: `profile-${consoleTheme}@example.test`, password: "senha-local-e2e-123456!" },
    });
    expect(registration.ok()).toBeTruthy();
    const saved = await page.request.put("/api/appearance", {
      headers, data: { ...defaultAppearance, consoleTheme },
    });
    expect(saved.ok()).toBeTruthy();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-console-theme", consoleTheme);
    await page.locator(".bottom-nav").getByRole("link", { name: "Perfil" }).click();
    const card = page.locator(".credential-border");
    await expect(card).toBeVisible();
    await expect(card.getByRole("progressbar")).toBeVisible();
    await expect(card.locator(".credential-badge").first()).toBeVisible();
    for (const width of [390, 320]) {
      const reducedMotion = width === 320 ? "reduce" : "no-preference";
      const dark = consoleTheme === "megadrive" ? width === 390 : width === 320;
      await page.emulateMedia({ reducedMotion, colorScheme: dark ? "dark" : "light" });
      await page.setViewportSize({ width, height: 844 });
      await expect(page.locator(".credential-present")).toBeVisible();
      const sections = page.getByRole("navigation", { name: "Seções do perfil" });
      await expect(sections.getByRole("link")).toHaveText(["Publicações", "Acervo", "Histórico"]);
      expect(await sections.getByRole("link").evaluateAll(links => {
        const top = links[0].getBoundingClientRect().top;
        return links.every(link => Math.abs(link.getBoundingClientRect().top - top) < 1);
      })).toBeTruthy();
      await expect(page.getByRole("button", { name: "Mostrar QR" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Opções do perfil" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Editar perfil" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Minha coleção de cartas" })).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      if (consoleTheme === "gameboy") {
        const led = await card.evaluate(el => getComputedStyle(el, "::before").backgroundImage);
        expect(led.includes("gb-led.gif")).toBe(width === 390);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (consoleTheme === "playstation") await expect(page.locator(".playstation-controls")).toBeVisible();
      const dismiss = page.getByRole("button", { name: "Fechar mensagem" });
      if (await dismiss.isVisible()) await dismiss.click();
      await expect(page.locator(".toast")).toBeHidden({ timeout: 8000 });
      await page.screenshot({ path: info.outputPath(`${consoleTheme}-${width}.png`), animations: "disabled" });
    }
    await page.locator(".credential-present").click();
    await expect(page.getByRole("img", { name: "QR de presença" })).toBeVisible();
    await page.locator(".credential-dialog").getByRole("button", { name: "Fechar", exact: true }).click();
    await page.getByRole("navigation", { name: "Seções do perfil" }).getByRole("link", { name: "Acervo" }).click();
    await expect(page.locator(".profile-credential")).toHaveClass(/profile-credential-compact/);
    await expect(page.getByRole("button", { name: "Minha coleção de cartas" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Conquistas", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Ver publicações de Lia Monteiro" }).click();
    await expect(page.getByRole("region", { name: "Publicações", exact: true })).toBeVisible();
    await expect(page.locator(".profile-credential")).not.toHaveClass(/profile-credential-compact/);
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.locator(".side-nav")).toBeVisible();
    await expect(page.locator(".credential-present")).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("Menu suspenso continua disponível nas seis aparências", async ({ page, baseURL }) => {
  const headers = { Origin: new URL(baseURL!).origin };
  const registration = await page.request.post("/api/register", {
    headers, data: { name: "Lia Gomes", email: "menu-themes@example.test", password: "senha-local-e2e-123456!" },
  });
  expect(registration.ok()).toBeTruthy();
  await page.setViewportSize({ width: 320, height: 740 });
  for (const consoleTheme of [null, "gameboy-color", "snes", "megadrive", "gameboy", "playstation"]) {
    const saved = await page.request.put("/api/appearance", {
      headers, data: { ...defaultAppearance, consoleTheme },
    });
    expect(saved.ok()).toBeTruthy();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-console-theme", consoleTheme ?? "modern");
    const nav = page.locator(".bottom-nav");
    await expect(nav).toHaveCSS("position", "fixed");
    const create = nav.getByRole("button", { name: "Criar" });
    await create.click();
    const menu = page.getByRole("dialog", { name: "Criar no clube" });
    await expect(menu.getByRole("button", { name: /Publicar no feed/ })).toBeInViewport();
    await expect(menu.getByRole("button", { name: /Compartilhar foto/ })).toBeInViewport();
    await expect(menu.getByRole("link", { name: /Avaliar jogo/ })).toBeInViewport();
    await menu.getByRole("button", { name: "Fechar", exact: true }).click();
    await expect(menu).toBeHidden();
    await expect(create).toBeFocused();
    await nav.getByRole("link", { name: "Perfil" }).click();
    await expect(page.locator(".credential-border")).toBeVisible();
  }
});
