import { expect, test } from "@playwright/test";
import { defaultAppearance } from "../../shared/appearance";

test.use({ serviceWorkers: "block", reducedMotion: "reduce" });

for (const consoleTheme of [null, "gameboy", "gameboy-color", "snes", "megadrive", "playstation"] as const) {
  const theme = consoleTheme ?? "modern";
  test("Identidade visual do perfil nas rotas principais • " + theme, async ({ page, baseURL }, info) => {
    const headers = { Origin: new URL(baseURL!).origin };
    const registration = await page.request.post("/api/register", {
      headers, data: { name: "Lia Monteiro", email: "surfaces-" + theme + "@example.test", password: "senha-local-e2e-123456!" },
    });
    expect(registration.ok()).toBeTruthy();
    const appearance = await page.request.put("/api/appearance", { headers, data: { ...defaultAppearance, consoleTheme } });
    expect(appearance.ok()).toBeTruthy();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-console-theme", theme);
    const nav = page.locator(".bottom-nav");
    const routes = [
      ["Perfil", ".credential-present"],
      ["Início", ".month-empty.compact > a, .month-card.compact .button"],
      ["Jogos", ".games-tabs"],
      ["Clube", ".club-activity"],
    ];
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(root).toHaveAttribute("data-appearance-mode", colorScheme);
      const dock = await nav.evaluate(el => getComputedStyle(el).backgroundImage);
      for (const [name, selector] of routes) {
        await nav.getByRole("link", { name }).click();
        const target = page.locator("#main-content").locator(selector).first();
        await expect(target).toBeVisible();
        await expect(nav).toHaveCSS("background-image", dock);
        await page.evaluate(() => document.fonts.ready);
        const close = page.getByRole("button", { name: "Fechar mensagem" });
        if (await close.isVisible()) await close.click();
        for (const width of [320, 390]) {
          await page.setViewportSize({ width, height: 844 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
          if (name === "Jogos") {
            for (const link of await target.getByRole("link").all()) {
              expect(await link.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().height >= 44)).toBe(true);
            }
          }
          if (name === "Início") expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        }
        await page.screenshot({ path: info.outputPath(theme + "-" + colorScheme + "-" + name + ".png"), animations: "disabled" });
      }
    }
  });
}
