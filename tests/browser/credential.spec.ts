import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import jsQR from "jsqr";

test("a reimpressão em SVG contém o QR permanente da carteirinha", async ({ page, baseURL }) => {
  const registration = await page.request.post("/api/register", {
    headers: { Origin: baseURL! },
    data: { email: "qr-print@example.test", name: "Pessoa do Clube", password: "local-qa-clube-12345!" },
  });
  expect(registration.ok()).toBeTruthy();
  const me = await (await page.request.get("/api/me")).json();
  const { qr } = await (await page.request.get("/api/credential/qr")).json();
  expect(qr).toBeTruthy();
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.goto("/#/perfil/" + me.id);
    await page.getByRole("button", { name: "Apresentar QR da carteirinha" }).click();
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
