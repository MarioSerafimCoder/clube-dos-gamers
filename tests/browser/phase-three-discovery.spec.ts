import { expect, test } from "@playwright/test";
import { fixture } from "../fixtures/navigation";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce" });

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route(url => url.origin !== origin, route => route.abort());
  await fixture(page);
});

test("Arcade Moderno · menu de perfil oferece edição, conta e temas em um nível", async ({ page }, info) => {
  await page.goto("/#/perfil/navigation-a");
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "modern");
  const opener = page.getByRole("button", { name: "Opções do perfil" });
  const menu = page.getByRole("dialog", { name: "Opções do perfil" });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await opener.tap();
    await expect(menu.getByRole("button", { name: "Editar perfil" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Configurações da conta" })).toBeVisible();
    await expect(menu.getByRole("link", { name: /^Temas/ })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Administração" })).toHaveCount(0);
    const targets = menu.locator(".profile-option-list > :is(a, button)");
    expect(await targets.evaluateAll(items => items.every(item => {
      const box = item.getBoundingClientRect();
      return box.height >= 44 && box.width >= 44 && box.left >= 0 && box.right <= innerWidth;
    }))).toBe(true);
    await menu.screenshot({ path: info.outputPath(`perfil-opcoes-${width}.png`) });
    await menu.getByRole("button", { name: "Fechar", exact: true }).tap();
    await expect(menu).toBeHidden();
    await expect(opener).toBeFocused();
  }
  await opener.tap();
  await menu.getByRole("button", { name: "Editar perfil" }).tap();
  const edit = page.getByRole("dialog", { name: "Seu espaço no clube" });
  await expect(edit.getByLabel("Nome", { exact: true })).toBeVisible();
  await edit.getByRole("button", { name: "Fechar", exact: true }).tap();
  await opener.tap();
  await menu.getByRole("link", { name: "Configurações da conta" }).tap();
  await expect(page.getByRole("heading", { name: "Configurações", exact: true })).toBeVisible();
  await page.goBack();
  await expect(opener).toBeVisible();
  await expect(menu).toBeHidden();
  await opener.tap();
  await menu.getByRole("link", { name: /^Temas/ }).tap();
  await expect(page.getByRole("heading", { name: "Temas", exact: true })).toBeVisible();
  await page.goBack();
  await expect(opener).toBeVisible();
  await expect(menu).toBeHidden();
});

test("Arcade Moderno · estados vazios apresentam destinos contextuais e respeitam o titular", async ({ page }, info) => {
  const privateReads: string[] = [];
  await page.route(/\/api\/posts(?:\?.*)?$/, route => route.fulfill({ json: { items: [], next: null, revision: 1 } }));
  await page.route(/\/api\/collection(?:\?.*)?$/, route => {
    privateReads.push(route.request().url());
    return route.fulfill({ json: { items: [], next: null, counts: { all: 0, want: 0, favorite: 0 } } });
  });
  await page.route(/\/api\/memories(?:\?.*)?$/, route => route.fulfill({ json: { items: [], next: null } }));
  await page.route("**/api/memories/options", route => route.fulfill({ json: { albums: [], games: [], meetings: [] } }));
  await page.goto("/#/perfil/navigation-a");
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "modern");
  await page.getByRole("button", { name: "Criar publicação" }).tap();
  const composer = page.getByRole("dialog", { name: "Nova publicação" });
  await expect(composer.getByRole("button", { name: "Escrever sem foto" })).toBeVisible();
  await composer.getByRole("button", { name: "Fechar", exact: true }).tap();
  await page.goto("/#/perfil/navigation-a/acervo");
  await expect(page.getByRole("heading", { name: "Meus jogos" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cartas", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Listas", exact: true })).toBeVisible();
  const explore = page.getByRole("link", { name: "Explorar jogos" });
  await expect(explore).toBeVisible();
  await page.screenshot({ path: info.outputPath("meus-jogos-vazio.png") });
  await explore.tap();
  await expect(page.getByRole("link", { name: "Acervo do clube", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Meus jogos" })).toBeVisible();
  await page.goto("/#/perfil/other-a/acervo");
  const readsBefore = privateReads.length;
  await expect(page.getByText("Este integrante ainda não compartilhou listas.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cartas", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Explorar jogos" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Opções do perfil" })).toHaveCount(0);
  await page.getByRole("link", { name: "Publicações", exact: true }).tap();
  await expect(page.getByText("Ainda não há publicações.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Criar publicação" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Salvas", exact: true })).toHaveCount(0);
  expect(privateReads).toHaveLength(readsBefore);
  await page.goto("/#/memorias");
  const meetings = page.getByRole("link", { name: "Ver encontros" });
  await expect(meetings).toBeVisible();
  await meetings.tap();
  await expect(page).toHaveURL(/#\/encontros$/);
});
