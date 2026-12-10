import { test, expect } from "@playwright/test";

// Keep the delayed session under route interception throughout the test.
test.use({ serviceWorkers: "block" });

for (const mode of ["normal", "ios", "club"] as const) {
  test(`montagem em pixels e giro com atraso: ${mode}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: mode === "ios" ? "reduce" : "no-preference" });
    if (mode === "club") await page.addInitScript(() => localStorage.setItem("clube-appearance-last",
      JSON.stringify({ appearance: { reducedMotion: true } })));
    let releaseScript!: () => void, releaseSession!: () => void;
    const script = new Promise<void>(resolve => { releaseScript = resolve; });
    const session = new Promise<void>(resolve => { releaseSession = resolve; });
    await page.route("**/assets/index-*.js", async route => { await script; await route.continue(); });
    await page.route("**/api/me", async route => {
      await session;
      await route.fulfill({ status: 401, json: { error: "Entre para continuar" } });
    });
    try {
      await page.goto("/", { waitUntil: "commit" });
      const stage = page.locator(".app-startup-controller");
      await expect(stage).toBeVisible();
      // WebKit holds CSS animation timelines while a deferred module is
      // deliberately stalled. Delay the session, not document completion.
      const requested = page.waitForRequest("**/api/me");
      releaseScript();
      await requested;
      const result = await stage.evaluate(async (element) => {
        const columns = [...element.querySelectorAll<HTMLElement>(".startup-orbit")];
        const pixels = [...element.querySelectorAll<HTMLElement>("i")];
        const tiles = [...element.querySelectorAll<HTMLElement>("b")];
        let assembled = false, lagged = false, prematureTurn = false;
        const rotations = new Set<string>(), positions = new Set<string>();
        const start = performance.now();
        while (performance.now() - start < 3300) {
          const first = getComputedStyle(pixels[0]).transform;
          rotations.add(first);
          positions.add(getComputedStyle(tiles[0]).transform);
          if (pixels.some(pixel => getComputedStyle(pixel).transform !== first)) lagged = true;
          assembled ||= tiles.every(pixel => {
            const style = getComputedStyle(pixel), matrix = new DOMMatrix(style.transform);
            return Number(style.opacity) === 1 && Math.abs(matrix.e) < .01 && Math.abs(matrix.f) < .01;
          });
          if (!assembled && pixels.some(pixel => Math.abs(new DOMMatrix(getComputedStyle(pixel).transform).b) > .001)) prematureTurn = true;
          await new Promise(resolve => setTimeout(resolve, 40));
        }
        return { assembled, lagged, prematureTurn, rotations: rotations.size, positions: positions.size,
          pixels: pixels.length, columns: columns.length };
      });
      expect(result.pixels).toBeGreaterThan(150);
      expect(result.columns).toBe(22);
      expect(result.assembled).toBeTruthy();
      expect(result.prematureTurn).toBeFalsy();
      expect(result.lagged).toBe(mode === "normal");
      expect(result.rotations > 1).toBe(mode === "normal");
      expect(result.positions > 1).toBe(mode === "normal");
      await expect(stage).toBeVisible();
      releaseSession();
      await expect(page.getByRole("button", { name: "Entrar no clube", exact: true })).toBeVisible();
      await expect(stage).toBeHidden();
    } finally { releaseScript(); releaseSession(); }
  });
}
