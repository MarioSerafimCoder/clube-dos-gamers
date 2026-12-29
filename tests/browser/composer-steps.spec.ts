import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { uniqueTestEmail } from "../fixtures/identity";
import { openCreate } from "../fixtures/composer";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });

async function prepare(page: Page, baseURL: string | undefined, email: string) {
  if (!baseURL) throw Error("URL local ausente");
  const origin = new URL(baseURL).origin;
  await page.context().route(url => url.origin !== origin, route => route.abort());
  const registration = await page.request.post("/api/register", {
    headers: { Origin: origin },
    data: { name: "Pessoa de teste", email: uniqueTestEmail(email), password: "senha-local-e2e-123456!" },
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
  await dialog.getByRole("button", { name: "Escrever sem foto" }).click();
  await expect(steps.locator('[aria-current="step"]')).toHaveText("Finalização");
  const body = dialog.getByLabel("O que você anda jogando?");
  await body.fill(text);
  await dialog.getByRole("button", { name: "Link", exact: true }).click();
  await dialog.getByLabel("Link (opcional)").fill("https://example.test/jogo");
  expect(writes).toEqual([]);
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect(steps.locator('[aria-current="step"]')).toHaveText("Galeria");
  await dialog.getByRole("button", { name: "Escrever sem foto" }).click();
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

test("Arrastar a foto altera o recorte publicado e preserva o enquadramento ao voltar", async ({ page, baseURL, browserName }) => {
  const dialog = await prepare(page, baseURL, "composer-photos@example.test");
  const writes: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" && /\/api\/(images|posts)$/.test(new URL(request.url()).pathname))
      writes.push(new URL(request.url()).pathname);
  });
  await dialog.getByLabel("Adicionar fotos").setInputFiles(["tests/fixtures/gameplay.png", "tests/fixtures/photo.jpg"]);
  await dialog.getByRole("button", { name: "Avançar" }).click();
  await dialog.getByRole("button", { name: "Editar foto 1" }).click();
  const surface = dialog.getByRole("group", { name: "Ajustar enquadramento" });
  await expect(surface).toBeVisible();
  await expect(surface.locator("input[type=range]")).toHaveCount(0);
  const original = dialog.getByAltText("Prévia da foto 1");
  await expect.poll(() => original.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(344);
  const center = await original.evaluate((image: HTMLImageElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, (image.naturalWidth - image.naturalHeight) / 2, 0, canvas.width, canvas.height,
      0, 0, canvas.width, canvas.height);
    return canvas.toDataURL();
  });
  await surface.scrollIntoViewIfNeeded();
  if (browserName === "chromium") await dialog.screenshot({ path: ".local/g14-editor-gesture.png" });
  const bounds = (await surface.boundingBox())!;
  const x = bounds.x + bounds.width * 0.42, y = bounds.y + bounds.height * 0.5;
  if (browserName === "chromium") {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove",
        touchPoints: [{ x: x + bounds.width * 0.18 * i / 8, y, id: 1 }] });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + bounds.width * 0.18, y, { steps: 8 });
    await page.mouse.up();
  }
  await dialog.getByRole("button", { name: "Avançar" }).click();
  const result = dialog.getByAltText("Prévia da publicação");
  await expect.poll(() => result.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  const difference = await result.evaluate(async (image: HTMLImageElement, reference) => {
    const center = new Image();
    center.src = reference;
    await center.decode();
    const canvas = document.createElement("canvas");
    canvas.width = center.width;
    canvas.height = center.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(center, 0, 0);
    const expected = context.getImageData(0, 0, canvas.width, canvas.height).data;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const actual = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let sum = 0;
    for (let i = 0; i < actual.length; i++) sum += Math.abs(actual[i] - expected[i]);
    return sum / actual.length;
  }, center);
  expect(difference).toBeGreaterThan(6);
  const pixels = () => result.evaluate((image: HTMLImageElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    return canvas.toDataURL();
  });
  const firstCrop = await pixels();
  const cropped = await result.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]);
  expect(cropped[0]).toBe(cropped[1]);
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect(surface).toBeVisible();
  await dialog.getByRole("button", { name: "Avançar" }).click();
  await expect.poll(pixels).toBe(firstCrop);
  const body = dialog.getByLabel("O que você anda jogando?");
  await body.fill("Legenda sintética da foto.");
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect(surface).toBeVisible();
  await dialog.getByRole("button", { name: "Editar foto 2" }).click();
  await dialog.getByRole("button", { name: "Remover foto 2" }).click();
  await dialog.getByRole("button", { name: "Avançar" }).click();
  await expect(body).toHaveValue("Legenda sintética da foto.");
  await expect.poll(pixels).toBe(firstCrop);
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

