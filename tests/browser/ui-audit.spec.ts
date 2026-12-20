import { mkdir } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { consoleThemes, defaultAppearance, type Appearance } from "../../shared/appearance";
import { badgeCatalog, playerLevels } from "../../shared/progression";

test.use({ serviceWorkers: "block", reducedMotion: "reduce" });

const themes = ["modern", ...Object.keys(consoleThemes)] as const;
const widths = [320, 360, 375, 390, 412, 768, 1024, 1366, 1920];
const identity = {
  id: "visual-ana", name: "Ana Lima de Almeida e Sá", role: "member", status: "active", profile: "{}",
};
const badges = badgeCatalog.filter((badge) => !badge.secret).map((badge, index) => ({
  ...badge, earned: index === 0 ? 1797283200 : null, progress: index === 0 ? 1 : 0,
}));
const captureDir = ".local/ui-audit/after";

async function prepare(page: Page, theme: string, mode: Appearance["mode"]) {
  const calls: string[] = [];
  const appearance = { ...defaultAppearance, consoleTheme: theme === "modern" ? null : theme, mode };
  await page.route("**/api/**", (route) => {
    const { pathname } = new URL(route.request().url());
    calls.push(pathname);
    switch (pathname) {
      case "/api/me": return route.fulfill({ json: { ...identity, appearance } });
      case "/api/members/visual-ana": return route.fulfill({ json: identity });
      case "/api/members/visual-ana/progress-summary": return route.fulfill({
        json: { xp: 25, level: 1, title: "Jogador", badgeCodes: ["registered-1"], badgeCount: 1,
          credential: { number: 1, joined: 1797283200 } },
      });
      case "/api/progression": return route.fulfill({
        json: { xp: 25, level: playerLevels[0], nextLevel: playerLevels[1], badges, rewards: [], pinned: ["registered-1"] },
      });
      case "/api/members/visitante": return route.fulfill({ json: { ...identity, id: "visitante", name: "Visitante" } });
      case "/api/catalog": return route.fulfill({ json: { enabled: false } });
      case "/api/game-lists": return route.fulfill({ json: { items: [], next: null } });
      case "/api/cycles/current": return route.fulfill({ json: {
        id: 42, title: "Horizonte de Aço e o Último Encontro da Galáxia", year: 1994, platform: "Mega Drive",
        details: "{}", participation: "{}", participants: 0, month: "2026-12",
      } });
      case "/api/posts": return route.fulfill({ json: { items: [], next: null, revision: 1 } });
      case "/api/collection": return route.fulfill({ json: { items: [], next: null, counts: { all: 123 } } });
      default: return route.fulfill({ json: [] });
    }
  });
  return calls;
}

async function checkAction(action: Locator) {
  await expect(action).toBeVisible();
  const dimensions = await action.evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    return { width, height, extraWidth: element.scrollWidth - element.clientWidth, extraHeight: element.scrollHeight - element.clientHeight };
  });
  expect(dimensions.width).toBeGreaterThanOrEqual(44);
  expect(dimensions.height).toBeGreaterThanOrEqual(44);
  expect(dimensions.extraWidth).toBeLessThanOrEqual(1);
  expect(dimensions.extraHeight).toBeLessThanOrEqual(1);
}

async function contrast(action: Locator) {
  return action.evaluate((element) => {
    const luminance = (color: string) => {
      const [r, g, b] = color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((channel) => {
        const s = channel / 255;
        return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
      });
      return .2126 * r + .7152 * g + .0722 * b;
    };
    const style = getComputedStyle(element);
    const colors = [luminance(style.color), luminance(style.backgroundColor)];
    return (Math.max(...colors) + .05) / (Math.min(...colors) + .05);
  });
}

