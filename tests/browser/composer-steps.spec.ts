import { expect, test, type Page } from "@playwright/test";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });

async function prepare(page: Page, baseURL: string | undefined, email: string) {
  if (!baseURL) throw Error("URL local ausente");
  const origin = new URL(baseURL).origin;
  await page.context().route(url => url.origin !== origin, route => route.abort());
  const registration = await page.request.post("/api/register", {
    headers: { Origin: origin },
    data: { name: "Pessoa de teste", email, password: "senha-local-e2e-123456!" },
  });
  expect(registration.ok()).toBeTruthy();
  await page.goto("/");
  await page.getByRole("button", { name: "Criar", exact: true }).click();
  await page.getByRole("dialog", { name: "Criar no clube" })
    .getByRole("button", { name: /Publicar no feed/ }).click();
  await expect(page.getByRole("dialog", { name: "Nova publicação" })).toBeVisible();
}

test("Publicação de texto percorre galeria e finalização", async ({ page, baseURL }) => {
  await prepare(page, baseURL, "composer-text@example.test");
  const dialog = page.getByRole("dialog", { name: "Nova publicação" });
  const steps = dialog.getByRole("navigation", { name: "Etapas da publicação" });
  const writes: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" && /\/api\/(images|posts)$/.test(new URL(request.url()).pathname))
      writes.push(new URL(request.url()).pathname);
  });
  await expect(steps.locator('[aria-current="step"]')).toHaveText(/Galeria/);
  await dialog.getByRole("button", { name: "Continuar sem foto" }).click();
  await expect(steps.locator('[aria-current="step"]')).toHaveText(/Finalização/);
  const body = dialog.getByLabel("O que você anda jogando?");
  await body.fill("Uma descoberta sintética do clube.");
  expect(writes).toEqual([]);
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect(steps.locator('[aria-current="step"]')).toHaveText(/Galeria/);
  await dialog.getByRole("button", { name: "Continuar sem foto" }).click();
  await expect(body).toHaveValue("Uma descoberta sintética do clube.");
  const response = page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/posts");
  await dialog.getByRole("button", { name: "Publicar", exact: true }).click();
  const created = await response;
  expect(created.status()).toBe(201);
  expect(created.request().postDataJSON()).toMatchObject({ body: "Uma descoberta sintética do clube.", images: [] });
  await expect(dialog).toHaveCount(0);
  expect(writes).toEqual(["/api/posts"]);
  await expect(page.locator("article.post").getByText("Uma descoberta sintética do clube.", { exact: true })).toBeVisible();
});

test("Fotos podem ser editadas, removidas e preservadas ao voltar antes de publicar", async ({ page, baseURL }) => {
  await prepare(page, baseURL, "composer-photos@example.test");
  const dialog = page.getByRole("dialog", { name: "Nova publicação" });
  const writes: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" && /\/api\/(images|posts)$/.test(new URL(request.url()).pathname))
      writes.push(new URL(request.url()).pathname);
  });
  await dialog.getByLabel("Adicionar fotos").setInputFiles(["tests/fixtures/gameplay.png", "tests/fixtures/photo.jpg"]);
  await dialog.getByRole("button", { name: "Avançar" }).click();
  await dialog.getByRole("button", { name: "Editar foto 1" }).click();
  await dialog.getByRole("button", { name: "Girar foto à direita" }).click();
  const preview = dialog.getByAltText("Prévia da foto 1");
  const dimensions = () => preview.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]);
  await expect.poll(dimensions).toEqual([160, 344]);
  await dialog.getByRole("button", { name: "Restaurar foto original" }).click();
  await expect.poll(dimensions).toEqual([344, 160]);
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect(dialog.getByAltText("Foto 2")).toBeVisible();
  await dialog.getByRole("button", { name: "Avançar" }).click();
  await dialog.getByRole("button", { name: "Editar foto 2" }).click();
  await dialog.getByRole("button", { name: "Remover foto 2" }).click();
  await dialog.getByRole("button", { name: "Avançar" }).click();
  await dialog.getByLabel("O que você anda jogando?").fill("Legenda sintética da foto.");
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect(dialog.getByRole("button", { name: "Remover foto 2" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Avançar" }).click();
  await expect(dialog.getByLabel("O que você anda jogando?")).toHaveValue("Legenda sintética da foto.");
  expect(writes).toEqual([]);
  const response = page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/posts");
  await dialog.getByRole("button", { name: "Publicar", exact: true }).click();
  const created = await response;
  expect(created.status()).toBe(201);
  expect(created.request().postDataJSON()).toMatchObject({ body: "Legenda sintética da foto." });
  expect(created.request().postDataJSON().images).toHaveLength(1);
  await expect(dialog).toHaveCount(0);
  expect(writes).toEqual(["/api/images", "/api/posts"]);
});
