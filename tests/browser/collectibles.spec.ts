import { test, expect, type Page } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";
import jsQR from "jsqr";
import { consoleThemes, defaultAppearance, legacyThemes, type Appearance } from "../../shared/appearance";
import type { CollectibleAlbumPage, CollectedCard } from "../../shared/collectibles";

test.use({ serviceWorkers: "block", actionTimeout: 10_000 });

const qr = "CDG-CARD:379732a8-05c9-4ed6-b5f7-9f37fbde40b0";
const image = (side: string) => "/api/collectibles/87/art/" + side;
const owned: CollectedCard = {
  edition: 87, title: "Luma", game: "Atlas do Crepúsculo", serial: 3,
  printRun: 10, back: image("back"), front: image("front"), claimedAt: 1797350400,
};
const locked = { ...owned, front: null, serial: null, claimedAt: null };
const other = { ...locked, edition: 86, back: "/api/collectibles/86/art/back" };
const captures = ".local/collectibles-screenshots";
const motionButton = "Ativar movimento do aparelho";
const front = await readFile("tests/fixtures/collectible-front.webp");
const back = await readFile("tests/fixtures/collectible-back.webp");

async function capture(page: Page, name: string) {
  if (page.context().browser()?.browserType().name() !== "chromium") return;
  await mkdir(captures, { recursive: true });
  await page.screenshot({ path: captures + "/" + name + ".png" });
}
async function album(page: Page) {
  await page.goto("/#/perfil/cards-qa/acervo");
  await page.getByRole("button", { name: "Minha coleção de cartas" }).click();
  return page.getByRole("dialog", { name: "Minha coleção de cartas" });
}
async function fixture(page: Page, appearance: Partial<Appearance> = {}) {
  const state = {
    appearance: { ...defaultAppearance, ...appearance },
    page: { cards: [locked, other], collected: 0, released: 2, next: null } as CollectibleAlbumPage,
    requests: 0, reads: 0, artReads: 0, held: false, release: () => {}, offline: false, alreadyOwned: false, expired: false, quotaReached: false,
  };
  await page.route("**/api/**", async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/me") return route.fulfill({ json: {
      id: "cards-qa", name: "Perfil de teste", status: "active", role: "member", appearance: state.appearance, profile: "{}",
    } });
    if (pathname === "/api/collection") return route.fulfill({ json: { items: [], next: null, counts: { all: 0 } } });
    if (pathname === "/api/game-lists") return route.fulfill({ json: { items: [], next: null } });
    if (pathname === "/api/posts") return route.fulfill({ json: { items: [], next: null, revision: 1 } });
    if (pathname === "/api/polls/monthly") return route.fulfill({ json: null });
    if (pathname === "/api/collectibles") { state.reads++; return route.fulfill({ json: state.page }); }
    if (/^\/api\/collectibles\/\d+\/art\//.test(pathname)) {
      state.artReads++;
      return route.fulfill({ body: pathname.endsWith("front") ? front : back, contentType: "image/webp" });
    }
    if (pathname === "/api/collectibles/redeem") {
      state.requests++;
      expect(route.request().postDataJSON()).toEqual({ qr });
      if (state.offline) return route.abort("internetdisconnected");
      if (state.expired) return route.fulfill({ status: 401, json: { error: "Entre para continuar" } });
      if (state.quotaReached) return route.fulfill({ status: 429, json: { error: "Limite diário de cartas alcançado.", code: "collectibles_daily_quota_reached" } });
      if (state.held) await new Promise<void>(resolve => { state.release = resolve; });
      return route.fulfill({ json: { card: owned, alreadyOwned: state.alreadyOwned, firstOfEdition: !state.alreadyOwned, collected: 1, released: 2 } });
    }
    if (/progress-summary$/.test(pathname)) return route.fulfill({ json: { xp: 0, level: 1 } });
    if (/^\/api\/members\/[^/]+$/.test(pathname)) return route.fulfill({ json: { id: "cards-qa", name: "Perfil de teste" } });
    return route.fulfill({ json: [] });
  });
  return state;
}

test("cota diária do álbum bloqueia câmera e repetição depois de resposta do servidor", async ({page}) => {
  const state = await fixture(page);
  state.quotaReached = true;
  const dialog = await album(page);
  await manual(page);
  await expect(dialog.getByText(/A cota renova às 21h/)).toBeVisible();
  await expect(dialog.getByRole("button",{name:"Escanear QR da carta"})).toBeDisabled();
  await expect(dialog.getByRole("button",{name:"Digitar código manualmente"})).toBeDisabled();
  await expect(dialog.getByRole("button",{name:"Resgatar",exact:true})).toBeDisabled();
  expect(state.requests).toBe(1);
});

