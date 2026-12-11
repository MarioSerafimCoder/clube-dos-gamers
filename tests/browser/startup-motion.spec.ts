import { test, expect } from "@playwright/test";

test.use({ serviceWorkers: "block" });

for (const preference of ["normal", "sistema", "clube"] as const) {
  test(`revelação na abertura e movimento reduzido: ${preference}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: preference === "sistema" ? "reduce" : "no-preference" });
    if (preference === "clube") {
      await page.addInitScript(() => {
        localStorage.setItem("clube-appearance-last", JSON.stringify({ appearance: { reducedMotion: true } }));
      });
    }
    let releaseSession!: () => void;
    const session = new Promise<void>(resolve => { releaseSession = resolve; });
    await page.route("**/api/me", async route => {
      await session;
      await route.fulfill({ status: 401, json: { error: "Entre para continuar" } });
    });
    try {
      const asset = preference === "normal" ? "clube-dos-gamers-reveal.svg" : "clube-dos-gamers-reveal-static.svg";
      const image = page.waitForResponse(response => new URL(response.url()).pathname === "/brand/" + asset);
      await page.goto("/", { waitUntil: "domcontentloaded" });
      expect((await image).headers()["content-type"]).toContain("image/svg+xml");
      await expect(page.getByRole("status", { name: "Carregando o Clube dos Gamers" })).toBeVisible();
      const reveal = page.locator(".app-startup-reveal");
      await expect(reveal).toHaveCSS("background-image", new RegExp(asset.replace(".", "\\.")));

      const first = await reveal.screenshot();
      const second = await reveal.screenshot();
      if (preference === "normal") {
        // Compare painted pixels so a blocked SVG stylesheet is detected.
        await expect.poll(async () => (await reveal.screenshot()).equals(first), { timeout: 1800 }).toBe(false);
      } else {
        expect(second.equals(first)).toBe(true);
      }
      releaseSession();
      await expect(page.getByRole("button", { name: "Entrar no clube", exact: true })).toBeVisible();
      await expect(reveal).toBeHidden();
    } finally {
      releaseSession();
    }
  });
}
