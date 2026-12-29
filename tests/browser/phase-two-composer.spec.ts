import { expect, test, type Page } from "@playwright/test";
import { uniqueTestEmail } from "../fixtures/identity";
import { openCreate } from "../fixtures/composer";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, hasTouch: true });

async function prepare(page: Page, baseURL: string | undefined) {
  const origin = new URL(baseURL!).origin;
  expect(new URL(origin).hostname).toBe("127.0.0.1");
  await page.context().route(url => url.origin !== origin, route => route.abort());
  const registration = await page.request.post("/api/register", {
    headers: { Origin: origin },
    data: { name: "Pessoa sintética", email: uniqueTestEmail("phase-two-composer@example.test"), password: "senha-local-e2e-123456!" },
  });
  expect(registration.ok()).toBeTruthy();
  await page.route("**/api/members", route => route.fulfill({ json: Array.from({ length: 11 }, (_, index) => ({
    id: "synthetic-" + index, name: `Integrante sintético ${index + 1}`, profile: "{}",
  })) }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "modern");
}

test("Arcade Moderno · cancelar seletor, escrever texto e voltar preserva rascunho e foco", async ({ page, baseURL }, testInfo) => {
  await prepare(page, baseURL);
  const create = page.getByRole("button", { name: "Criar", exact: true });
  const dialog = await openCreate(page, () => create.tap());
  const write = dialog.getByRole("button", { name: "Escrever sem foto" });
  await expect(write).toBeVisible();
  expect((await write.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await write.tap();
  await expect(dialog.getByRole("heading", { name: "Finalizar publicação" })).toBeFocused();
  const body = dialog.getByLabel("O que você anda jogando?");
  await body.fill("Rascunho sintético preservado");
  await page.goBack();
  await expect(write).toBeVisible();
  await expect(dialog.getByText("Seu rascunho de texto será retomado ao continuar.")).toBeVisible();
  await write.tap();
  await expect(body).toHaveValue("Rascunho sintético preservado");
  await page.screenshot({ path: testInfo.outputPath("composer-rascunho.png") });
  await page.goBack();
  await expect(write).toBeVisible();
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(create).toBeFocused();
});

test("Arcade Moderno · valida link e menções antes de qualquer envio de foto", async ({ page, baseURL }, testInfo) => {
  await prepare(page, baseURL);
  const writes: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" && /\/api\/(images|posts)$/.test(new URL(request.url()).pathname)) writes.push(request.url());
  });
  const dialog = await openCreate(page, undefined, ["tests/fixtures/gameplay.png"]);
  await dialog.getByRole("button", { name: "Avançar" }).tap();
  const body = dialog.getByLabel("O que você anda jogando?");
  await body.fill("Legenda sintética");
  await dialog.getByRole("button", { name: "Link", exact: true }).tap();
  const link = dialog.getByLabel("Link (opcional)");
  await link.fill("ftp://example.test/jogo");
  await dialog.getByRole("button", { name: "Compartilhar", exact: true }).tap();
  await expect(dialog.getByText(/Informe um endereço completo/)).toBeVisible();
  await expect(link).toHaveAttribute("aria-invalid", "true");
  expect(writes).toEqual([]);
  await link.fill("https://example.test/jogo");
  await expect(link).toHaveAttribute("aria-invalid", "false");
  const mentionTool = dialog.getByRole("button", { name: "Mencionar", exact: true });
  await mentionTool.tap();
  const choices = dialog.getByRole("checkbox");
  await expect(choices).toHaveCount(11);
  for (const choice of await choices.all()) await choice.check();
  await expect(dialog.getByText("Escolha até dez integrantes.")).toBeVisible();
  await dialog.getByRole("button", { name: "Compartilhar", exact: true }).tap();
  expect(writes).toEqual([]);
  await expect(body).toHaveValue("Legenda sintética");
  await expect(link).toHaveValue("https://example.test/jogo");
  await dialog.getByText("Escolha até dez integrantes.").scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("composer-validacao.png") });
  await choices.last().uncheck();
  await expect(dialog.getByText("Escolha até dez integrantes.")).toHaveCount(0);
  await mentionTool.tap();
  await mentionTool.tap();
  await expect(dialog.locator('input[name="mentions"]:checked')).toHaveCount(10);
  expect(writes).toEqual([]);
});
