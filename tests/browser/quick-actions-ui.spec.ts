import { expect, test } from "@playwright/test";

test("A criação de publicação reabre com o rascunho após navegar", async ({ page, baseURL }) => {
  const registration = await page.request.post("/api/register", {
    headers: { Origin: new URL(baseURL!).origin },
    data: { name: "Teste de criação", email: "monthly-ui@example.test", password: "senha-local-e2e-123456!" },
  });
  expect(registration.ok()).toBeTruthy();
  const headers = { Origin: new URL(baseURL!).origin };
  const game = await page.request.post("/api/games", { headers, data: {
    title: "Jogo de teste", platform: "Super Nintendo", genre: "RPG", year: 1995,
    details: { developer: "Square", synopsis: "Uma aventura através do tempo para salvar o futuro.", legal: "Mídia original.", trivia: "" },
  } });
  expect(game.ok(), await game.text()).toBeTruthy();
  const cycle = await page.request.post("/api/cycles", { headers, data: { game: (await game.json()).id, month: "2017-04" } });
  expect(cycle.ok()).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/");
  await expect(page.locator(".month-card")).toBeVisible();

  const openComposer = async () => {
    await page.getByRole("button", { name: "Criar", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Criar no clube" });
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: /Publicar no feed/ }).click();
    await page.getByRole("button", { name: "Continuar sem foto" }).click();
    await expect(page.getByLabel("O que você anda jogando?")).toBeVisible();
  };

  await openComposer();
  await page.getByLabel("O que você anda jogando?").fill("Rascunho local que deve permanecer.");
  await page.getByRole("dialog").getByRole("button", { name: "Fechar" }).click();
  await expect(page.getByLabel("O que você anda jogando?")).toHaveCount(0);
  await page.goto("/#/clube");
  await expect(page.getByRole("heading", { name: "Clube", exact: true })).toBeVisible();
  await page.goto("/#/");
  await expect(page.locator(".month-card")).toBeVisible();
  await openComposer();
  await expect(page.getByLabel("O que você anda jogando?")).toHaveValue("Rascunho local que deve permanecer.");
});
