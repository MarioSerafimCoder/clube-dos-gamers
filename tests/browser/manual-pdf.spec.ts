import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { readFile, writeFile } from "node:fs/promises";
import type { ManualDocument } from "../../shared/manual";

test.use({ serviceWorkers: "block", reducedMotion: "reduce", acceptDownloads: true });

async function clickStickyExport(page: Page, button: ReturnType<Page["getByRole"]>) {
  // Locator clicks may scroll the sticky toolbar's original position into view.
  const bounds = await button.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.click(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
}

const password = "senha-local-e2e-123456!";
const chapterTitle = "Participação fictícia";
const fixturePhoto = Buffer.from("UklGRmAAAABXRUJQVlA4IFQAAAAQCACdASrAAIAAPjEYi0QiIaEQNAAgAwS0t3C6+AAd0OqpNkxDqqTZMQ6qk2TEOqpNkxDqqTZMQ6qk2TEOqpNkxDqqTZMQ6qbAAP7/6dZAAAAAAAA=", "base64");

async function guard(context: BrowserContext, origin: string) {
  await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
}

async function login(request: APIRequestContext, origin: string, email: string) {
  const data = { email, name: "Conta sintética do manual", password };
  const registered = await request.post(origin + "/api/register", { headers: { Origin: origin }, data, maxRedirects: 0 });
  if (!registered.ok()) {
    const result = await request.post(origin + "/api/auth/sign-in/email", { headers: { Origin: origin }, data: { email, password }, maxRedirects: 0 });
    expect(result.status()).toBe(200);
  }
  const response = await request.get(origin + "/api/me", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  return response.json();
}

async function seedManual(admin: APIRequestContext, origin: string) {
  const request = async (path: string, method = "GET", data?: unknown, contentType = "application/json") => {
    const response = await admin.fetch(origin + "/api" + path, { method, data, headers: { Origin: origin, "Content-Type": contentType }, maxRedirects: 0 });
    expect(response.ok(), `${method} ${path} status ${response.status()}`).toBeTruthy();
    return response.json();
  };
  const { asset } = await request("/admin/manual/media", "POST", fixturePhoto, "image/webp");
  const document: ManualDocument = {
    edition: "Edição sintética QA 001", chapters: [
      { slug: "capa", layout: "cover", theme: "paper", label: "Ensaio", title: "Capa", intro: "Edição sintética", images: [], blocks: [] },
      { slug: "participacao", layout: "article", theme: "paper", label: "Ensaio", title: chapterTitle, intro: "Texto sintético", images: [{ asset, alt: "Ilustração fictícia" }], blocks: [{ title: "Regras fictícias", text: "Conteúdo de regressão para a leitura. ".repeat(55) }] },
      { slug: "fim", layout: "closing", theme: "paper", label: "Ensaio", title: "Fim fictício", intro: "Até o encontro fictício.", images: [], blocks: [] },
    ],
  };
  const { draft } = await request("/admin/manual");
  const { id } = await request("/admin/manual/draft", "PUT", { document, expected: draft, summary: "Fixture de exportação" });
  await request("/admin/manual/publish", "POST", { revision: id });
  return id;
}

async function readerGeometry(page: Page) {
  return page.evaluate(() => {
    const rect = (selector: string) => {
      const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect();
      return { x, y, width, height };
    };
    const root = document.documentElement;
    const style = getComputedStyle(document.body);
    return {
      scroll: window.scrollY, documentWidth: root.clientWidth, documentHeight: root.scrollHeight,
      overflow: style.overflow, focus: document.activeElement?.tagName + "." + document.activeElement?.className,
      grid: rect(".manual-reader-grid"), chapter: rect("#participacao"), notice: rect(".manual-notice"),
    };
  });
}

async function siteStyle(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const body = getComputedStyle(document.body);
    const nav = document.querySelector(".side-nav")!;
    const navStyle = getComputedStyle(nav);
    return {
      appearance: root.getAttribute("data-console-theme"), mode: root.getAttribute("data-appearance-mode"),
      font: body.fontFamily, background: body.backgroundColor, color: body.color, overflow: body.overflow,
      nav: { font: navStyle.fontFamily, color: navStyle.color, display: navStyle.display, width: nav.getBoundingClientRect().width },
    };
  });
}

