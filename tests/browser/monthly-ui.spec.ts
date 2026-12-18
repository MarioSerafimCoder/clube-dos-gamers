import { expect, test } from "@playwright/test";
import { defaultAppearance } from "../../shared/appearance";
import { mkdirSync, writeFileSync } from "node:fs";

test.use({ serviceWorkers: "block" });
test("Jogo do mês e ícones aprovados em seis temas, dois modos e telas estreitas", async ({ page, baseURL }) => {
  test.setTimeout(240000);
  const headers = { Origin: new URL(baseURL!).origin };
  const signed = await page.request.post("/api/register", { headers, data: {
    name: "Teste visual mensal", email: "monthly@example.test", password: "senha-local-e2e-123456!",
  } });
  expect(signed.ok()).toBeTruthy();
  const game = await page.request.post("/api/games", { headers, data: {
    title: "Chrono Trigger", platform: "Super Nintendo", genre: "RPG", year: 1995,
    details: { developer: "Square", synopsis: "Uma aventura através do tempo para salvar o futuro.", legal: "Mídia original.", trivia: "" },
  } });
  expect(game.ok()).toBeTruthy();
  const gameId = (await game.json()).id;
  const created = await page.request.post("/api/cycles", { headers, data: { game: gameId, month: "2017-04" } });
  expect(created.ok()).toBeTruthy();
  const cycle = (await created.json()).id;
  let mediaPreview: { platform: string; title: string } | null = null;
  await page.route("**/monthly-cover-fixture.png", route => route.fulfill({ path: "tests/fixtures/gameplay.png", contentType: "image/png" }));
  await page.route("**/api/cycles/" + cycle, async route => {
    const response = await route.fetch();
    const data = await response.json();
    if (mediaPreview) Object.assign(data, mediaPreview);
    const details = typeof data.details === "string" ? JSON.parse(data.details) : data.details;
    data.details = JSON.stringify({ ...details, cover: "/monthly-cover-fixture.png" });
    await route.fulfill({ response, json: data });
  });
  const measurements: unknown[] = [];
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  mkdirSync(".local/screenshots/monthly-ui", { recursive: true });
  for (const theme of ["modern", "snes", "playstation", "gameboy", "gameboy-color", "megadrive"] as const) {
    for (const mode of ["light", "dark"] as const) {
      const appearance = await page.request.put("/api/appearance", { headers, data: {
        ...defaultAppearance, consoleTheme: theme === "modern" ? null : theme, mode, reducedMotion: true,
      } });
      expect(appearance.ok()).toBeTruthy();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/#/ciclo/" + cycle);
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-console-theme", theme);
      await expect(page.locator("html")).toHaveAttribute("data-appearance-mode", mode);
      const screen = page.locator(".monthly-game-page");
      await expect(screen.getByRole("heading", { name: "Chrono Trigger" })).toBeVisible();
      await expect(screen.locator(".platform-media")).toHaveAttribute("data-media", "snes");
      const surfaces = await screen.locator(":scope > .card, .game-icon-actions > button, .game-progress-options > button").evaluateAll(elements => elements.map(element => {
        const style = getComputedStyle(element);
        return { name: element.className, border: style.borderTopWidth, shadow: style.boxShadow,
          borderImage: style.borderImageSource, clip: style.clipPath, background: style.backgroundImage,
          radius: style.borderTopLeftRadius, corner: style.getPropertyValue("corner-shape") };
      }));
      for (const surface of surfaces) {
        expect(surface.border, `${theme}/${mode}: borda fina`).toBe("1px");
        expect(surface.borderImage).toBe("none");
        expect(surface.clip).toBe("none");
        expect(surface.shadow, `${theme}/${mode}: sombra leve`).toMatch(/^rgba\(0, 0, 0, 0\.0(35|2)\) 0px (3px 10px|2px 5px) 0px$/);
      }
      measurements.push({ theme, mode, surfaces });
      writeFileSync(".local/screenshots/monthly-ui/measurements.json", JSON.stringify(measurements, null, 2));
      const navIcons = page.locator(".bottom-nav .cg-icon");
      for (const icon of await navIcons.all()) {
        if (theme === "playstation" || theme === "megadrive") {
          await expect(icon).toBeHidden();
          continue;
        }
        await expect(icon).toBeVisible();
        await expect(icon).toHaveAttribute("viewBox", "0 0 32 32");
        await expect(icon).toHaveCSS("clip-path", "none");
        await expect(icon).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
        await expect(icon.locator("path")).toHaveCSS("fill", "none");
      }
      await screen.getByRole("button", { name: "Jogando", exact: true }).click();
      await expect(screen.getByRole("button", { name: "Jogando", exact: true })).toHaveAttribute("aria-pressed", "true");
      await page.evaluate(() => { (document.activeElement as HTMLElement)?.blur(); window.scrollTo(0, 0); });
      await page.screenshot({ fullPage: true, path: `.local/screenshots/monthly-ui/${theme}-${mode}.png` });
      let discWidth = 0;
      if (theme === "modern" && mode === "light") for (const [platform, kind] of [["Super Nintendo", "snes"], ["PlayStation", "disc"], ["Game Boy", "gb"], ["Mega Drive", "megadrive"], ["GameCube", "minidisc"], ["PSP", "umd"], ["PC", "cover"]]) {
        mediaPreview = { platform, title: "Teste de mídia · " + platform };
        await page.reload();
        const media = page.locator(".monthly-game-page .platform-media");
        await expect(media).toHaveAttribute("data-media", kind);
        await expect(media.locator("img")).toBeVisible();
        const box = await media.boundingBox();
        expect(box?.width).toBeGreaterThan(40);
        expect(box?.height).toBeGreaterThan(40);
        const expectedRatio: Record<string, number> = { snes: 1.52, disc: 1, gb: .9, megadrive: 1.35, minidisc: 1, umd: 1.2, cover: .75 };
        expect(box!.width / box!.height).toBeCloseTo(expectedRatio[kind], 1);
        if (kind === "disc") discWidth = box!.width;
        if (kind === "minidisc") expect(box!.width / discWidth).toBeCloseTo(2 / 3, 1);
        await media.screenshot({ path: `.local/screenshots/monthly-ui/media-${theme}-${mode}-${kind}.png` });
      }
      if (mediaPreview) { mediaPreview = null; await page.reload(); }
      await page.setViewportSize({ width: 320, height: 740 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
      await page.locator(".bottom-nav").getByRole("link", { name: "Perfil" }).click();
      const credentialActions = page.locator("#main-content .credential-actions");
      await expect(credentialActions).toBeVisible();
      for (const icon of await credentialActions.locator(".cg-icon").all()) {
        if (theme === "playstation" || theme === "megadrive") await expect(icon).toBeHidden();
        else await expect(icon).toBeVisible();
      }
    }
  }
  await page.goto("/#/ciclo/" + cycle);
      await page.reload();
  await page.getByRole("button", { name: "Compartilhar jogo", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Compartilhar jogo" })).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  expect(errors).toEqual([]);
});