for (const theme of themes) for (const mode of ["light", "dark"] as const) {
  test(`${theme} em modo ${mode}: ações, foco e navegação responsiva`, async ({ page, browserName }) => {
    await prepare(page, theme, mode);
    const captureWidth = mode === "dark" ? 320 : 390;
    await page.setViewportSize({ width: captureWidth, height: 844 });
    await page.goto("/#/jogos");
    await expect(page.locator("html")).toHaveAttribute("data-console-theme", theme);
    const fallback = page.getByRole("link", { name: "Ver acervo do clube" });
    const skip = page.getByRole("link", { name: "Pular para o conteúdo" });
    await checkAction(fallback);
    await skip.focus();
    await expect(skip).toBeFocused();
    expect(await contrast(skip)).toBeGreaterThanOrEqual(4.5);
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();

    if (browserName === "chromium") {
      await mkdir(captureDir, { recursive: true });
      await page.screenshot({ path: `${captureDir}/${theme}-${mode}.png`, animations: "disabled" });
    }

    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 768 ? 700 : 980 });
      await expect.poll(() => page.locator("html").evaluate((html) => html.scrollWidth)).toBe(width);
      await checkAction(fallback);
      const mobile = page.getByRole("navigation", { name: "Navegação principal móvel" });
      if (await mobile.isVisible()) {
        const actions = mobile.locator("a, button");
        for (const action of await actions.all()) await checkAction(action);
        const gaps = await actions.evaluateAll((items) => items.slice(1).map((item, i) =>
          item.getBoundingClientRect().left - items[i].getBoundingClientRect().right));
        expect(Math.min(...gaps)).toBeGreaterThanOrEqual(7.5);
        const create = mobile.getByRole("button", { name: "Criar" });
        if (theme === "gameboy-color") expect(await contrast(create)).toBeGreaterThanOrEqual(4.5);
      }
    }

    await page.setViewportSize({ width: 844, height: 390 });
    await checkAction(fallback);
    await expect.poll(() => page.locator("html").evaluate((html) => html.scrollWidth)).toBe(844);
    await page.setViewportSize({ width: captureWidth, height: 844 });
    await page.goto("/#/perfil/visual-ana/acervo");
    const all = page.getByRole("button", { name: /^Todos/ });
    await checkAction(all);
    if (theme === "snes" || theme === "gameboy-color") expect(await contrast(all)).toBeGreaterThanOrEqual(4.5);
    await page.getByRole("link", { name: "Conquistas", exact: true }).click();
    const achievements = page.getByRole("link", { name: "Conquistas", exact: true });
    await expect(achievements).toHaveAttribute("aria-current", "page");
    if (theme === "snes") expect(await contrast(achievements)).toBeGreaterThanOrEqual(4.5);
    await expect(page.locator(".achievement-gallery")).toBeVisible();
    if (browserName === "chromium") {
      await page.screenshot({ path: `${captureDir}/${theme}-${mode}-profile.png`, animations: "disabled" });
    }

    await page.goto("/#/perfil/visual-ana/temas");
    await expect(page.getByRole("heading", { name: "Prévia do tema" })).toBeVisible();
    await expect.poll(() => page.locator("html").evaluate((html) => html.scrollWidth)).toBe(captureWidth);
    const apply = page.getByRole("button", { name: "Aplicar tema" });
    await apply.scrollIntoViewIfNeeded();
    await expect(apply).toBeInViewport({ ratio: 1 });
    if (browserName === "chromium") {
      await page.screenshot({ path: `${captureDir}/${theme}-${mode}-preview.png`, animations: "disabled" });
      await page.goto("/#/configuracoes");
      await expect(page.getByRole("heading", { name: "Configurações" })).toBeVisible();
      await page.screenshot({ path: `${captureDir}/${theme}-${mode}-settings.png`, animations: "disabled" });
      await page.goto("/#/");
      await checkAction(page.getByRole("link", { name: "Acompanhar jogo" }));
      await page.screenshot({ path: `${captureDir}/${theme}-${mode}-home.png`, animations: "disabled" });
    }
  });
}

