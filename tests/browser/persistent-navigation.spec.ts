import { test, expect, type Page } from "@playwright/test";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
import { fixture } from "../fixtures/navigation";
async function go(page: Page, route: string) {
  await page.evaluate(route => { location.hash = route; }, route);
}
const own = (page: Page) => page.locator('[data-retained-section="profile"]');

for (const useStorageFallback of [false, true]) {
  test(`logout entre abas antes da resposta do servidor · ${useStorageFallback ? "storage" : "BroadcastChannel"}`, async ({ page, context }) => {
    await context.addInitScript(fallback => {
      Object.defineProperty(window, "indexedDB", { value: undefined });
      if (fallback) Object.defineProperty(window, "BroadcastChannel", { value: undefined });
    }, useStorageFallback);
    const other = await context.newPage();
    await fixture(page);
    const { calls } = await fixture(other);
    let complete!: () => void;
    const pendingLogout = new Promise<void>(resolve => { complete = resolve; });
    await page.route("**/api/auth/sign-out", async route => {
      await pendingLogout;
      await route.fulfill({ json: { success: true } });
    });
    try {
      await Promise.all([page.goto("/#/configuracoes"), other.goto("/")]);
      await expect(other.locator("article.post:visible").first()).toBeVisible();
      const previousChecks = calls.filter(call => call === "GET /api/me").length;
      const dispatched = page.waitForRequest("**/api/auth/sign-out");
      await page.getByRole("button", { name: "Sair da conta", exact: true }).click();
      await dispatched;
      await expect(other.locator(".auth-form")).toBeVisible();
      await expect(other.locator("article.post")).toHaveCount(0);
      expect(calls.filter(call => call === "GET /api/me")).toHaveLength(previousChecks);
      complete();
      await expect(page.locator(".auth-form")).toBeVisible();
    } finally {
      complete();
      await other.close();
    }
  });
}

test("Activity conserva DOM, imagem e estado sem consultas recentes; descarte libera a sessão", async ({ page }) => {
  const { calls } = await fixture(page);
  await page.goto("/");
  await expect(page.locator("article.post:visible").first()).toBeVisible();
  expect(await page.locator("[data-retained-section]").count()).toBe(0);
  await go(page, "/perfil/navigation-a");
  await expect(own(page).locator(".credential-progress")).toBeVisible();
  const image = own(page).locator(".profile-post-tile img").first();
  await expect(image).toHaveAttribute("src", /^\/api\/images\//);
  const node = await own(page).locator(".profile-credential").elementHandle();
  const blob = await image.getAttribute("src");
  const before = calls.filter(path => path.includes("/api/posts?") || path.includes("progress-summary")).length;
  await go(page, "/");
  await expect(own(page)).toHaveAttribute("inert", "");
  await expect(own(page)).toHaveAttribute("aria-hidden", "true");
  await go(page, "/jogos");
  await expect(page.locator(".games-tabs:visible")).toBeVisible();
  await go(page, "/clube");
  await expect(page.locator(".club-members-grid:visible").first()).toBeVisible();
  await go(page, "/perfil/navigation-a");
  await expect(own(page)).toBeVisible();
  expect(await page.evaluate(node => document.querySelector('[data-retained-section="profile"] .profile-credential') === node, node)).toBe(true);
  await expect(image).toHaveAttribute("src", blob!);
  expect(await page.evaluate(() => (window as any).navigationURLs.created.size)).toBe(0);
  expect(calls.filter(path => path.includes("/api/posts?") || path.includes("progress-summary")).length).toBe(before);
  expect(await page.locator("[data-retained-section]").count()).toBe(3);
  const queries = calls.filter(path => path.includes("/api/posts") || path.includes("/api/cycles/current")).length;
  await page.clock.install();
  await page.clock.fastForward(61000);
  expect(calls.filter(path => path.includes("/api/posts") || path.includes("/api/cycles/current")).length).toBe(queries);
  await go(page, "/configuracoes");
  await page.getByRole("button", { name: "Sair da conta", exact: true }).click();
  await expect(page.locator(".auth-form")).toBeVisible();
  await expect(page.locator("[data-retained-section], article.post")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).navigationURLs.created.size)).toBe(0);
});