test("reabrir o álbum na mesma sessão reaproveita as artes já carregadas", async ({page}) => {
  const state = await fixture(page);
  state.page = {cards:[owned],collected:1,released:1,next:null};
  const dialog = await album(page);
  const art = dialog.locator(".collectible-tile img");
  await expect.poll(() => art.evaluate((image:HTMLImageElement)=>image.complete && image.naturalWidth>0)).toBe(true);
  expect(state.artReads).toBe(1);
  await dialog.getByRole("button",{name:"Fechar",exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button",{name:"Minha coleção de cartas"}).click();
  await expect.poll(() => art.evaluate((image:HTMLImageElement)=>image.complete && image.naturalWidth>0)).toBe(true);
  expect(state.artReads).toBe(1);
});

async function manual(page: Page) {
  await page.getByRole("button", { name: "Digitar código manualmente" }).click();
  await page.getByLabel("Código da carta").fill(qr);
  await page.getByRole("button", { name: "Resgatar", exact: true }).click();
}

async function simulatedCamera(page: Page, inverted = false) {
  const markup = renderToStaticMarkup(createElement(QRCodeSVG, {
    value: qr, size: 420, marginSize: 4, xmlns: "http://www.w3.org/2000/svg",
    fgColor: inverted ? "#FFFFFF" : "#000000", bgColor: inverted ? "#000000" : "#FFFFFF",
  }));
  await page.addInitScript(markup => {
    const qa = { stopped: 0, opens: 0, denied: false, acquired: false, shouldRead: false, rear: false, tones: 0 };
    Object.assign(window, { cardQa: qa });
    if ("AudioContext" in window) {
      const original = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function () {
        qa.tones++;
        return original.call(this);
      };
    }
    const qrImage = new Image();
    qrImage.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markup);
    Object.defineProperty(navigator, "mediaDevices", { value: {
      getUserMedia: async (constraints: MediaStreamConstraints) => {
        qa.opens++;
        qa.rear = typeof constraints.video === "object" &&
          (constraints.video.facingMode as ConstrainDOMStringParameters).ideal === "environment" && constraints.audio === false;
        if (qa.denied) throw new DOMException("Denied", "NotAllowedError");
        await qrImage.decode();
        qa.acquired = true;
        return { getTracks: () => [Object.assign(new EventTarget(), { stop: () => { qa.stopped++; } })] };
      },
    } });
    const video = HTMLVideoElement.prototype;
    Object.defineProperties(video, {
      srcObject: { configurable: true, get: () => null, set: () => {} },
      readyState: { configurable: true, get: () => qa.shouldRead ? 4 : 1 },
      videoWidth: { configurable: true, get: () => 420 },
      videoHeight: { configurable: true, get: () => 420 },
      play: { configurable: true, value: async () => {} },
    });
    const original = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...args: [CanvasImageSource, ...number[]]) {
      const frame = args[0] instanceof HTMLVideoElement ? [qrImage, ...args.slice(1)] : args;
      Reflect.apply(original, this, frame);
    };
  }, markup);
}
type CameraQA = { stopped: number; opens: number; denied: boolean; acquired: boolean; shouldRead: boolean; rear: boolean; tones: number };
declare global { interface Window { cardQa: CameraQA } }