test("seleção móvel aplica e desfaz sem rolar, com prévia separada da escolha em uso", async ({ page }) => {
  await prepare(page, "modern", "light");
  const writes: string[] = [];
  await page.route("**/api/appearance", async route => {
    if (route.request().method() !== "PUT") return route.fallback();
    const { consoleTheme } = route.request().postDataJSON();
    writes.push(consoleTheme ?? "modern");
    await route.fulfill({ json: { ...defaultAppearance, consoleTheme, mode: "light" } });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/#/configuracoes");
  await page.getByText("Aparência e temas", { exact: true }).click();
  await page.locator(".theme-entry").click();
  await expect(page.getByRole("heading", { name: "Temas", exact: true })).toBeVisible();
  const apply = page.getByRole("button", { name: "Aplicar tema" });
  await expect(apply).toBeInViewport({ ratio: 1 });
  await expect(apply).toBeDisabled();
  await expect(page.getByRole("navigation", { name: "Navegação principal móvel" })).toBeHidden();

  await page.getByRole("button", { name: "Super Nintendo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Arcade Moderno, em uso" })).toBeVisible();
  await expect(page.getByText("Prévia · Ainda não aplicada")).toBeVisible();
  expect(writes).toEqual([]);
  await expect(apply).toBeInViewport({ ratio: 1 });
  await apply.click();
  await expect(page.getByText("Tema aplicado.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Super Nintendo, em uso" })).toBeVisible();
  expect(writes).toEqual(["snes"]);

  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.getByText("Tema anterior restaurado.")).toBeVisible();
  expect(writes).toEqual(["snes", "modern"]);
  await page.getByRole("button", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Ampliar prévia" }).click();
  await expect(page.getByRole("dialog", { name: "Arcade Moderno · Perfil" })).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.getByRole("button", { name: "Mega Drive", exact: true }).click();
  await expect(page.getByText("Tema anterior restaurado.")).toHaveCount(0);
  await expect(apply).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page).toHaveURL(/#\/configuracoes$/);
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "modern");
  expect(writes).toEqual(["snes", "modern"]);
});

