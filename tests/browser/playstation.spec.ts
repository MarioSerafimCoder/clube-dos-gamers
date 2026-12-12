import { expect, test } from "@playwright/test";
import { contrastRatio, defaultAppearance } from "../../shared/appearance";

test.use({ serviceWorkers: "block" });

test("PlayStation exibe os controles e a seleção azul nos dois modos", async ({ page, baseURL }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const headers = { Origin: new URL(baseURL!).origin };
  const registration = await page.request.post("/api/register", {
    headers,
    data: { email: "playstation@example.test", name: "Lia Prado", password: "senha-local-e2e-123456!" },
  });
  expect(registration.ok()).toBeTruthy();
  const appearance = await page.request.put("/api/appearance", {
    headers,
    data: { ...defaultAppearance, consoleTheme: "playstation" },
  });
  expect(appearance.ok()).toBeTruthy();

  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-console-theme", "playstation");
  await expect(page.locator(".playstation-controls")).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Navegação principal móvel" });
  const games = nav.getByRole("link", { name: "Jogos" });
  await games.click();
  await expect(page.getByRole("heading", { name: "Jogos", exact: true })).toBeVisible();
  await expect(games).toHaveAttribute("aria-current", "page");

  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await expect(root).toHaveAttribute("data-appearance-mode", colorScheme);
    const { color, backgroundImage } = await games.evaluate(element => {
      const style = getComputedStyle(element);
      return { color: style.color, backgroundImage: style.backgroundImage };
    });
    const colors = (color + " " + backgroundImage).match(/rgb\([^)]*\)/g) ?? [];
    const [text, ...gradient] = colors.map(rgb => "#" + rgb.match(/\d+/g)!.map(value => Number(value).toString(16).padStart(2, "0")).join(""));
    expect(gradient).toHaveLength(2);
    for (const background of gradient) expect(contrastRatio(text, background)).toBeGreaterThanOrEqual(4.5);
    await page.screenshot({ path: testInfo.outputPath("playstation-" + colorScheme + ".png") });
  }

  await page.keyboard.press("Tab");
  await expect(page.locator(":focus-visible")).toHaveCSS("outline-width", "2px");
  await page.setViewportSize({ width: 320, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
