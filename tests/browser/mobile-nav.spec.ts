import { test, expect } from "@playwright/test";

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
  await page.getByLabel("Código do convite").fill("e2e-mobile-nav-invite");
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
  await page.evaluate(() => window.scrollTo(0, 220));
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
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/posts/updates?*", async route => { await waiting; await route.continue(); });
  const syncing = page.waitForRequest("**/api/posts/updates?*");
  await navigation.getByRole("link", { name: "Início" }).click();
  try {
    await syncing;
    await expect(page.locator("article.post")).toHaveCount(loadedPosts);
    await expect(page.getByRole("button", { name: "Atualizar feed" })).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(previousScroll, 0);
    expect(pagesRequested).toBe(0);
  } finally { release(); }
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
  await page.mouse.click(hit.button[0] + hit.button[2] / 2, hit.button[1] + hit.button[3] / 2);
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Criar no clube" })).toBeVisible();
  await page.getByRole("link", { name: /Criar desafio/ }).evaluate((link) => (link as HTMLAnchorElement).click());
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Novo desafio" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Fechar", exact: true }).click();
  await navigation.getByRole("link", { name: "Perfil", exact: true }).click();
  const isAndroid = await page.evaluate(() => /Android/i.test(navigator.userAgent));
  await expect(page.getByRole("link", { name: "Baixar app Android" })).toHaveCount(isAndroid ? 1 : 0);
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
