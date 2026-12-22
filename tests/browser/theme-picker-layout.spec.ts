import { expect, test } from "@playwright/test";
import { consoleThemes, defaultAppearance } from "../../shared/appearance";

test.use({ serviceWorkers: "block" });

test("Galeria de temas separa ilustrações, nomes e indicação de tema em uso", async ({ page, baseURL }, testInfo) => {
  test.setTimeout(120000);
  const headers = { Origin: new URL(baseURL!).origin };
  const registration = await page.request.post("/api/register", {
    headers,
    data: { email: "theme-picker-layout@example.test", name: "Teste de temas", password: "senha-local-e2e-123456!" },
  });
  expect(registration.ok()).toBeTruthy();
  const appearance = await page.request.put("/api/appearance", {
    headers, data: { ...defaultAppearance, consoleTheme: "playstation", reducedMotion: true },
  });
  expect(appearance.ok()).toBeTruthy();
  const me = await page.request.get("/api/me");
  const { id } = await me.json();
  await page.goto(`/#/perfil/${id}/temas`);
  const choices = page.locator(".theme-grid .theme-choice");
  await expect(choices).toHaveCount(6);
  await expect(page.locator(".theme-choice-saved")).toHaveText("Em uso");
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>(".theme-choice-art img"), image => image.decode()));
  });

  for (const [theme, name] of [["modern", "Arcade Moderno"], ...Object.entries(consoleThemes).map(([theme, value]) => [theme, value.name])]) {
    await choices.filter({ has: page.getByText(name, { exact: true }) }).click();
    await expect(page.locator("html")).toHaveAttribute("data-console-theme", theme);
    for (const [mode, label] of [["light", "Claro"], ["dark", "Escuro"]]) {
      await page.getByRole("button", { name: label, exact: true }).click();
      await expect(page.locator("html")).toHaveAttribute("data-appearance-mode", mode);
      for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        const measurements = await choices.evaluateAll(cards => cards.map(card => {
          const box = card.getBoundingClientRect();
          const art = card.querySelector(".theme-choice-art > *")!.getBoundingClientRect();
          const name = card.querySelector(".theme-choice-name")!;
          const text = name.getBoundingClientRect();
          const saved = card.querySelector(".theme-choice-saved")?.getBoundingClientRect();
          return { name: name.textContent, gap: text.top - art.bottom, contained: text.bottom <= box.bottom && text.left >= box.left && text.right <= box.right,
            savedGap: saved ? saved.top - text.bottom : null, savedContained: !saved || saved.bottom <= box.bottom };
        }));
        for (const item of measurements) {
          const context = `${theme}/${mode}/${width}: ${item.name}`;
          expect(item.gap, context).toBeGreaterThanOrEqual(4);
          expect(item.contained && item.savedContained, context).toBeTruthy();
          if (item.savedGap !== null) expect(item.savedGap, context).toBeGreaterThanOrEqual(4);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
        if (width === 320) await expect(page.getByRole("button", { name: "Aplicar tema" })).toBeInViewport();
        if (theme === "playstation" && width === 390) {
          await page.screenshot({ path: testInfo.outputPath(`galeria-${mode}.png`) });
        }
      }
    }
  }
});