test("prévia dos temas mostra o jogo atual e a capa real com uma consulta compartilhada", async ({ page }) => {
  await prepare(page, "modern", "light");
  let reads = 0;
  let responseStatus = 200;
  let game = {
    id: 42, title: "Corrida do Horizonte", year: 1998, platform: "PlayStation", month: "2026-12",
    details: JSON.stringify({ cover: "/icon.svg" }), participation: "{}", participants: 2,
  };
  await page.route("**/api/cycles/current", route => {
    reads++;
    return route.fulfill({ status: responseStatus, json: responseStatus === 200 ? game : { error: "Indisponível" } });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  const url = "/#/perfil/visual-ana/temas";
  await page.goto(url);
  const preview = page.locator(".theme-preview-gesture .theme-preview-page");
  await expect(preview.locator(".month-card h2")).toHaveText(game.title);
  await expect(preview.locator(".month-content")).toContainText("1998 · PlayStation");
  await expect(preview.locator(".game-cover img")).toHaveAttribute("src", "/icon.svg");
  await expect(preview.locator(".game-cover img")).toHaveAttribute("alt", "Capa de Corrida do Horizonte");
  await expect.poll(() => preview.locator(".game-cover img").evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(preview.locator(".platform-media")).toHaveAttribute("data-media", "disc");
  await expect(preview.locator(".media-shell")).toHaveAttribute("src", "/design/game-media/disc.png");
  await expect(preview.locator(".game-cover img")).toHaveCSS("object-fit", "cover");
  for (const label of Object.values(consoleThemes).map(theme => theme.name)) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(preview.locator(".month-card h2")).toHaveText(game.title);
    await expect(preview.locator(".game-cover img")).toHaveAttribute("src", "/icon.svg");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  }
  await page.getByRole("button", { name: "Escuro", exact: true }).click();
  await page.getByRole("button", { name: "Ampliar prévia" }).click();
  const expanded = page.getByRole("dialog", { name: "Mega Drive · Início" });
  await expect(expanded.locator(".month-card h2")).toHaveText(game.title);
  await expect(expanded.locator(".game-cover img")).toHaveAttribute("src", "/icon.svg");
  await expanded.getByRole("button", { name: "Fechar" }).click();
  await page.getByRole("button", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Início", exact: true }).click();
  await expect(preview.locator(".month-card h2")).toHaveText(game.title);
  expect(reads).toBe(1);

  await page.goto("/#/");
  await expect(page.locator(".month-card h2")).toHaveText(game.title);
  await page.goto(url);
  await expect(preview.locator(".month-card h2")).toHaveText(game.title);
  expect(reads).toBe(1);

  game = { ...game, id: 43, title: "Outro jogo do mês", platform: "Mega Drive", year: 1994, details: "{}" };
  await page.reload();
  await expect(preview.locator(".month-card h2")).toHaveText(game.title);
  await expect(preview.locator(".game-cover img")).toHaveCount(0);
  await expect(preview.locator(".game-cover")).toBeVisible();
  await expect(preview.locator(".game-cover")).toContainText(game.title);

  responseStatus = 404;
  await page.reload();
  await expect(preview).toContainText("O próximo jogo ainda será escolhido.");
  await expect(preview.locator(".game-cover img")).toHaveCount(0);
  responseStatus = 503;
  await page.reload();
  await expect(preview).toContainText("Jogo do mês temporariamente indisponível.");
  await expect(preview.locator(".game-cover img")).toHaveCount(0);
});

test("preserva links legados, seções privadas, filtros e o compositor", async ({ page }) => {
  const calls = await prepare(page, "modern", "dark");
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/#/perfil/visual-ana/jornada");
  await expect(page).toHaveURL(/\/perfil\/visual-ana\/conquistas$/);
  const gallery = page.locator(".achievement-gallery");
  await expect(gallery.getByRole("button")).toHaveCount(badges.length);
  await page.getByRole("button", { name: "Obtidas" }).click();
  await expect(gallery.getByRole("button")).toHaveCount(1);
  await page.locator(".journey-filter-panel summary").click();
  await page.getByRole("combobox", { name: /^Situação/ }).selectOption("locked");
  await expect(gallery.getByRole("button")).toHaveCount(badges.length - 1);
  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(gallery.getByRole("button")).toHaveCount(badges.length);
  await expect(page.locator(".journey-level")).toContainText("25 XP");
  expect(calls).not.toContain("/api/progression/sync");

  await page.goto("/#/salvos");
  await expect(page).toHaveURL(/\/perfil\/visual-ana\/publicacoes\/salvas$/);
  await expect(page.getByRole("link", { name: "Salvas", exact: true })).toHaveAttribute("aria-current", "page");
  expect(calls).toContain("/api/posts");
  const before = calls.filter((path) => path === "/api/progression").length;
  await page.goto("/#/perfil/visitante/conquistas");
  await expect(page.getByRole("region", { name: "Conquistas" })).toBeVisible();
  await expect(page.getByText("Histórico de XP", { exact: true })).toHaveCount(0);
  await page.goto("/#/perfil/visitante/salvos");
  await expect(page).toHaveURL(/\/perfil\/visitante$/);
  await expect(page.getByRole("link", { name: "Salvas", exact: true })).toHaveCount(0);
  expect(calls.filter((path) => path === "/api/progression")).toHaveLength(before);

  await page.goto("/#/configuracoes");
  await expect(page.locator(".settings-group[open]")).toHaveCount(0);
  expect(calls).not.toContain("/api/push");
  await page.getByText("Minha conta", { exact: true }).click();
  await checkAction(page.getByRole("main").getByRole("link", { name: "Meu perfil", exact: true }));
  await checkAction(page.getByRole("link", { name: "Introdução ao clube", exact: true }));
  if (test.info().project.name !== "mobile-webkit") {
    await mkdir(captureDir, { recursive: true });
    await page.screenshot({ path: captureDir + "/modern-settings.png", animations: "disabled" });
  }
  await page.goto("/#/");
  await page.getByRole("button", { name: "Criar publicação", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Nova publicação" })).toBeVisible();
});

test("recompensa recebida enquanto um modal está aberto é exibida e confirmada depois", async ({ page }) => {
  await prepare(page, "modern", "dark");
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const acks: string[] = [];
  await page.route("**/api/celebrations", async (route) => {
    await gate;
    await route.fulfill({ json: [{
      id: 1, kind: "achievement", ref: "registered-1", title: "Player One",
      xp: 25, rarity: "common", description: "Cadastro concluído", destination: "#/perfil/visual-ana/conquistas",
    }] });
  });
  await page.route("**/api/celebrations/1/claim", (route) => route.fulfill({ json: { claimed: true } }));
  await page.route("**/api/celebrations/1/ack", (route) => {
    acks.push(route.request().method());
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/");
  await page.getByRole("button", { name: "Criar", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "Criar no clube" });
  await expect(modal).toBeVisible();
  const claimed = page.waitForResponse("**/api/celebrations/1/claim");
  release();
  await claimed;
  await expect(page.locator(".celebration-toast")).toHaveCount(0);
  expect(acks).toHaveLength(0);
  await modal.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(page.getByRole("link", { name: "Player One" })).toBeVisible();
  await page.getByRole("button", { name: "Fechar celebração" }).click();
  await expect.poll(() => acks).toEqual(["PUT"]);
  await expect(page.getByRole("link", { name: "Player One" })).toHaveCount(0);
});
