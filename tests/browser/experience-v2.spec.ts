import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test("Escolha do mês identifica a seção e os filtros mantêm ações e rascunho", async ({ page }) => {
  const searches: URLSearchParams[] = [];
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/me") return route.fulfill({ json: {
      id: "experience-v2", name: "Pessoa de teste", role: "member", status: "active", onboardingStep: 10,
    } });
    if (url.pathname === "/api/catalog") return route.fulfill({ json: { enabled: true, maxYear: 2006 } });
    if (url.pathname === "/api/catalog/filters") return route.fulfill({ json: {
      platforms: [{ id: 19, name: "Super Nintendo" }], genres: [], themes: [],
    } });
    if (url.pathname === "/api/catalog/explore") {
      searches.push(url.searchParams);
      return route.fulfill({ json: { items: [], next: null } });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto("/#/jogos/votacoes");
  const navigation = page.getByRole("navigation", { name: "Seções de jogos" });
  await expect(navigation.getByRole("link", { name: "Escolha do mês" })).toHaveAttribute("aria-current", "page");
  await navigation.getByRole("link", { name: "Explorar" }).click();
  const toggle = page.getByRole("button", { name: "Filtros", exact: true });
  const dialog = page.getByRole("dialog", { name: "Filtrar jogos" });
  await toggle.click();
  await dialog.getByRole("checkbox", { name: "Super Nintendo" }).check();
  expect(searches.some((search) => search.has("platforms"))).toBe(false);
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 650 });
    const apply = dialog.getByRole("button", { name: "Aplicar filtros" });
    const box = await apply.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(650);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await toggle.click();
  await expect(dialog.getByRole("checkbox", { name: "Super Nintendo" })).not.toBeChecked();
  await dialog.getByRole("checkbox", { name: "Super Nintendo" }).check();
  await dialog.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect.poll(() => searches.some((search) => search.get("platforms") === "19")).toBe(true);
  await expect(page.getByRole("button", { name: "Filtros · 1", exact: true })).toBeFocused();
});
