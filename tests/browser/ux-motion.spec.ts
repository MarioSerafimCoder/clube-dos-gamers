import { openCreate } from "../fixtures/composer";
import { test, expect } from "@playwright/test";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
const member = { id: "motion", name: "Lia", role: "member", status: "active", profile: "{}" };
const post = { id: 1, author: member.id, authorName: member.name, body: "Teste de interação",
  images: [], mentions: [], likes: 0, comments: 0, created: 1700000000 };

test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ json: path === "/api/me" ? member : path === "/api/posts" ?
      { revision: 1, next: null, items: [post] } : path === "/api/posts/1" ? post :
      path === "/api/cycles/current" ? null : [] });
  });
  await page.goto("/");
  await expect(page.locator("article.post")).toBeVisible();
});

test("Publicar acompanha o envio lento, impede repetição e recupera após falha", async ({ page }) => {
  let requests = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/posts", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    requests++;
    await gate;
    return requests === 1 ? route.fulfill({ status: 503, json: { error: "Falha simulada" } }) :
      route.fulfill({ status: 201, json: { id: 1 } });
  });
  await openCreate(page, () => page.locator(".bottom-nav .nav-publish").click());
  await page.getByRole("button", { name: "Escrever sem foto" }).click();
  const submit = page.locator(".composer-publish");
  const body = page.locator(".composer-form textarea");
  await expect(submit).toBeDisabled();
  await body.fill("Teste de interação");
  await submit.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); button.form!.requestSubmit(); });
  await expect(submit).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("button", { name: "Voltar" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.locator(".composer-dialog")).toBeVisible();
  await expect.poll(() => requests).toBe(1);
  release();
  await expect(page.getByRole("alert")).toContainText("Falha simulada");
  await expect(body).toHaveValue("Teste de interação");
  await submit.click();
  await expect(page.locator(".composer-dialog")).toHaveCount(0);
  expect(requests).toBe(2);
});

test("compositor restaura foco e rolagem, comentários acompanham o gesto só no cabeçalho", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const create = page.locator(".bottom-nav .nav-publish");
  await page.evaluate(() => { document.body.style.minHeight = "220vh"; scrollTo(0, 120); });
  await create.focus();
  await openCreate(page, () => create.click());
  const menu = page.locator(".composer-dialog");
  await expect(menu).toHaveCSS("animation-name", "panel-in");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(create).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(120);
  await page.getByRole("button", { name: /0 Comentários/ }).click();
  const comments = page.locator(".comments");
  const heading = comments.locator("h3");
  const bounds = (await heading.boundingBox())!;
  await page.mouse.move(bounds.x + 4, bounds.y + 4);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 5, bounds.y + 70, { steps: 4 });
  await expect(comments).toHaveCSS("translate", "0px 66px");
  await page.mouse.up();
  await expect(comments).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openCreate(page, () => create.click());
  await expect(menu).toHaveCSS("animation-name", "none");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});

test("offline mantém o feed e anuncia a falha apenas sob demanda", async ({ page, context }) => {
  await context.setOffline(true);
  const indicator = page.locator(".pull-indicator");
  await expect(indicator).toHaveCSS("opacity", "0");
  await page.locator(".refresh-access").press("Enter");
  await expect(indicator).toHaveAccessibleName(/Verifique a conexão/);
  await expect(page.locator("article.post")).toBeVisible();
});