test("Teclado e botões ajustam o enquadramento e permitem voltar", async ({ page, baseURL }) => {
  const dialog = await prepare(page, baseURL, "composer-cancel-crop@example.test");
  await dialog.getByLabel("Adicionar fotos").setInputFiles("tests/fixtures/gameplay.png");
  await dialog.getByRole("button", { name: "Avançar" }).click();
  const preview = dialog.getByAltText("Prévia da foto 1");
  const dimensions = () => preview.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]);
  await expect.poll(dimensions).toEqual([344, 160]);
  const surface = dialog.getByRole("group", { name: "Ajustar enquadramento" });
  await surface.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("+");
  await dialog.getByRole("button", { name: "Ampliar" }).click();
  await dialog.getByRole("button", { name: "Reduzir" }).click();
  await dialog.getByLabel("Proporção").selectOption({ label: "Retrato" });
  await dialog.getByRole("button", { name: "Avançar" }).click();
  const result = dialog.getByAltText("Prévia da publicação");
  await expect.poll(() => result.evaluate((image: HTMLImageElement) => image.naturalHeight)).toBeGreaterThan(0);
  const [width, height] = await result.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]);
  expect(width).toBeLessThan(height);
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect(surface).toBeVisible();
  await expect(dialog.getByLabel("Proporção")).toHaveValue("portrait");
  await expect.poll(dimensions).toEqual([344, 160]);
});

test("Pinça amplia a imagem antes de gerar o recorte", async ({ page, baseURL, browserName }) => {
  test.skip(browserName !== "chromium", "A simulação de dois dedos usa eventos de toque do Chromium.");
  const dialog = await prepare(page, baseURL, "composer-pinch@example.test");
  await dialog.getByLabel("Adicionar fotos").setInputFiles("tests/fixtures/gameplay.png");
  await dialog.getByRole("button", { name: "Avançar" }).click();
  const surface = dialog.getByRole("group", { name: "Ajustar enquadramento" });
  await surface.scrollIntoViewIfNeeded();
  const bounds = (await surface.boundingBox())!;
  const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart",
      touchPoints: [{ x: x - 18, y, id: 1 }, { x: x + 18, y, id: 2 }] });
    for (let i = 1; i <= 5; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove",
        touchPoints: [{ x: x - 18 - 3 * i, y, id: 1 }, { x: x + 18 + 3 * i, y, id: 2 }] });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally { await cdp.detach(); }
  await dialog.getByRole("button", { name: "Avançar" }).click();
  const result = dialog.getByAltText("Prévia da publicação");
  await expect.poll(() => result.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  expect(await result.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeLessThan(150);
});


test("Criar aceita fotos diretamente e abre a edição", async ({ page, baseURL }) => {
  if (!baseURL) throw Error("URL local ausente");
  const origin = new URL(baseURL).origin;
  await page.context().route(url => url.origin !== origin, route => route.abort());
  const registration = await page.request.post("/api/register", {
    headers: { Origin: origin },
    data: { name: "Pessoa de teste", email: uniqueTestEmail("composer-direct@example.test"), password: "senha-local-e2e-123456!" },
  });
  expect(registration.ok()).toBeTruthy();
  await page.goto("/");
  const dialog = await openCreate(page, undefined, ["tests/fixtures/gameplay.png", "tests/fixtures/photo.jpg"]);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("navigation", { name: "Etapas da publicação" }).locator('[aria-current="step"]')).toHaveText("Edição");
  await expect(dialog.getByRole("button", { name: "Editar foto 2" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Criar no clube" })).toHaveCount(0);
});
