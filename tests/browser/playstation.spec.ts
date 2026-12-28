import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { expect, test, type Locator } from "@playwright/test";
import { contrastRatio, defaultAppearance } from "../../shared/appearance";

test.use({ serviceWorkers: "block" });

test("PlayStation exibe os controles e a seleção azul nos dois modos", async ({ page, baseURL, browserName }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const origin = new URL(baseURL!).origin;
  await page.route(url => url.origin !== origin, route => route.abort("blockedbyclient"));
  const headers = { Origin: origin };
  const registration = await page.request.post("/api/register", {
    headers, maxRedirects: 0,
    data: { email: `playstation-${randomUUID()}@example.test`, name: "Lia Prado", password: "senha-local-e2e-123456!" },
  });
  expect(registration.ok()).toBeTruthy();
  const appearance = await page.request.put("/api/appearance", {
    headers, maxRedirects: 0,
    data: { ...defaultAppearance, consoleTheme: "playstation" },
  });
  expect(appearance.ok()).toBeTruthy();

  const photo = await page.request.post("/api/images", {
    headers: { ...headers, "Content-Type": "image/jpeg" }, maxRedirects: 0,
    data: await readFile("tests/fixtures/photo.jpg"),
  });
  expect(photo.ok()).toBeTruthy();
  const { id: photoId } = await photo.json();
  await page.route(url => url.pathname === "/api/images/" + photoId, route =>
    route.fulfill({ path: "tests/fixtures/gameplay.png", contentType: "image/png" })
  );
  const post = await page.request.post("/api/posts", {
    headers, maxRedirects: 0, data: { body: "Foto do clube", spoiler: false, images: [photoId] },
  });
  expect(post.ok()).toBeTruthy();

  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-console-theme", "playstation");
  await expect(page.locator(".playstation-controls")).toBeVisible();
  expect((await page.locator(".topbar .brand-logo").boundingBox())!.width).toBeLessThanOrEqual(106);
  const nav = page.getByRole("navigation", { name: "Navegação principal móvel" });
  const games = nav.getByRole("link", { name: "Jogos" });
  const checkHeader = async () => {
    const header = page.locator(".topbar");
    const lid = await header.evaluate(element => {
      const box = element.getBoundingClientRect();
      const logo = element.querySelector(".playstation-controls")!.getBoundingClientRect();
      const style = getComputedStyle(element, "::after");
      return {
        content: style.content,
        pointerEvents: style.pointerEvents,
        width: parseFloat(style.width),
        height: parseFloat(style.height),
        availableWidth: box.width,
        availableHeight: logo.top - box.top - parseFloat(style.top),
        headerHeight: box.height,
      };
    });
    expect(lid.content).toBe('""');
    expect(lid.pointerEvents).toBe("none");
    expect(lid.width).toBeGreaterThanOrEqual(lid.availableWidth / 2);
    expect(lid.width).toBeLessThan(lid.availableWidth);
    expect(lid.height).toBeGreaterThanOrEqual(18);
    expect(lid.height).toBeLessThanOrEqual(lid.availableHeight);
    expect(lid.headerHeight).toBeLessThanOrEqual(76);
  };
  const expectDock = async () => {
    await expect(nav).toHaveCSS("background-image", /ps-profile\/dock/);
    for (const icon of await nav.locator("svg").all()) await expect(icon).toBeHidden();
    const active = nav.locator("a[aria-current='page']");
    expect(await active.evaluate(link => getComputedStyle(link, "::after").backgroundColor)).toBe("rgb(198, 234, 255)");
  };
  const expectFocusRing = async (control: Locator) => {
    await expect(control).toBeFocused();
    await expect(control).toHaveCSS("outline-style", "solid");
    await expect(control).toHaveCSS("outline-width", "2px");
    await expect(control).toHaveCSS("outline-color", "rgb(253, 250, 255)");
    await expect(control).toHaveCSS("box-shadow", /rgb\(28, 24, 38\).*inset/);
  };
  const checkMobileLayout = async () => {
    await checkHeader();
    await expectDock();
    const controls = nav.locator(":scope > :is(a, button)");
    await expect(controls).toHaveCount(5);
    for (const control of await controls.all()) {
      const bounds = (await control.boundingBox())!;
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      await expect(control).toBeInViewport({ ratio: 1 });
      const label = control.locator("span").first();
      await expect(label).toBeVisible();
      expect(await label.evaluate(element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const text = range.getBoundingClientRect();
        const target = element.parentElement!.getBoundingClientRect();
        return text.width > 0 && text.left >= target.left && text.right <= target.right;
      })).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  };
  await expectDock();
  await games.click();
  await expect(page.getByRole("heading", { name: "Jogos", exact: true })).toBeVisible();
  await expect(games).toHaveAttribute("aria-current", "page");
  const gamesTabs = page.getByRole("navigation", { name: "Seções de jogos" });
  const explore = gamesTabs.getByRole("link", { name: "Explorar" });
  const archive = gamesTabs.getByRole("link", { name: "Acervo do clube" });
  await expect(explore).toHaveCSS("background-image", /ps-profile\/selected/);
  const catalog = page.locator(".catalog-unavailable");
  await expect(catalog.getByRole("heading", { name: "Catálogo temporariamente indisponível" })).toBeVisible();
  await expect(catalog.getByRole("link", { name: "Ver acervo do clube" })).toBeVisible();
  await expect(catalog).toHaveCSS("box-shadow", /rgb\(54, 54, 70\).*inset/);
  await expect(explore).toHaveCSS("text-decoration-line", "underline");

  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await expect(root).toHaveAttribute("data-appearance-mode", colorScheme);
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await checkMobileLayout();
      for (const tab of await gamesTabs.getByRole("link").all()) {
        const bounds = (await tab.boundingBox())!;
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
      }
      await explore.focus();
      // O WebKit pode excluir links da ordem de Tab conforme a preferência do navegador.
      if (browserName === "webkit") {
        await page.keyboard.press("Tab");
        await archive.focus();
      } else await page.keyboard.press("Tab");
      await expectFocusRing(archive);
      if (browserName === "webkit") await explore.focus();
      else await page.keyboard.press("Shift+Tab");
      await expectFocusRing(explore);
    }
    await expect(page.locator(".workspace")).toHaveCSS("background-image", /ps-profile\/metal/);
    await expect(games).toHaveCSS("color", "rgb(255, 255, 255)");
    expect(contrastRatio("#ffffff", "#3c3745")).toBeGreaterThanOrEqual(4.5);
    await page.screenshot({ path: testInfo.outputPath("playstation-" + colorScheme + ".png") });
  }

  await page.setViewportSize({ width: 320, height: 740 });
  expect((await page.locator(".topbar .brand-logo").boundingBox())!.width).toBeLessThanOrEqual(90);
  await expect(page.locator(".playstation-controls")).toHaveCSS("background-image", /playstation-logo/);
  const create = nav.getByRole("button", { name: "Criar" });
  await expect(create.locator("svg")).toBeHidden();
  expect(await create.evaluate(button => getComputedStyle(button, "::before").content)).toBe("none");
  await games.focus();
  if (browserName === "webkit") await create.focus();
  else await page.keyboard.press("Tab");
  await expectFocusRing(create);
  await page.keyboard.press("Space");
  const menu = page.getByRole("dialog", { name: "Criar no clube" });
  await expect(menu.getByRole("button", { name: /Publicar no feed/ })).toBeInViewport();
  await expect(menu.getByRole("button", { name: /Publicar no feed/ })).toHaveCSS("background-image", /ps-profile\/rail/);
  await expect(menu.getByRole("button", { name: /Compartilhar foto/ })).toBeInViewport();
  await expect(menu.getByRole("link", { name: /Avaliar jogo/ })).toBeInViewport();
  const close = menu.getByRole("button", { name: "Fechar" });
  await expect(close).toHaveCSS("background-image", /playstation-key-circle/);
  await expect(close.locator("svg")).toHaveCSS("visibility", "hidden");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(create).toBeFocused();
  expect((await nav.boundingBox())!.x).toBeGreaterThan(0);
  await create.click();
  await menu.getByRole("button", { name: /Publicar no feed/ }).click();
  const composer = page.getByRole("dialog", { name: "Nova publicação" });
  await composer.getByRole("button", { name: "Continuar sem foto" }).click();
  await composer.getByLabel("O que você anda jogando?").fill("Teste visual local.");
  const publish = composer.getByRole("button", { name: "Publicar", exact: true });
  const composerClose = composer.getByRole("button", { name: "Fechar", exact: true });
  await expect(publish).toHaveCSS("background-image", /ps-profile\/qr/);
  await expect(composerClose).toHaveCSS("background-image", /playstation-key-circle/);
  const [publishBounds, closeBounds] = await Promise.all([publish.boundingBox(), composerClose.boundingBox()]);
  expect(publishBounds!.x + publishBounds!.width).toBeLessThan(closeBounds!.x);
  await composerClose.click();

  await nav.getByRole("link", { name: "Perfil" }).click();
  await expect(page.getByRole("heading", { name: "Lia Prado" })).toBeVisible();
  await expectDock();
  expect(await create.evaluate(button => getComputedStyle(button, "::before").content)).toBe("none");
  await expect(page.getByRole("button", { name: "Opções do perfil" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Experiência neste nível" })).toBeVisible();
  const screen = page.locator(".credential-paper");
  await expect(screen).toHaveCSS("animation-name", "none");
  const frame = page.locator(".credential-border");
  await expect(frame).toHaveCSS("background-image", /ps-profile\/monitor/);
  expect(await frame.evaluate(element => getComputedStyle(element, "::after").backgroundImage)).toContain("playstation-recess");
  await page.evaluate(async () => {
    for (const path of ["/design/console/ps-profile/monitor.webp", "/design/playstation-recess.webp"]) {
      const image = new Image();
      image.src = path;
      await image.decode();
    }
  });
  const qr = page.getByRole("button", { name: "Mostrar QR" });
  await expect(qr).toHaveCSS("background-image", /ps-profile\/qr/);
  await qr.click();
  await expect(page.getByRole("img", { name: "QR de presença" })).toBeVisible();
  const qrClose = page.getByRole("dialog", { name: "Sua carteirinha" }).getByRole("button", { name: "Fechar" });
  await expect(qrClose).toHaveCSS("background-image", /playstation-key-circle/);
  await qrClose.click();
  const tile = page.locator(".profile-post-tile").first();
  await expect(tile.locator("img")).toBeVisible();
  await expect(tile).toHaveCSS("border-top-width", "2px");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const colorScheme of ["dark", "light"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await expect(root).toHaveAttribute("data-appearance-mode", colorScheme);
      await checkMobileLayout();
    }
    await page.screenshot({ path: testInfo.outputPath("playstation-perfil-" + width + ".png") });
  }

  await games.click();
  await expect(page.getByRole("heading", { name: "Jogos", exact: true })).toBeVisible();
  await expectDock();
  await nav.getByRole("link", { name: "Clube" }).click();
  await expect(page.getByRole("heading", { name: "Encontro do mês" })).toBeVisible();
  await expectDock();
  await games.click();
  await expect(page.locator(".content-grid")).toHaveCSS("padding-inline-start", "12px");
  await expect(page.locator('#main-content[data-retained-section="games"]')).toHaveCSS("outline-style", "none");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await nav.getByRole("link", { name: "Perfil" }).click();
  await page.getByRole("button", { name: "Opções do perfil" }).click();
  await page.getByRole("dialog", { name: "Opções do perfil" }).getByRole("button", { name: "Configurações" }).click();
  await page.locator(".theme-entry").click();
  const preview = page.getByRole("group", { name: "Tela da prévia" });
  await expect(preview).toHaveCSS("background-image", /ps-profile\/dock/);
  await preview.getByRole("button", { name: "Perfil", exact: true }).click();
  await expect(preview.getByRole("button", { name: "Perfil", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