test("Collection preserva filtro, página e scroll ao voltar da ficha e após trocar de aba", async ({ page }) => {
  const { calls } = await fixture(page);
  await page.goto("/#/perfil/navigation-a/acervo");
  await page.getByRole("button", { name: /^Favoritos/ }).click();
  await page.getByRole("button", { name: "Próximos jogos" }).click();
  await expect(page.locator(".collection-game").first()).toContainText("Navigation game 31");
  const before = calls.filter(path => path.includes("/api/collection")).length;
  await page.evaluate(() => window.scrollTo(0, 700));
  await go(page, "/jogo/31");
  await expect(page.locator(".game-detail:visible")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("button", { name: /^Favoritos/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".collection-game:visible").first()).toContainText("Navigation game 31");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(700);
  await go(page, "/perfil/navigation-a");
  await expect(own(page).locator(".profile-post-grid")).toBeVisible();
  await go(page, "/perfil/navigation-a/acervo");
  await expect(page.getByRole("button", { name: /^Favoritos/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".collection-game:visible").first()).toContainText("Navigation game 31");
  expect(calls.filter(path => path.includes("/api/collection")).length).toBe(before);
});

test("usePaged retém páginas e a aba selecionada; perfis externos são descartados por identidade", async ({ page }) => {
  await fixture(page);
  await page.goto("/#/jogos/acervo");
  await page.getByRole("button", { name: "Carregar mais jogos" }).click();
  await expect(page.locator(".game-tile:visible")).toHaveCount(60);
  await go(page, "/clube");
  await expect(page.locator(".club-members-grid:visible").first()).toBeVisible();
  await page.getByRole("navigation", { name: "Navegação principal móvel" }).getByRole("link", { name: "Jogos", exact: true }).click();
  await expect(page).toHaveURL(/#\/jogos\/acervo$/);
  await expect(page.locator(".game-tile:visible")).toHaveCount(60);
  await go(page, "/perfil/other-a");
  await expect(page.getByRole("heading", { name: "other-a", exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 200));
  const savedScroll = await page.evaluate(() => window.scrollY);
  expect(savedScroll).toBeGreaterThan(0);
  await go(page, "/perfil/other-b");
  await expect(page.getByRole("heading", { name: "other-b", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "other-a", exact: true })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "other-a", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(savedScroll);
  expect(await page.locator("[data-retained-section]").count()).toBeLessThanOrEqual(3);
});

for (const status of [403, 404]) test(`${status} de uma operação não encerra sessão; filiação perdida limpa todas as telas`, async ({ page }) => {
  const { state } = await fixture(page);
  await page.goto("/#/perfil/navigation-a");
  await expect(own(page).locator(".credential-progress")).toBeVisible();
  state.denied = status;
  await go(page, "/clube");
  await expect(page.getByText("Access denied", { exact: true })).toBeVisible();
  await expect(page.locator(".auth-form")).toHaveCount(0);
  expect(await own(page).count()).toBe(1);
  state.denied = 403; state.membership = true;
  await page.getByRole("button", { name: "Tentar novamente", exact: true }).first().click();
  await expect(page.locator(".auth-form")).toBeVisible();
  await expect(page.locator("[data-retained-section], article.post")).toHaveCount(0);
});

for (const status of [200, 401]) test(`resposta antiga ${status}, mesmo ignorando AbortSignal, não restaura conteúdo nem encerra outra conta`, async ({ page }) => {
  const { calls, state } = await fixture(page);
  state.delayProgress = true; state.lateStatus = status;
  await page.addInitScript(() => {
    const fetchOriginal = window.fetch.bind(window);
    window.fetch = (input, init) => fetchOriginal(input, String(input).includes("navigation-a/progress-summary") ? { ...init, signal: undefined } : init);
  });
  await page.goto("/#/perfil/navigation-a");
  await expect.poll(() => calls.some(path => path.includes("navigation-a/progress-summary"))).toBe(true);
  await go(page, "/configuracoes");
  await page.getByRole("button", { name: "Sair da conta", exact: true }).click();
  await page.getByLabel("E-mail", { exact: true }).fill("navigation@example.test");
  await page.getByLabel("Senha", { exact: true }).fill("local-navigation-123!");
  await page.getByRole("button", { name: "Entrar no clube", exact: true }).click();
  await expect(page.locator("article.post:visible").first()).toBeVisible();
  await go(page, "/perfil/navigation-b");
  await expect(page.getByRole("heading", { name: "navigation-b", exact: true })).toBeVisible();
  state.release();
  await page.waitForTimeout(100);
  await expect(page.getByRole("heading", { name: "navigation-b", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "navigation-a", exact: true })).toHaveCount(0);
  await expect(own(page).locator(".credential-progress")).toBeVisible();
});

test("o servidor distingue aprovação de filiação e recusa acesso sem sessão", async ({ request, baseURL }) => {
  const registration = await request.post("/api/register", { headers: { Origin: baseURL! }, data: { name: "Navigation pending", email: "navigation@pending.invalid", password: "local-navigation-123!" } });
  expect(registration.ok()).toBe(true);
  const response = await request.get("/api/posts");
  expect(response.status()).toBe(403);
  expect((await response.json()).code).toBe("member_inactive");
});

test("dispensar o diálogo durante troca de aba não reabre o painel ao retornar", async ({ page }) => {
  await fixture(page);
  await page.goto("/#/perfil/navigation-a");
  const settings = page.getByRole("button", { name: "Configurações do perfil" });
  await settings.click();
  const dialog = page.getByRole("dialog", { name: "Configurações do perfil" });
  await dialog.getByRole("button", { name: "Fechar", exact: true }).evaluate((button: HTMLButtonElement) => {
    button.click();
    location.hash = "/";
  });
  await expect(page.locator(".home-route")).toBeVisible();
  await go(page, "/perfil/navigation-a");
  await expect(own(page)).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await settings.click({ timeout: 3000 });
  await expect(dialog).toBeVisible();
});
