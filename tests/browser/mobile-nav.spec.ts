import { openCreate } from "../fixtures/composer";
import { test, expect } from "@playwright/test";
import { consoleThemes, defaultAppearance } from "../../shared/appearance";

test("a navegação inferior continua tocável depois de rolar a home no navegador móvel", async ({ page }) => {
  test.setTimeout(45000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  const nameField = page.getByLabel("Seu nome", { exact: true });
  expect(await nameField.evaluate((field) => parseFloat(getComputedStyle(field).fontSize))).toBeGreaterThanOrEqual(16);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await nameField.focus();
    const before = await nameField.boundingBox();
    await nameField.fill("Membro de teste móvel");
    const after = await nameField.boundingBox();
    expect(after?.x).toBe(before?.x);
    expect(after?.y).toBe(before?.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.evaluate(() => visualViewport?.scale ?? 1)).toBe(1);
  }
  await page.getByLabel("E-mail", { exact: true }).fill("mobile-nav@example.test");
  await page.getByLabel("Senha", { exact: true }).fill("senha-local-e2e-123456!");
  await page.getByRole("button", { name: "Criar minha conta" }).click();
  await expect(page.getByRole("button", { name: "Criar", exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const post = async <T,>(path: string, data: unknown): Promise<T> => {
      const response = await fetch("/api" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (!response.ok) throw new Error(`${path}: ${await response.text()}`);
      return response.json() as Promise<T>;
    };
    await post("/meetings", { title: "Encontro de teste", starts: Math.floor(Date.now() / 1000) + 3600, location: "Sede do clube", address: "Endereço de teste", maps: null, description: "", slots: [] });
    for (let index = 0; index < 5; index++)
      await post("/posts", { body: `Publicação fictícia ${index + 1} para rolar a home.`, link: null, game: null, spoiler: false, mentions: [], images: [] });
  });
  await page.reload();
  await expect.poll(() => page.locator("article.post").count()).toBeGreaterThanOrEqual(5);
  await expect(page.locator(".month-loading")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready.then(() => window.scrollTo({top:220, behavior:"instant"})));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const previousScroll = await page.evaluate(() => window.scrollY);
  const loadedPosts = await page.locator("article.post").count();
  const navigation = page.getByRole("navigation", { name: "Navegação principal móvel" });
  await navigation.getByRole("link", { name: "Clube" }).tap().catch(() => navigation.getByRole("link", { name: "Clube" }).click());
  await expect(page.getByRole("heading", { name: "Encontro do mês" })).toBeVisible();
  let pagesRequested = 0;
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/api/posts") pagesRequested++;
  });
  let updatesRequested = 0;
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/api/posts/updates") updatesRequested++;
  });
  await navigation.getByRole("link", { name: "Início" }).click();
  await expect(page.locator("article.post:visible")).toHaveCount(loadedPosts);
  await expect(page.getByRole("button", { name: "Atualizar feed" })).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(previousScroll, 0);
  expect(pagesRequested).toBe(0);
  expect(updatesRequested).toBe(0);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  const hit = await page.evaluate(() => {
    const nav = document.querySelector<HTMLElement>(".bottom-nav")!;
    const button = nav.querySelector<HTMLElement>(".nav-publish")!;
    const box = button.getBoundingClientRect();
    const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return { navPosition: getComputedStyle(nav).position, navZ: getComputedStyle(nav).zIndex, button: [box.x, box.y, box.width, box.height], hit: target?.outerHTML.slice(0, 180), scrollY };
  });
  console.log("mobile bottom nav hit-test", JSON.stringify(hit));
  expect(hit.navPosition).toBe("fixed");
  expect(hit.hit).toMatch(/nav-publish|<svg|<use/);
  await openCreate(page, () => page.mouse.click(hit.button[0] + hit.button[2] / 2, hit.button[1] + hit.button[3] / 2));
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Nova publicação" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Criar desafio/ })).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "Fechar", exact: true }).click();
  await navigation.getByRole("link", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Opções do perfil" }).click();
  await page.getByRole("dialog", { name: "Opções do perfil" }).getByRole("button", { name: "Configurações" }).click();
  const profileSettings = page.getByRole("dialog", { name: "Configurações do perfil" });
  await expect(profileSettings).toBeVisible();
  const isAndroid = await page.evaluate(() => /Android/i.test(navigator.userAgent));
  await expect(profileSettings.getByRole("link", { name: "Baixar app Android" })).toHaveCount(isAndroid ? 1 : 0);
  if (isAndroid) {
    const download = await page.request.get("/downloads/clube-dos-gamers.apk");
    expect(download.ok()).toBe(true);
    expect(download.headers()["content-type"]).toContain("application/vnd.android.package-archive");
    expect((await download.body()).subarray(0, 2).toString()).toBe("PK");
    const association = await page.request.get("/.well-known/assetlinks.json");
    expect(association.ok()).toBe(true);
    expect((await association.json())[0].target.package_name).toBe("br.com.marioserafim.clubedosgamers");
  }

});

