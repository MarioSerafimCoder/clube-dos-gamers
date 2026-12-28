import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { openCreate } from "../fixtures/composer";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });

async function prepare(page: Page, baseURL: string | undefined, email: string) {
  if (!baseURL) throw Error("URL local ausente");
  const origin = new URL(baseURL).origin;
  await page.context().route(url => url.origin !== origin, route => route.abort());
  const registration = await page.request.post("/api/register", {
    headers: { Origin: origin },
    data: { name: "Pessoa de teste", email: email.replace("@", `-${randomUUID()}@`), password: "senha-local-e2e-123456!" },
  });
  expect(registration.ok()).toBeTruthy();
  await page.goto("/");
  const dialog = await openCreate(page);
  await expect(dialog).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Criar no clube" })).toHaveCount(0);
  return dialog;
}

test("Publicação de texto percorre galeria e finalização", async ({ page, baseURL }) => {
  const dialog = await prepare(page, baseURL, "composer-text@example.test");
  const text = `Uma descoberta sintética do clube ${randomUUID()}.`;
  const steps = dialog.getByRole("navigation", { name: "Etapas da publicação" });
  const writes: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" && /\/api\/(images|posts)$/.test(new URL(request.url()).pathname))
      writes.push(new URL(request.url()).pathname);
  });
  await expect(steps.locator('[aria-current="step"]')).toHaveText("Galeria");
  await expect(steps.getByRole("listitem")).toHaveText(["Galeria", "Edição", "Finalização"]);
  await dialog.getByRole("button", { name: "Avançar" }).click();
  await expect(steps.locator('[aria-current="step"]')).toHaveText("Finalização");
  const body = dialog.getByLabel("O que você anda jogando?");
  await body.fill(text);
  await dialog.getByRole("button", { name: "Link", exact: true }).click();
  await dialog.getByLabel("Link (opcional)").fill("https://example.test/jogo");
  expect(writes).toEqual([]);
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect(steps.locator('[aria-current="step"]')).toHaveText("Galeria");
  await dialog.getByRole("button", { name: "Avançar" }).click();
  await expect(body).toHaveValue(text);
  await expect(dialog.getByLabel("Link (opcional)")).toHaveValue("https://example.test/jogo");
  await dialog.getByRole("button", { name: "Link", exact: true }).click();
  const response = page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/posts");
  await dialog.getByRole("button", { name: "Compartilhar", exact: true }).click();
  const created = await response;
  expect(created.status()).toBe(201);
  expect(created.request().postDataJSON()).toMatchObject({ body: text, images: [] });
  await expect(dialog).toHaveCount(0);
  expect(writes).toEqual(["/api/posts"]);
  await expect(page.locator("article.post").getByText(text, { exact: true })).toBeVisible();
});

test("Recorte altera a imagem e permanece ao voltar e avançar", async ({ page, baseURL }) => {
  const dialog = await prepare(page, baseURL, "composer-photos@example.test");
  const writes: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" && /\/api\/(images|posts)$/.test(new URL(request.url()).pathname))
      writes.push(new URL(request.url()).pathname);
  });
  await dialog.getByLabel("Adicionar fotos").setInputFiles(["tests/fixtures/gameplay.png", "tests/fixtures/photo.jpg"]);
  await dialog.getByRole("button", { name: "Avançar" }).click();
  await dialog.getByRole("button", { name: "Editar foto 1" }).click();
  await dialog.getByRole("button", { name: "Recortar foto" }).click();
  await dialog.getByLabel("Proporção").selectOption({ label: "Quadrado" });
  await dialog.getByRole("button", { name: "Aplicar recorte" }).click();
  const preview = dialog.getByAltText("Prévia da foto 1");
  const dimensions = () => preview.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]);
  await expect.poll(async () => {
    const [width, height] = await dimensions();
    return width > 0 && width === height;
  }).toBeTruthy();
  const cropped = await dimensions();
  await dialog.getByRole("button", { name: "Avançar" }).click();
  const body = dialog.getByLabel("O que você anda jogando?");
  await body.fill("Legenda sintética da foto.");
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect.poll(dimensions).toEqual(cropped);
  await dialog.getByRole("button", { name: "Editar foto 2" }).click();
  await dialog.getByRole("button", { name: "Remover foto 2" }).click();
  await dialog.getByRole("button", { name: "Avançar" }).click();
  await expect(body).toHaveValue("Legenda sintética da foto.");
  await expect.poll(() => dialog.getByAltText("Prévia da publicação").evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual(cropped);
  expect(writes).toEqual([]);
  const response = page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/posts");
  await dialog.getByRole("button", { name: "Compartilhar", exact: true }).click();
  const created = await response;
  expect(created.status()).toBe(201);
  expect(created.request().postDataJSON()).toMatchObject({ body: "Legenda sintética da foto." });
  expect(created.request().postDataJSON().images).toHaveLength(1);
  await expect(dialog).toHaveCount(0);
  expect(writes).toEqual(["/api/images", "/api/posts"]);
});

test("Cancelar recorte preserva foto e restauração recupera original", async ({ page, baseURL }) => {
  const dialog = await prepare(page, baseURL, "composer-cancel-crop@example.test");
  await dialog.getByLabel("Adicionar fotos").setInputFiles("tests/fixtures/gameplay.png");
  await dialog.getByRole("button", { name: "Avançar" }).click();
  const preview = dialog.getByAltText("Prévia da foto 1");
  const dimensions = () => preview.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]);
  await expect.poll(dimensions).toEqual([344, 160]);
  await dialog.getByRole("button", { name: "Recortar foto" }).click();
  await dialog.getByLabel("Proporção").selectOption({ label: "Quadrado" });
  await dialog.getByRole("button", { name: "Cancelar recorte" }).click();
  await expect.poll(dimensions).toEqual([344, 160]);
  await dialog.getByRole("button", { name: "Girar foto à direita" }).click();
  await expect.poll(dimensions).toEqual([160, 344]);
  await dialog.getByRole("button", { name: "Restaurar foto original" }).click();
  await expect.poll(dimensions).toEqual([344, 160]);
});


test("Criar aceita fotos diretamente e abre a edição", async ({ page, baseURL }) => {
  if (!baseURL) throw Error("URL local ausente");
  const origin = new URL(baseURL).origin;
  await page.context().route(url => url.origin !== origin, route => route.abort());
  const registration = await page.request.post("/api/register", {
    headers: { Origin: origin },
    data: { name: "Pessoa de teste", email: `composer-direct-${randomUUID()}@example.test`, password: "senha-local-e2e-123456!" },
  });
  expect(registration.ok()).toBeTruthy();
  await page.goto("/");
  const dialog = await openCreate(page, undefined, ["tests/fixtures/gameplay.png", "tests/fixtures/photo.jpg"]);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("navigation", { name: "Etapas da publicação" }).locator('[aria-current="step"]')).toHaveText("Edição");
  await expect(dialog.getByRole("button", { name: "Editar foto 2" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Criar no clube" })).toHaveCount(0);
});