test("álbum vazio e bloqueado em 320, 390 e 430 px nos temas existentes", async ({ page }) => {
  const state = await fixture(page);
  const initial = state.page;
  state.page = { cards: [], released: 0, collected: 0, next: null };
  await page.setViewportSize({ width: 390, height: 844 });
  await album(page);
  await expect(page.getByText("O álbum está pronto")).toBeVisible();
  await capture(page, "01-album-vazio");
  state.page = initial;
  const variants: Partial<Appearance>[] = [
    ...Object.keys(legacyThemes).map(theme => ({ theme: theme as Appearance["theme"], consoleTheme: null })),
    ...Object.keys(consoleThemes).map(consoleTheme => ({ consoleTheme: consoleTheme as Appearance["consoleTheme"] })),
  ];
  for (const appearance of variants) {
    state.appearance = { ...defaultAppearance, ...appearance };
    await page.reload();
    await page.getByRole("button", { name: "Minha coleção de cartas" }).click();
    await expect(page.getByText("Bloqueada", { exact: true })).toHaveCount(2);
    for (const width of [320, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      await expect.poll(() => page.evaluate(() => {
        const panel = document.querySelector(".collectible-album")!;
        return Math.max(document.documentElement.scrollWidth - innerWidth, panel.scrollWidth - panel.clientWidth);
      })).toBe(0);
    }
  }
});

test("álbum apresenta cartas verticais, busca, agrupamento e ordenação locais", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = await fixture(page, { mode: "light" });
  const second = { ...owned, edition: 85, title: "Ayla", claimedAt: owned.claimedAt + 10, front: "/api/collectibles/85/art/front" };
  state.page = { cards: [owned, other, second], collected: 2, released: 3, next: null };
  const dialog = await album(page);
  const tiles = dialog.locator("button.collectible-tile:visible");
  await expect(tiles.first()).toContainText("Ayla");
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => dialog.locator(".collectible-grid").evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length)).toBe(2);
    const { ratio, columnFraction } = await tiles.first().locator(".collectible-tile-art").evaluate(el => ({
      ratio: el.clientWidth / el.clientHeight,
      columnFraction: el.clientWidth / parseFloat(getComputedStyle(el.closest(".collectible-grid")!).gridTemplateColumns),
    }));
    expect(ratio).toBeCloseTo(57.11 / 80.47, 2);
    expect(columnFraction).toBeGreaterThan(.87);
    expect(columnFraction).toBeLessThan(.93);
    const footer = await dialog.locator(".dialog-footer").boundingBox();
    expect(footer!.y + footer!.height).toBeLessThanOrEqual(844);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => state.artReads).toBe(3);
  const search = dialog.getByRole("searchbox", { name: "Buscar carta ou jogo" });
  await search.fill("crepusculo");
  await expect(tiles).toHaveCount(2);
  await search.fill("luma");
  await expect(tiles).toHaveCount(1);
  await search.fill("inexistente");
  await expect(dialog.getByText("Nenhuma carta encontrada nesta página.")).toBeVisible();
  await search.clear();
  await dialog.getByRole("button", { name: "Por jogo" }).click();
  await expect(dialog.getByRole("heading", { name: "Atlas do Crepúsculo" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Cartas bloqueadas" })).toBeVisible();
  await dialog.getByRole("button", { name: "Todas" }).click();
  await dialog.getByRole("combobox", { name: "Ordenar cartas" }).selectOption("edition");
  await expect(tiles.first()).toContainText("Ayla");
  await expect(tiles.last()).toContainText("Luma");
  expect(state.artReads).toBe(3);
  await capture(page, "08-colecao-clara");
  const thumbnail = tiles.last().locator("img");
  await expect.poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  const originalImage = await thumbnail.elementHandle();
  const originalUrl = await thumbnail.getAttribute("src");
  await tiles.last().click();
  const detail = page.getByRole("dialog", { name: "Detalhes da carta" });
  await expect(detail.getByRole("heading", { name: "Luma" })).toBeVisible();
  const art = detail.locator(".collectible-float");
  const ratio = await art.evaluate(el => el.clientWidth / el.clientHeight);
  expect(ratio).toBeCloseTo(57.11 / 80.47, 2);
  await detail.getByRole("button", { name: "Verso", exact: true }).click();
  await expect(detail.getByRole("button", { name: /Verso da carta/ })).toBeVisible();
  await detail.getByRole("button", { name: "Frente", exact: true }).click();
  await capture(page, "09-detalhe-claro");
  await detail.getByRole("button", { name: "Ampliar arte" }).click();
  await expect.poll(() => detail.locator(".collectible-face img").evaluateAll(images =>
    images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await expect.poll(() => state.artReads).toBe(4); // Only the previously unseen back.
  await detail.getByRole("button", { name: "Voltar ao álbum" }).click();
  await expect(thumbnail).toHaveAttribute("src", originalUrl!);
  expect(await thumbnail.evaluate((element, previous) => element === previous, originalImage)).toBe(true);
  await expect.poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  await tiles.last().click();
  await expect(detail.getByRole("heading", { name: "Luma" })).toBeVisible();
  await expect.poll(() => detail.locator(".collectible-face img").evaluateAll(images =>
    images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await detail.getByRole("button", { name: "Voltar ao álbum" }).click();
  expect(state.artReads).toBe(4);
  expect(state.reads).toBe(1);
});

test("coleção e detalhe acompanham as seis identidades em claro e escuro", async ({ page }) => {
  test.setTimeout(150_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = await fixture(page);
  state.page = { cards: [owned, other], collected: 1, released: 2, next: null };
  const surfaces = new Set<string>();
  for (const consoleTheme of [null, ...Object.keys(consoleThemes)] as Appearance["consoleTheme"][]) {
    for (const mode of ["light", "dark"] as const) {
      state.appearance = { ...defaultAppearance, consoleTheme, mode };
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/#/perfil/cards-qa/acervo");
      await page.reload();
      await page.getByRole("button", { name: "Minha coleção de cartas" }).click();
      const dialog = page.getByRole("dialog", { name: "Minha coleção de cartas" });
      await expect(page.locator("html")).toHaveAttribute("data-console-theme", consoleTheme ?? "modern");
      await expect(page.locator("html")).toHaveAttribute("data-appearance-mode", mode);
      await expect(dialog.locator("button.collectible-tile")).toBeVisible();
      const skin = await dialog.evaluate(panel => {
        const style = getComputedStyle(panel);
        const header = getComputedStyle(panel.querySelector("header")!);
        const footer = getComputedStyle(panel.querySelector(".dialog-footer")!);
        const scan = getComputedStyle(panel.querySelector(".collectible-scan-button")!);
        const tab = getComputedStyle(panel.querySelector(".collectible-view-mode [aria-pressed=true]")!);
        return { paper: style.getPropertyValue("--album-paper").trim(), expected: style.getPropertyValue("--color-surface").trim(),
          header: header.background, footer: footer.background, scanBackground: scan.background, scanColor: scan.color,
          tabBackground: tab.background, tabColor: tab.color };
      });
      expect(skin.paper).toBe(skin.expected);
      expect(skin.header).toBe(skin.footer);
      expect(skin.tabBackground).toBe(skin.scanBackground);
      expect(skin.tabColor).toBe(skin.scanColor);
      surfaces.add(skin.paper);
      await capture(page, `theme-${consoleTheme ?? "modern"}-${mode}-album`);
      await page.setViewportSize({ width: 320, height: 844 });
      expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
      const tile = dialog.locator("button.collectible-tile");
      const ratio = await tile.locator(".collectible-tile-art").evaluate(el => el.clientWidth / el.clientHeight);
      expect(ratio).toBeCloseTo(57.11 / 80.47, 2);
      await tile.click();
      const detail = page.getByRole("dialog", { name: "Detalhes da carta" });
      await expect(detail.getByRole("heading", { name: "Luma" })).toBeVisible();
      expect(await detail.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
      const detailSkin = await detail.evaluate(panel => {
        const header = getComputedStyle(panel.querySelector("header")!);
        const front = getComputedStyle(panel.querySelector(".collectible-side-controls [aria-pressed=true]")!);
        return { header: header.background, selected: front.background, color: front.color };
      });
      expect(detailSkin.header).toBe(skin.header);
      expect(detailSkin.selected).toBe(skin.scanBackground);
      expect(detailSkin.color).toBe(skin.scanColor);
      await page.setViewportSize({ width: 390, height: 844 });
      await capture(page, `theme-${consoleTheme ?? "modern"}-${mode}-detail`);
      await detail.getByRole("button", { name: "Voltar ao álbum" }).click();
      await dialog.getByRole("button", { name: "Fechar" }).click();
    }
  }
  expect(surfaces.size).toBe(12);
});

test("câmera simulada decodifica o QR, encerra a captura e executa a revelação confirmada", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page, { sound: true, volume: 30 });
  state.held = true;
  await simulatedCamera(page);
  const dialog = await album(page);
  const button = page.getByRole("button", { name: "Escanear QR da carta" });
  await button.click();
  await expect(page.getByText("Centralize o QR Code no visor.")).toBeVisible();
  await capture(page, "02-camera-simulada");
  expect(await page.evaluate(() => window.cardQa.rear)).toBe(true);
  const before = await page.evaluate(() => window.cardQa.tones);
  await page.evaluate(() => { window.cardQa.shouldRead = true; });
  await expect(page.getByText("Validando sua carta…")).toBeVisible();
  await expect.poll(() => state.requests).toBe(1);
  expect(await page.evaluate(() => window.cardQa.stopped)).toBe(1);
  await expect(page.getByText("Nova carta desbloqueada!")).toHaveCount(0);
  state.release();
  await expect(page.locator(".collectible-reveal")).toHaveAttribute("data-phase", /playing|summary|done/);
  await expect(page.getByRole("button", { name: "Pular animação" })).toBeVisible();
  await expect(page.getByText("Nova carta desbloqueada!")).toBeVisible({ timeout: 6500 });
  await expect(page.getByText("A carta já faz parte do seu álbum.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar no álbum" })).toBeVisible();
  await expect.poll(() => page.locator(".collectible-cinematic .modal-inner").evaluate(el => getComputedStyle(el).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
  await expect.poll(() => page.locator(".collectible-cinematic").evaluate(el => getComputedStyle(el).backgroundImage)).toContain("radial-gradient");
  await capture(page, "03-revelacao");
  const turn = page.getByRole("button", { name: /Frente da carta/ });
  await turn.click();
  await expect(page.getByRole("button", { name: /Verso da carta/ })).toHaveAttribute("data-side", "back");
  await page.getByRole("button", { name: /Verso da carta/ }).click();
  await expect(turn).toHaveAttribute("data-side", "front");
  // Algumas configurações do WebKit de automação suspendem áudio sem um dispositivo de saída.
  if (page.context().browser()?.browserType().name() === "chromium")
    expect(await page.evaluate(() => window.cardQa.tones)).toBeGreaterThanOrEqual(before + 5);
  await page.getByRole("button", { name: "Guardar no álbum" }).click();
  await expect(page.getByText("1 de 2 edições colecionadas")).toBeVisible();
  await expect(page.getByRole("button", { name: /Luma/ })).toBeFocused();
  expect(state.requests).toBe(1);
  expect(state.reads).toBe(1);
  await capture(page, "04-album-preenchido");
  await page.getByRole("button", { name: /Luma/ }).click();
  const inspection = page.getByRole("dialog", { name: "Detalhes da carta" });
  await expect(inspection.getByText("Na sua coleção")).toBeVisible();
  await expect(inspection.getByRole("button", { name: "Frente", exact: true })).toHaveAttribute("aria-pressed", "true");
  await capture(page, "05-detalhe");
  await inspection.getByRole("button", { name: "Verso", exact: true }).click();
  await expect(page.getByRole("button", { name: /Verso da carta/ })).toBeVisible();
  await page.getByRole("button", { name: "Ampliar arte" }).click();
  await expect(page.getByRole("button", { name: "Reduzir arte" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /Verso da carta/ }).click();
  await expect(page.getByRole("button", { name: /Frente da carta/ })).toBeVisible();
  await inspection.getByRole("button", { name: "Voltar ao álbum" }).click();
  await expect(dialog.getByRole("button", { name: /Luma/ })).toBeVisible();
});

test("QR branco em fundo escuro é reconhecido e resgatado pela câmera simulada", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = await fixture(page, { sound: false, volume: 0 });
  await simulatedCamera(page, true);
  await album(page);
  await page.getByRole("button", { name: "Escanear QR da carta" }).click();
  await expect(page.getByText("Centralize o QR Code no visor.")).toBeVisible();
  await page.evaluate(() => { window.cardQa.shouldRead = true; });
  await expect(page.getByRole("button", { name: "Guardar no álbum" })).toBeVisible();
  expect(state.requests).toBe(1);
  expect(await page.evaluate(() => window.cardQa.stopped)).toBe(1);
  await page.getByRole("button", { name: "Guardar no álbum" }).click();
  await expect(page.getByText("1 de 2 edições colecionadas")).toBeVisible();
});

test("negação, fechamento, navegação e ocultação encerram a câmera simulada", async ({ page }) => {
  await fixture(page);
  await simulatedCamera(page);
  await album(page);
  const open = page.getByRole("button", { name: "Escanear QR da carta" });
  await page.evaluate(() => { window.cardQa.denied = true; });
  await open.click();
  await expect(page.getByText(/Permissão de câmera negada/)).toBeVisible();
  await page.evaluate(() => { window.cardQa.denied = false; });
  await open.click();
  await expect(page.getByText("Centralize o QR Code no visor.")).toBeVisible();
  await page.getByRole("button", { name: "Fechar câmera" }).click();
  expect(await page.evaluate(() => window.cardQa.stopped)).toBe(1);
  await open.click();
  await expect(page.getByText("Centralize o QR Code no visor.")).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByText(/Câmera fechada/)).toBeVisible();
  expect(await page.evaluate(() => window.cardQa.stopped)).toBe(2);
  await page.evaluate(() => Object.defineProperty(document, "hidden", { configurable: true, value: false }));
  await open.click();
  await expect(page.getByText("Centralize o QR Code no visor.")).toBeVisible();
  await page.evaluate(() => { location.hash = "/"; });
  await expect(page.locator(".collectible-camera")).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.cardQa.stopped)).toBe(3);
  await page.evaluate(() => { location.hash = "/perfil/cards-qa/acervo"; });
  await expect(page.getByRole("dialog", { name: "Minha coleção de cartas" })).toBeVisible();
  await expect(open).toBeVisible();
  expect(await page.evaluate(() => window.cardQa.opens)).toBe(4);
});

test("entrada manual recupera conexão, reduz movimento, respeita som desativado e abre idempotente", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = await fixture(page, { sound: false, volume: 0 });
  await simulatedCamera(page);
  state.offline = true;
  await album(page);
  await manual(page);
  await expect(page.getByText(/A conexão foi interrompida/)).toBeVisible();
  state.offline = false;
  await page.getByRole("button", { name: "Resgatar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Guardar no álbum" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pular animação" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: motionButton })).toHaveCount(0);
  await page.getByRole("button", { name: /Frente da carta/ }).click();
  await expect(page.getByRole("button", { name: /Verso da carta/ })).toHaveAttribute("data-side", "back");
  expect(await page.evaluate(() => window.cardQa.tones)).toBe(0);
  await page.getByRole("button", { name: "Guardar no álbum" }).click();
  state.alreadyOwned = true;
  await manual(page);
  await expect(page.getByRole("button", { name: "Verso", exact: true })).toBeVisible();
  await expect(page.getByText("Nova carta desbloqueada!")).toHaveCount(0);
  await page.getByRole("button", { name: "Voltar ao álbum" }).click();
  await expect(page.getByText("1 de 2 edições colecionadas")).toBeVisible();
});

async function mockMotionPermission(page: Page, permission: "granted" | "denied") {
  await page.addInitScript(result => {
    if (!window.DeviceOrientationEvent) {
      Object.defineProperty(window, "DeviceOrientationEvent", { configurable: true, value: class extends Event {} });
    }
    Object.defineProperty(window.DeviceOrientationEvent, "requestPermission", { configurable: true, value: async () => {
      sessionStorage.setItem("motion-requests", String(Number(sessionStorage.getItem("motion-requests")) + 1));
      return result;
    } });
  }, permission);
}

async function tiltDevice(page: Page) {
  await page.evaluate(() => {
    for (const [beta, gamma] of [[30, 0], [65, 30]]) {
      const event = new Event("deviceorientation");
      Object.defineProperties(event, { beta: { value: beta }, gamma: { value: gamma } });
      window.dispatchEvent(event);
    }
  });
}

test("perspectiva autorizada continua ativa após recarregar e respeita movimento reduzido", async ({ page }) => {
  await mockMotionPermission(page, "granted");
  const state = await fixture(page, { sound: false, volume: 0 });
  await album(page);
  await manual(page);
  const card = page.getByRole("button", { name: /Frente da carta/ });
  await expect(card).toBeEnabled({ timeout: 10000 });
  await page.getByRole("button", { name: motionButton }).click();
  await expect(page.getByRole("button", { name: motionButton })).toHaveCount(0);
  await tiltDevice(page);
  await expect.poll(() => card.evaluate(el => el.style.getPropertyValue("--tilt-x"))).toBe("9.00deg");
  await card.click();
  await expect(page.getByRole("button", { name: /Verso da carta/ })).toHaveAttribute("data-side", "back");
  await page.getByRole("button", { name: "Guardar no álbum" }).click();
  await expect(page.getByText("1 de 2 edições colecionadas")).toBeVisible();
  state.page = { ...state.page, cards: [owned, other], collected: 1 };
  await page.reload();
  await page.getByRole("button", { name: "Minha coleção de cartas" }).click();
  await page.getByRole("button", { name: /Luma/ }).click();
  await expect(card).toBeVisible();
  await expect(page.getByRole("button", { name: motionButton })).toHaveCount(0);
  await tiltDevice(page);
  await expect.poll(() => card.evaluate(el => el.style.getPropertyValue("--tilt-x"))).toBe("9.00deg");
  expect(await page.evaluate(() => sessionStorage.getItem("motion-requests"))).toBe("2");
  await page.getByRole("button", { name: "Voltar ao álbum" }).click();
  await page.getByRole("button", { name: /Luma/ }).click();
  await expect(card).toBeVisible();
  await tiltDevice(page);
  await expect.poll(() => card.evaluate(el => el.style.getPropertyValue("--tilt-x"))).toBe("9.00deg");
  expect(await page.evaluate(() => sessionStorage.getItem("motion-requests"))).toBe("2");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => page.locator(".collectible-tilt").evaluate(el => getComputedStyle(el).transform)).toBe("none");
});

test("arrastar inclina sem virar e o toque breve vira com sensor recusado", async ({ page }) => {
  await mockMotionPermission(page, "denied");
  const state = await fixture(page);
  state.page = { cards: [owned], collected: 1, released: 1, next: null };
  await album(page);
  await page.getByRole("button", { name: /Luma/ }).click();
  await page.getByRole("button", { name: motionButton }).click();
  await expect(page.getByRole("button", { name: motionButton })).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Minha coleção de cartas" }).click();
  await page.getByRole("button", { name: /Luma/ }).click();
  const card = page.getByRole("button", { name: /da carta Luma/ });
  await expect(card).toBeVisible();
  await expect(page.getByRole("button", { name: motionButton })).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("motion-requests"))).toBe("1");

  const rect = (await card.boundingBox())!;
  const clientY = rect.y + rect.height / 2;
  const center = rect.x + rect.width / 2;
  const pointer = { pointerId: 1, pointerType: "touch", isPrimary: true, button: 0, clientY };
  await card.dispatchEvent("pointerdown", { ...pointer, clientX: center });
  await card.dispatchEvent("pointermove", { ...pointer, clientX: center + rect.width / 3 });
  await expect.poll(() => card.evaluate(el => el.style.getPropertyValue("--tilt-y"))).toBe("6.00deg");
  await card.dispatchEvent("pointerup", { ...pointer, clientX: center + rect.width / 3 });
  await card.dispatchEvent("click", { detail: 1 });
  await expect(card).toHaveAttribute("data-side", "front");
  await expect.poll(() => card.evaluate(el => el.style.getPropertyValue("--tilt-y"))).toBe("0.00deg");
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await card.tap();
  else await card.click();
  await expect(card).toHaveAttribute("data-side", "back");
  await card.press("Enter");
  await expect(card).toHaveAttribute("data-side", "front");
});

test("sessão expirada encerra o álbum e volta à autenticação", async ({ page }) => {
  const state = await fixture(page);
  state.expired = true;
  await album(page);
  await manual(page);
  await expect(page.getByRole("dialog", { name: "Minha coleção de cartas" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Entrar no clube", exact: true })).toBeVisible();
});

test("resgate de edição lançada com o álbum aberto atualiza a grade sem nova consulta", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = await fixture(page);
  state.page = { cards: [other], released: 1, collected: 0, next: null };
  const dialog = await album(page);
  await expect(dialog.getByText("Bloqueada")).toBeVisible();
  await manual(page);
  await dialog.getByRole("button", { name: "Guardar no álbum" }).click();
  await expect(dialog.locator("button.collectible-tile")).toHaveText("Luma#087 · Atlas do Crepúsculo");
  expect(state.reads).toBe(1);
});

test("resgate atualiza também a página de edições anteriores em memória após reabrir o álbum", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = await fixture(page);
  state.page = { cards: [{ ...other, edition: 88 }], released: 2, collected: 0, next: 88 };
  await page.route("**/api/collectibles?before=88", route => route.fulfill({
    json: { cards: [locked], released: 2, collected: 0, next: null },
  }));
  const dialog = await album(page);
  const older = dialog.getByRole("button", { name: "Edições anteriores" });
  await older.click();
  await expect(dialog.getByText("Edição 087")).toBeVisible();
  await dialog.getByLabel("Fechar", { exact: true }).click();
  await page.getByRole("button", { name: "Minha coleção de cartas" }).click();
  await manual(page);
  await dialog.getByRole("button", { name: "Guardar no álbum" }).click();
  await expect(dialog.locator("button.collectible-tile")).toHaveCount(0);
  await older.click();
  await expect(dialog.locator("button.collectible-tile")).toHaveText("Luma#087 · Atlas do Crepúsculo");
  await expect(dialog.getByText("1 de 2 edições colecionadas")).toBeVisible();
});

test("administração real do D1 local emite, exporta, resgata e mantém a carta nos seis temas", async ({ page, baseURL }) => {
  test.skip(process.env.CLUB_TEST_COLLECTIBLES !== "1", "O cenário requer os ativos do D1 local isolado.");
  test.setTimeout(120_000);
  const registration = await page.request.post("/api/register", {
    headers: { Origin: baseURL! },
    data: { email: "collectibles-admin@example.test", name: "Administração QA", password: "fixture-account-889911!" },
  });
  expect(registration.ok()).toBeTruthy();
  for (const url of ["/assets/collectibles/fixture-front.webp", "/assets/%63ollectibles/fixture-front.webp",
    "/assets/collectibles/%66ixture-front.webp", "/assets//collectibles/fixture-front.webp"]) {
    const raw = await page.request.get(url);
    expect(raw.headers()["content-type"] ?? "").not.toContain("image/webp");
  }
  await page.setViewportSize({ width: 430, height: 900 });
  await page.goto("/#/admin");
  await page.getByRole("button", { name: "Cartas", exact: true }).click();
  await page.getByLabel("Número da edição").fill("87");
  await page.getByLabel("Personagem").fill("Luma");
  await page.getByLabel("Jogo", { exact: true }).fill("Atlas do Crepúsculo");
  await page.getByLabel("Arquivo da frente").fill("/assets/collectibles/fixture-front.webp");
  await page.getByLabel("Arquivo do verso").fill("/assets/collectibles/fixture-back.webp");
  await page.getByRole("button", { name: "Pré-visualizar edição" }).click();
  await page.getByLabel(/Conferi as artes/).check();
  await expect(page.getByRole("button", { name: "Confirmar e cadastrar carta" })).toBeEnabled();
  await capture(page, "06-previa-administrativa");
  await page.getByRole("button", { name: "Confirmar e cadastrar carta" }).click();
  await page.getByRole("button", { name: "QR Code", exact: true }).click();
  await page.getByRole("button", { name: "Preparar arquivos de impressão" }).click();
  async function download(name: string) {
    const result = page.waitForEvent("download");
    await page.getByRole("button", { name, exact: true }).click();
    return readFile(await (await result).path());
  }
  const svg = (await download("Baixar SVG do QR")).toString();
  const csv = (await download("Baixar CSV")).toString();
  const zip = await download("Baixar lote de SVGs");
  expect(csv.split("\r\n")).toHaveLength(3);
  expect(csv).toMatch(/^edicao,qr/);
  expect(zip.readUInt32LE(0)).toBe(0x04034b50);
  expect(zip.readUInt16LE(zip.length - 12)).toBe(1);
  expect(zip.includes(Buffer.from(svg))).toBe(true);
  expect(svg).toContain("Edição 087");
  const pixels = await page.evaluate(async svg => {
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 320; canvas.height = 350;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    return [...ctx.getImageData(0, 0, 320, 350).data];
  }, svg);
  expect(jsQR(new Uint8ClampedArray(pixels), 320, 350)?.data).toBe(csv.split("\r\n")[1].split(",")[1]);
  await page.getByRole("button", { name: "Fechar arquivos" }).click();
  await expect(page.getByText(/0 resgates · Lançada/)).toBeVisible();

  const { id } = await (await page.request.get("/api/me")).json();
  const profile = "/#/perfil/" + id;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(profile + "/acervo");
  const open = page.getByRole("button", { name: "Minha coleção de cartas" });
  await open.click();
  await expect(page.locator(".collectible-locked")).toHaveCount(1);
  await page.getByRole("button", { name: "Digitar código manualmente" }).click();
  await page.getByLabel("Código da carta").fill(csv.split("\r\n")[1].split(",")[1]);
  await page.getByRole("button", { name: "Resgatar", exact: true }).click();
  await page.getByRole("button", { name: "Guardar no álbum" }).click();
  for (const theme of [...Object.keys(consoleThemes), "modern"]) {
    await page.getByRole("dialog").getByLabel("Fechar", { exact: true }).click();
    await page.goto(profile + "/temas");
    const label = theme === "modern" ? "Arcade Moderno" : consoleThemes[theme as keyof typeof consoleThemes].name;
    await page.getByRole("button", { name: new RegExp("^" + label + "(, em uso)?$") }).click();
    await page.getByRole("button", { name: "Aplicar tema" }).click();
    await expect(page.getByText("Tema aplicado.", { exact: true })).toBeVisible();
    await page.goto(profile + "/acervo");
    await page.reload();
    await open.click();
    await expect(page.locator("html")).toHaveAttribute("data-console-theme", theme);
    await expect(page.getByText("1 de 1 edições colecionadas")).toBeVisible();
    const tile = page.locator("button.collectible-tile");
    await expect(tile).toHaveText("Luma#087 · Atlas do Crepúsculo");
    await expect(tile.locator("img")).toBeVisible();
    await expect.poll(() => tile.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await tile.click();
    const inspection = page.getByRole("dialog", { name: "Detalhes da carta" });
    await expect(inspection.getByText("Na sua coleção")).toBeVisible();
    await inspection.getByRole("button", { name: "Voltar ao álbum" }).click();
  }
});