test("a barra flutua em todos os temas e a carteirinha Color mantém suas ações", async ({ page, baseURL }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  const headers = { Origin: new URL(baseURL!).origin };
  const registration = await page.request.post("/api/register", {
    headers,
    data: { email: "game-boy-color@example.test", name: "Lia Monteiro", password: "senha-local-e2e-123456!" },
  });
  expect(registration.ok()).toBe(true);
  const { id } = await (await page.request.get("/api/me")).json();
  const nav = page.getByRole("navigation", { name: "Navegação principal móvel" });

  await page.goto("/#/perfil/" + id);
  for (const consoleTheme of [null, ...Object.keys(consoleThemes)]) {
    const preference = await page.request.put("/api/appearance", {
      headers, data: { ...defaultAppearance, consoleTheme },
    });
    expect(preference.ok()).toBe(true);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-console-theme", consoleTheme ?? "modern");
    await expect(nav.getByRole("link", { name: "Perfil" })).toHaveAttribute("aria-current", "page");
    const layout = await nav.evaluate(element => {
      const box = element.getBoundingClientRect();
      return {
        left: box.left, right: innerWidth - box.right, bottom: innerHeight - box.bottom,
        overflow: document.documentElement.scrollWidth - innerWidth,
        targets: Array.from(element.children, child => {
          const rect = child.getBoundingClientRect();
          return Math.min(rect.width, rect.height);
        }),
      };
    });
    expect(layout.left).toBeGreaterThanOrEqual(8);
    expect(layout.right).toBeGreaterThanOrEqual(8);
    expect(layout.bottom).toBeGreaterThanOrEqual(8);
    expect(layout.overflow).toBeLessThanOrEqual(0);
    expect(Math.min(...layout.targets)).toBeGreaterThanOrEqual(44);
  }

  const appearance = await page.request.put("/api/appearance", {
    headers, data: { ...defaultAppearance, consoleTheme: "gameboy-color" },
  });
  expect(appearance.ok()).toBe(true);
  await page.reload();
  const card = page.getByRole("region", { name: "Perfil de Lia Monteiro" });
  await expect(card.getByRole("heading", { name: "Lia Monteiro" })).toBeVisible();
  await expect(card.getByRole("progressbar", { name: "Experiência neste nível" })).toBeVisible();
  await expect(card.locator(".credential-console-label")).toBeVisible();
  await expect(card.locator(".credential-paper")).toHaveCSS("background-image", /linear-gradient/);
  await expect(card.getByRole("button", { name: "Opções do perfil" })).toBeVisible();
  await page.getByRole("button", { name: "Opções do perfil" }).click();
  await page.getByRole("dialog", { name: "Opções do perfil" }).getByRole("button", { name: "Configurações" }).click();
  const settings = page.getByRole("dialog", { name: "Configurações do perfil" });
  await expect(settings).toBeVisible();
  await settings.getByRole("button", { name: "Fechar", exact: true }).click();
  await card.getByRole("button", { name: "Mostrar QR" }).click();
  const qr = page.getByRole("dialog", { name: "Sua carteirinha" });
  await expect(qr.getByRole("img", { name: "QR de presença" })).toBeVisible();
  await qr.getByRole("button", { name: "Fechar", exact: true }).click();

  const create = await openCreate(page, () => nav.getByRole("button", { name: "Criar", exact: true }).click());
  await expect(create).toBeVisible();
  const gap = await create.evaluate(element => innerHeight - element.getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(8);
  await create.getByRole("button", { name: "Fechar", exact: true }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await expect(page.locator("html")).toHaveAttribute("data-appearance-mode", colorScheme);
    await page.screenshot({ path: testInfo.outputPath("game-boy-color-" + colorScheme + ".png") });
  }
  await page.setViewportSize({ width: 1024, height: 800 });
  await expect(nav).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Navegação principal", exact: true })).toBeVisible();
});
