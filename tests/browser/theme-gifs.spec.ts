import { expect, test } from "@playwright/test";
import { defaultAppearance } from "../../shared/appearance";

test.use({ serviceWorkers: "block" });

const gifs = {
  modern: ["arcade-logo-dark", "arcade-neon", "arcade-create"],
  gameboy: ["gb-logo", "gb-led", "gb-cursor", "gb-landscape"],
  "gameboy-color": ["gbc-color", "gbc-led", "gbc-reflex", "gbc-water"],
  playstation: ["ps-disc", "ps-crt", "ps-blue"],
  megadrive: ["md-chrome", "md-gold", "md-led"],
  snes: ["snes-buttons", "snes-coins", "snes-selection"],
} as const;

for (const theme of Object.keys(gifs) as Array<keyof typeof gifs>) {
  test(`GIFs do perfil móvel • ${theme}`, async ({ page, baseURL }, info) => {
    const headers = { Origin: new URL(baseURL!).origin };
    const consoleTheme = theme === "modern" ? null : theme;
    const registration = await page.request.post("/api/register", {
      headers,
      data: { name: "Lia Monteiro", email: `gifs-${theme}@example.test`, password: "senha-local-e2e-123456!" },
    });
    expect(registration.ok()).toBeTruthy();
    const appearance = await page.request.put("/api/appearance", {
      headers, data: { ...defaultAppearance, consoleTheme, reducedMotion: false },
    });
    expect(appearance.ok()).toBeTruthy();

    const assets = new Map<string, string>();
    page.on("response", response => {
      const path = new URL(response.url()).pathname;
      if (path.startsWith("/design/console/motion/") && path.endsWith(".gif")) {
        const name = path.split("/").at(-1)!.slice(0, -4);
        assets.set(name, response.headers()["content-type"]);
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-console-theme", theme);
    await page.locator(".bottom-nav").getByRole("link", { name: "Perfil" }).click();
    await expect(page.locator("#main-content .credential-present")).toBeVisible();
    await expect(page.locator(".theme-header-gif")).toBeHidden();
    const logo = page.locator(".mobile-brand .brand-logo");
    if (theme === "modern") await expect(logo).toHaveCSS("background-image", /arcade-dark\.svg/);
    expect(assets.size).toBe(0);

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect.poll(() => [...assets.keys()].sort()).toEqual([...gifs[theme]].sort());
    expect([...assets.values()].every(type => type.startsWith("image/gif"))).toBe(true);
    await page.evaluate(() => document.fonts.ready);
    if (theme === "modern") {
      await expect(page.locator(".theme-header-gif")).toBeHidden();
      await expect(logo).toHaveCSS("background-image", /arcade-logo-dark\.gif/);
      const firstFrame = await logo.screenshot();
      await expect.poll(async () => !(await logo.screenshot()).equals(firstFrame)).toBe(true);
      await page.emulateMedia({ colorScheme: "light" });
      await expect(logo).toHaveCSS("background-image", /arcade-logo-light\.gif/);
      await expect.poll(() => assets.get("arcade-logo-light")).toMatch(/^image\/gif/);
      await page.emulateMedia({ colorScheme: "dark" });
    }
    if (theme === "gameboy") {
      const stage = page.locator("#main-content .console-stage");
      await expect(stage).toBeVisible();
      const stageImage = await stage.evaluate(el => getComputedStyle(el, "::after").backgroundImage);
      expect(stageImage).toContain("gb-landscape.gif");
      await page.waitForTimeout(600);
      const firstFrame = await stage.screenshot();
      await expect.poll(async () => !(await stage.screenshot()).equals(firstFrame), { timeout: 6000 }).toBe(true);
      const nav = page.locator(".bottom-nav");
      await expect(nav).toHaveCSS("position", "fixed");
      await expect(nav.getByRole("button", { name: "Criar" })).toHaveCSS("background-color", "rgb(139, 40, 80)");
    }
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(`${theme}-${width}.png`), animations: "disabled" });
    }

    await page.locator("#main-content .credential-present").click();
    await expect(page.getByRole("img", { name: "QR de presença" })).toBeVisible();
    await page.locator(".credential-dialog").getByRole("button", { name: "Fechar", exact: true }).click();

    const reduced = await page.request.put("/api/appearance", {
      headers, data: { ...defaultAppearance, consoleTheme, reducedMotion: true },
    });
    expect(reduced.ok()).toBeTruthy();
    assets.clear();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-reduced-motion", "true");
    await expect(page.locator("#main-content .credential-present")).toBeVisible();
    await expect(page.locator(".theme-header-gif")).toBeHidden();
    if (theme === "modern") await expect(logo).toHaveCSS("background-image", /arcade-dark\.svg/);
    expect(assets.size).toBe(0);
  });
}
