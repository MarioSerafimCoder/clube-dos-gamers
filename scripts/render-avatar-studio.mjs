import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "vite";
import { chromium } from "@playwright/test";

const output = resolve(process.argv[2] ?? ".local/avatar-studio");
await mkdir(output, { recursive: true });
const server = await createServer({ server: { host: "127.0.0.1", port: 0 }, configFile: false, logLevel: "error" });
let browser;
try {
  await server.listen();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const url = "http://127.0.0.1:" + server.httpServer.address().port;
  await page.route(url + "/__avatar-sheet", (route) => route.fulfill({
    contentType: "text/html",
    body: '<!doctype html><meta charset="utf-8"><main id="sheet"></main>',
  }));
  await page.goto(url + "/__avatar-sheet");
  const sheets = ["reference", "combinations", "hair", "torso", "bottom", "expressions", "silhouettes", "sizes", "personalities", "animations"];
  for (const sheet of sheets) {
    const stats = await page.evaluate(async (sheet) => {
      const source = "/src/avatar-studio-art.ts";
      const contract = "/shared/avatar-studio.ts";
      const { drawStudio, loadStudioSpriteAtlases } = await import(source);
      const { studioDefault, studioOptions, studioSchema } = await import(contract);
      const sprites = await loadStudioSpriteAtlases();
      const root = document.querySelector("#sheet");
      root.textContent = "";
      root.style.cssText = "display:grid;grid-template-columns:repeat(6,minmax(124px,1fr));gap:12px;padding:16px;background:#211e2e;color:#f8e5c7;font:14px system-ui";
      function card(label, size = 136) {
        const panel = document.createElement("div");
        panel.style.cssText = "display:grid;justify-items:center;gap:6px;padding:8px;background:#37314b;text-align:center";
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 96;
        canvas.style.cssText = "width:" + size + "px;height:" + size + "px;image-rendering:pixelated;max-width:100%";
        panel.append(canvas, label);
        root.append(panel);
        return canvas;
      }
      const draw = (label, parts, { size, time = 0, action, face = false, detail } = {}) => {
        const config = studioSchema.parse({ ...studioDefault, ...parts });
        if (JSON.stringify(config).length > 512) throw new Error("Configuração excede o limite do D1");
        const canvas = card(label, size);
        const ctx = canvas.getContext("2d");
        drawStudio(ctx, config, time, action, face, sprites, detail);
        if (!ctx.getImageData(0,0,96,96).data.some((byte) => byte > 0)) throw new Error("Frame vazio " + label);
        return canvas.toDataURL();
      };
      const frames = [];
      if (sheet === "reference") {
        draw("", {}, { size: 480 });
        const canvas = root.querySelector("canvas");
        root.replaceChildren(canvas);
        root.style.cssText = "width:480px;background:#faf5f1";
      }
      if (sheet === "combinations") for (let i = 0; i < 12; i++) frames.push(draw("Montagem " + String(i + 1).padStart(2, "0"), {
        hairSprite: studioOptions.hairSprite[1 + i * 3 % 40],
        torsoSprite: studioOptions.torsoSprite[1 + i * 7 % 40],
        bottomSprite: studioOptions.bottomSprite[1 + i * 11 % 40],
        expressionSprite: studioOptions.expressionSprite[1 + i * 13 % 40],
        personality: studioOptions.personality[i % studioOptions.personality.length],
        skin: studioOptions.skin[i % studioOptions.skin.length],
      }));
      if (sheet === "hair") studioOptions.hairSprite.filter((id) => id !== "legacy").forEach((hairSprite) => frames.push(draw(hairSprite, { hairSprite }, { face: true })));
      if (sheet === "torso") studioOptions.torsoSprite.filter((id) => id !== "legacy").forEach((torsoSprite) => frames.push(draw(torsoSprite, { torsoSprite }, { detail: "torso" })));
      if (sheet === "bottom") studioOptions.bottomSprite.filter((id) => id !== "legacy").forEach((bottomSprite) => frames.push(draw(bottomSprite, { bottomSprite }, { detail: "bottom" })));
      if (sheet === "expressions") studioOptions.expressionSprite.filter((id) => id !== "legacy").forEach((expressionSprite) => frames.push(draw(expressionSprite, { expressionSprite }, { face: true })));
      if (sheet === "silhouettes") studioOptions.shape.forEach((shape) => frames.push(draw(shape, { shape })));
      if (sheet === "personalities") studioOptions.personality.forEach((personality) => frames.push(draw(personality, { personality }, { time: 420, action: "cheer" })));
      if (sheet === "animations") studioOptions.animation.forEach((action) => {
        for (const time of action === "blink" ? [0, 760, 900] : [0, 510, 1000]) draw(action + " · " + time + " ms", {}, { time, action, size: 96 });
      });
      if (sheet === "sizes") for (const size of [32,48,64,96,192]) draw(size + " px", {}, { size, face: size < 96 });
      if (frames.length !== new Set(frames).size) throw new Error("Quadros repetidos em " + sheet);
      return { frames: root.childElementCount };
    }, sheet);
    await page.locator("#sheet").screenshot({ path: resolve(output, sheet + ".png") });
    console.log(sheet, stats.frames);
  }
} finally {
  await browser?.close();
  await server.close();
}
