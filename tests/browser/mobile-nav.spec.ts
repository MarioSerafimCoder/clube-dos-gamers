import { test, expect } from "@playwright/test";

test("a navegação inferior continua tocável depois de rolar a home no navegador móvel", async ({ page }) => {
  test.setTimeout(45000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  await page.getByLabel("Seu nome", { exact: true }).fill("Membro de teste móvel");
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
  const navigation = page.getByRole("navigation", { name: "Navegação principal móvel" });
  await navigation.getByRole("link", { name: "Clube" }).tap().catch(() => navigation.getByRole("link", { name: "Clube" }).click());
  await expect(page.getByRole("heading", { name: "Encontro do mês" })).toBeVisible();
  await page.goto("/#/");
  await expect(page.locator("article.post").first()).toBeVisible();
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
});
