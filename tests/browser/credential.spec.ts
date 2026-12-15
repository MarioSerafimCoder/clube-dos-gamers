import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import jsQR from "jsqr";

test("o QR permanente ocupa a largura do celular e pode ser reimpresso em SVG", async ({ page, baseURL }) => {
  const registration = await page.request.post("/api/register", {
    headers: { Origin: baseURL! },
    data: { email: "qr-print@example.test", name: "Pessoa do Clube", password: "local-qa-clube-12345!" },
  });
  expect(registration.ok()).toBeTruthy();
  const me = await (await page.request.get("/api/me")).json();
  const { qr } = await (await page.request.get("/api/credential/qr")).json();
  expect(qr).toBeTruthy();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 640 });
    await page.goto("/#/perfil/" + me.id);
    await page.getByRole("button", { name: "Apresentar QR da carteirinha" }).click();
    const code = page.getByRole("img", { name: "QR de presença" });
    await expect(code).toBeInViewport({ ratio: 1 });
    const { width: qrWidth, height: qrHeight } = (await code.boundingBox())!;
    expect(qrWidth).toBeGreaterThanOrEqual(width * 0.88);
    expect(qrHeight).toBeCloseTo(qrWidth);
    await expect(page.getByText("Reemitir QR")).toHaveCount(0);
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 10000 }),
      page.getByRole("button", { name: "Baixar SVG" }).click(),
    ]);
    const svg = await readFile(await download.path(), "utf8");
    const pixels = await page.evaluate(async markup => {
      const image = new Image();
      image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markup);
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0, 256, 256);
      return Array.from(context.getImageData(0, 0, 256, 256).data);
    }, svg);
    expect(jsQR(new Uint8ClampedArray(pixels), 256, 256)?.data).toBe(qr);
    await page.reload();
  }
});


test("a exportação administrativa monta apenas uma página do lote já auditado", async ({ page }) => {
  const cards = Array.from({ length: 500 }, (_, index) => ({
    name: "Integrante " + (index + 1), number: index + 1, joined: 1700000000, qr: crypto.randomUUID(),
  }));
  // As requisições simuladas precisam passar pelo roteamento do Playwright.
  await page.route("**/sw.js", route => route.abort());
  await page.route("**/api/**", route => route.fulfill({ json: [] }));
  await page.route("**/api/me", route => route.fulfill({
    json: { id: "qr-tester", name: "Administração de teste", status: "active", role: "admin" },
  }));
  let exports = 0;
  await page.route("**/api/admin/credentials/export", route => { exports++; return route.fulfill({ json: { cards } }); });
  await page.goto("/#/admin");
  await page.getByRole("button", { name: "Gerar SVGs para impressão" }).click();
  const downloads = page.getByRole("button", { name: "Baixar SVG" });
  await expect(page.getByText("Página 1 de 21 · 500 credenciais")).toBeVisible();
  await expect(downloads).toHaveCount(24);
  for (let pageIndex = 1; pageIndex <= 20; pageIndex++)
    await page.getByRole("button", { name: "Próxima", exact: true }).click();
  await expect(downloads).toHaveCount(20);
  await expect(page.getByRole("heading", { name: "Integrante 500", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Próxima", exact: true })).toBeDisabled();
  expect(exports).toBe(1);
});
