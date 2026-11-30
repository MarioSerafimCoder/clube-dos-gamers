import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "vite";
import { chromium, webkit, devices } from "@playwright/test";
import assert from "node:assert/strict";
const output = ".local/avatar-pack";
await mkdir(output, { recursive: true });
const manifest = JSON.parse(await readFile("shared/avatar-pack.json", "utf8"));
for (const sex of ["male", "female"]) for (const [kind, category] of Object.entries(manifest.layers)) {
  const styles = Array.isArray(category.styles) ? category.styles : Object.keys(category.styles);
  for (const style of styles) assert.ok((await stat(`public/assets/avatar-pack/layers/${sex}/${kind}/${style}.png`)).size > 0);
}
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: ["react", "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime"] }, server: { host: "127.0.0.1", port: 0, watch: { ignored: ["**/.local/**"] } }, logLevel: "error", oxc: { jsx: { runtime: "automatic" } } });
let browser;
try {
  await server.listen(); browser = await (process.env.AVATAR_BROWSER === "webkit" ? webkit : chromium).launch();
  const page = await browser.newPage({ ...(process.env.AVATAR_BROWSER === "webkit" ? devices["iPhone 13"] : devices["Pixel 7"]), viewport: { width: 1100, height: 900 } });
  const errors = []; page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
  const url = `http://127.0.0.1:${server.httpServer.address().port}`;
  await page.route(url + "/__qa", route => route.fulfill({ contentType: "text/html", body: '<main id="samples"></main>' }));
  await page.goto(url + "/__qa");
  console.log(await page.evaluate(async () => {
    const { composePack, drawPack, exportAvatar } = await import("/src/avatar-pack-renderer.ts");
    const { avatarPack: manifest, packDefault, packOptions, packKinds, normalizePack, migrateAvatar, packSchema } = await import("/shared/avatar-pack.ts");
    const { studioDefault } = await import("/shared/avatar-studio.ts");
    const { readCharacter, defaultCharacter } = await import("/shared/character.ts");
    const root = document.querySelector("main");
    root.style.cssText = "display:grid;grid-template-columns:repeat(10,96px);gap:8px;padding:16px;background:#252136";
    const start = performance.now();
    const configs = [];
    let seed = 8102;
    const random = max => { seed = (seed * 1664525 + 1013904223) >>> 0; return Math.floor(seed / 4294967296 * max); };
    for (let i = 0; i < 120; i++) {
      const c = { ...packDefault, sex: i % 2 ? "female" : "male" };
      for (const kind of packKinds) { const options = packOptions(kind); c[kind] = options[random(options.length)]; }
      for (const field of ["hairColor", "primary", "secondary"]) { const colors = Object.keys(manifest.ramps); c[field] = colors[random(colors.length)]; }
      configs.push(normalizePack(c));
    }
    // Every asset is exercised individually, including rear hair and all equipment.
    for (const kind of packKinds) for (const id of packOptions(kind)) configs.push({ ...packDefault, [kind]: id });
    let frames = 0;
    for (let i = 0; i < configs.length; i++) {
      const c = configs[i];
      if (!packSchema.safeParse(c).success || JSON.stringify(c).length > 512) throw Error("Invalid recipe");
      const sheet = await composePack(c);
      const canvas = document.createElement("canvas"); canvas.width = canvas.height = 96;
      const ctx = canvas.getContext("2d");
      for (const animation of ["idle_down", "walk_down", "attack_down"]) for (const t of [0, 170, 340, 510]) {
        drawPack(canvas, sheet, { ...c, animation }, t);
        const pixels = ctx.getImageData(0,0,96,96).data;
        if (!pixels.some(value => value) || !Array.from({ length: 96 * 96 }, (_, i) => pixels[i * 4 + 3]).some(alpha => alpha === 0)) throw Error("Empty frame or opaque background " + i + " " + animation + " " + t);
        frames++;
      }
      drawPack(canvas, sheet, c);
      if (i < 100) root.append(canvas);
    }
    const png = await exportAvatar(packDefault);
    if (png.type !== "image/png" || png.size < 100) throw Error("PNG export");
    if (migrateAvatar(defaultCharacter).version !== 3 || migrateAvatar(studioDefault).version !== 3 || readCharacter("invalid") !== null) throw Error("Migration");
    if (normalizePack({ ...packDefault, head: "knight_helm" }).hair !== "none") throw Error("Helmet compatibility");
    return { configurations: configs.length, frames, durationMs: Math.round(performance.now() - start), pngBytes: png.size };
  }));
  await page.locator("main").screenshot({ path: output + "/combinations.png" });
  await page.route(url + "/api/progression/cosmetics", route => route.fulfill({ json: { level: 1 } }));
  let saved;
  await page.route(url + "/api/profile/character", route => {
    saved = route.request().postDataJSON().character;
    return route.fulfill({ json: { character: JSON.stringify(saved) } });
  });
  await writeFile(output + "/qa-entry.tsx", `
    import '../../src/style.css';
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import Editor from '../../src/character-editor';
    createRoot(document.querySelector('#app')).render(React.createElement(Editor,{saved:null,memberId:'qa',close(){},done(value){window.savedAvatar=value}}));
  `);
  await page.route(url + "/__editor", route => route.fulfill({ contentType: "text/html", body: '<meta name="viewport" content="width=device-width, initial-scale=1"><main id="app"></main><script type="module" src="/.local/avatar-pack/qa-entry.tsx"></script>' }));
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(url + "/__editor");
  const editor = page.getByRole("region", { name: "Estúdio de avatar" });
  await editor.waitFor();
  await page.getByRole("button", { name: "Opções", exact: true }).click();
  await page.getByRole("button", { name: "Pausar animações", exact: true }).click();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.getByRole("button", { name: "Cacheado", exact: true }).click();
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await page.getByRole("button", { name: "Refazer", exact: true }).click();
  await page.getByRole("button", { name: "Extras", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: /Coroa/ }).isDisabled(), true);
  await page.getByRole("button", { name: "Boné", exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.studio-stage canvas')?.getAttribute('aria-label') === 'Personagem');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  for (const width of [320, 360, 375, 390, 430, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of ["Corpo", "Cabelo", "Roupas", "Equipamentos", "Extras"]) {
      await page.getByRole("button", { name, exact: true }).click();
      await page.locator('.studio-library').evaluate(el => el.scrollTop = el.scrollHeight);
      const visible = await page.locator('.studio-stage').evaluate(el => { const r=el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
      assert.equal(await page.evaluate(() => innerWidth), width);
      assert.equal(visible, true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.locator(".studio-library").evaluate(el => el.scrollTop = 0);
      await editor.screenshot({path: output + '/ux-' + width + '-' + name + '.png'});
    }
  }
  await page.setViewportSize({width:320,height:844});
  await editor.evaluate(el => el.scrollTop = 0);
  await editor.screenshot({ path: output + "/editor-mobile.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await editor.screenshot({ path: output + "/editor-desktop.png" });
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await page.waitForFunction(() => !!window.savedAvatar);
  assert.equal(saved.version, 3);
  assert.equal(saved.head, "cap");
  await page.getByRole("button", { name: "Visuais", exact: true }).click();
  await page.getByRole("button", { name: "Guerreiro", exact: true }).click();
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await page.addInitScript(() => { window.IntersectionObserver = undefined; });
  await page.reload();
  await page.getByRole("button", { name: "Extras", exact: true }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Opções", exact: true }).click();
  await page.getByRole("button", { name: "Ativar animações", exact: true }).click();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  assert.equal(await page.locator('.studio-stage canvas').evaluate(c => c.classList.contains('studio-moving')), false);
  assert.deepEqual(errors, []);
  console.log("Editor mobile e desktop, seleção, histórico, bloqueio, PNG, movimento reduzido e salvamento conferidos");
} finally { await browser?.close(); await server.close(); }