test("exportação PDF preserva leitura, modal e estilo do Clube dos Gamers", async ({ page, context, browser, baseURL }, testInfo) => {
  test.skip(testInfo.project.name.startsWith("mobile-"), "A exportação é exclusiva do desktop.");
  test.setTimeout(90_000);
  const origin = new URL(baseURL!).origin;
  expect(new URL(origin).hostname).toBe("127.0.0.1");
  await guard(context, origin);
  await page.setViewportSize({ width: 1100, height: 800 });
  const admin = await browser.newContext({ baseURL: origin, serviceWorkers: "block" });
  try {
    await guard(admin, origin);
    expect(await login(admin.request, origin, "frontend@example.test")).toMatchObject({ status: "active", role: "admin" });
    const revision = await seedManual(admin.request, origin);
    const memberEmail = `manual-pdf-${testInfo.project.name || "chromium"}@example.test`;
    expect(await login(context.request, origin, memberEmail)).toMatchObject({ status: "active", role: "member" });
    const published = await context.request.get(origin + "/api/manual", { maxRedirects: 0 });
    expect(published.status()).toBe(200);
    expect((await published.json()).id).toBe(revision);
    expect(published.headers()["cache-control"]).toBe("private, no-store");

    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Navegação principal", exact: true })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const beforeSite = await siteStyle(page);
    await page.evaluate(() => { location.hash = "#/manual"; });
    await expect(page.getByRole("heading", { name: chapterTitle, exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sumário", exact: true })).toBeVisible();
    await page.getByLabel("Pesquisar no manual").fill("participacao");
    await page.locator(".manual-toc-link").click();
    await expect(page).toHaveURL(/#\/manual\/participacao$/);
    await expect(page.getByRole("img", { name: "Ilustração fictícia" })).toBeVisible();
    await expect.poll(() => page.locator("#participacao img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Modo escuro" }).click();
    await expect(page.locator("#manual-reader")).toHaveClass("manual-reader-dark");
    await page.evaluate(async () => {
      await document.fonts.ready;
      document.getElementById("participacao")!.scrollIntoView({ block: "start", behavior: "instant" });
    });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    const exportButton = page.getByRole("button", { name: "Gerar PDF" });
    const before = await readerGeometry(page);
    await page.screenshot({ path: testInfo.outputPath("before.png") });
    await clickStickyExport(page, exportButton);
    const dialog = page.getByRole("dialog", { name: "Configurar PDF" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Formato do papel")).toHaveValue("A5");
    await expect(dialog.getByLabel("Sangria por lado (mm)")).toHaveValue("3");
    const during = await readerGeometry(page);
    await page.screenshot({ path: testInfo.outputPath("dialog.png"), animations: "disabled" });
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).toHaveCount(0);
    const cancelled = await readerGeometry(page);
    expect.soft(cancelled.scroll).toBeCloseTo(before.scroll, 0);
    expect.soft(cancelled.overflow).toBe(before.overflow);
    await expect.soft(exportButton).toBeFocused({ timeout: 1000 });

    await clickStickyExport(page, exportButton);
    const downloadPromise = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "Baixar PDF" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("manual-do-jogador-a5.pdf");
    const path = testInfo.outputPath("manual-sintetico.pdf");
    await download.saveAs(path);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("status")).toHaveText("PDF gerado. Confira os downloads do navegador.");
    const after = await readerGeometry(page);
    await page.screenshot({ path: testInfo.outputPath("after.png") });
    const geometry = testInfo.outputPath("geometry.json");
    await writeFile(geometry, JSON.stringify({ before, during, cancelled, after }, null, 2));
    await testInfo.attach("geometria", { contentType: "application/json", path: geometry });
    for (const state of [during, cancelled, after]) {
      expect.soft(state.scroll).toBeCloseTo(before.scroll, 0);
      expect.soft(state.grid.x).toBeCloseTo(before.grid.x, 0);
      expect.soft(state.grid.width).toBeCloseTo(before.grid.width, 0);
      expect.soft(state.chapter.y).toBeCloseTo(before.chapter.y, 0);
      expect.soft(state.chapter.width).toBeCloseTo(before.chapter.width, 0);
    }
    expect.soft(after.overflow).toBe(before.overflow);
    await expect.soft(exportButton).toBeFocused({ timeout: 1000 });
    await expect(page.locator("#manual-reader")).toHaveClass("manual-reader-dark");
    await expect(page.getByLabel("Pesquisar no manual")).toHaveValue("participacao");

    const pdf = await PDFDocument.load(await readFile(path));
    expect(pdf.getSubject()).toBe("Edição sintética QA 001");
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(3);
    const mm = (value: number) => Math.round(value * 25.4 / 72 * 100) / 100;
    for (const sheet of pdf.getPages()) {
      expect([mm(sheet.getTrimBox().width), mm(sheet.getTrimBox().height)]).toEqual([148, 210]);
      expect([mm(sheet.getBleedBox().width), mm(sheet.getBleedBox().height)]).toEqual([154, 216]);
      expect([mm(sheet.getSize().width), mm(sheet.getSize().height)]).toEqual([154, 216]);
    }
    const embeddedFonts = pdf.context.enumerateIndirectObjects().filter(([, object]) => object instanceof PDFDict && object.has(PDFName.of("FontFile2")));
    expect(embeddedFonts.length).toBeGreaterThanOrEqual(3);

    await page.getByRole("navigation", { name: `Navegação de ${chapterTitle}` }).getByRole("link", { name: /Fim fictício/ }).click();
    await expect(page).toHaveURL(/#\/manual\/fim$/);
    await page.getByRole("link", { name: "Voltar ao Clube dos Gamers" }).first().click();
    await expect(page.getByRole("navigation", { name: "Navegação principal", exact: true })).toBeVisible();
    await expect(page.locator("#manual-reader, dialog.manual-pdf-dialog")).toHaveCount(0);
    expect(await siteStyle(page)).toEqual(beforeSite);
    await page.screenshot({ path: testInfo.outputPath("site-after.png") });
    expect(errors).toEqual([]);

    await page.evaluate(() => { location.hash = "#/manual"; });
    await expect(page.getByRole("heading", { name: chapterTitle, exact: true })).toBeVisible();
    for (const width of [320, 390, 430, 920]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(exportButton).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    }
  } finally {
    await admin.close();
  }
});
