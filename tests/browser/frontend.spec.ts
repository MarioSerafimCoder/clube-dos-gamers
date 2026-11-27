import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
test("Fluxos do clube, APIs reais e sete larguras", async ({
  page,
  context,
}, testInfo) => {
  const screenshots = testInfo.project.name ? ".local/screenshots/" + testInfo.project.name : ".local/screenshots";
  let requests: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith("/api/") && !url.pathname.startsWith("/api/images/"))
      requests.push(r.method() + " " + url.pathname);
  });
  const sample = async (label: string) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    console.log(label, JSON.stringify(requests));
    requests = [];
  };
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  await page.getByLabel("Seu nome", { exact: true }).fill("Alex do Clube");
  await page
    .getByLabel("Código do convite")
    .fill("e2e-local-invite-for-testing-only");
  await page
    .getByLabel("E-mail", { exact: true })
    .fill("frontend@example.test");
  await page
    .getByLabel("Senha", { exact: true })
    .fill("senha-local-e2e-123456!");
  await page.getByRole("button", { name: "Criar minha conta" }).click();
  await expect(
    page.getByRole("button", { name: "Compartilhe sua gameplay…" }),
  ).toBeVisible();
  async function api(path: string, body: unknown, method = "POST") {
    return page.evaluate(
      async ({ path, body, method }) => {
        const response = await fetch("/api" + path, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!response.ok) throw Error(await response.text());
        return response.json();
      },
      { path, body, method },
    );
  }
  const game = await api("/games", {
    title: "Aventura da Ilha",
    platform: "16 bits",
    genre: "Aventura",
    year: 1994,
    details: {
      synopsis:
        "Uma ilha cheia de segredos e caminhos para descobrir. Jogo fictício do ambiente de testes.",
      developer: "Estúdio do Clube",
      trivia: "A jornada vale tanto quanto a chegada.",
      legal: "Dados fictícios para desenvolvimento.",
    },
  });
  const now = new Date(),
    month = now
      .toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" })
      .slice(0, 7);
  await api("/cycles", { game: game.id, month });
  const meeting = await api("/meetings", {
    title: "Uma noite de jogos",
    starts: Math.floor(Date.now() / 1000) + 86400,
    location: "Sede do clube",
    address: "Endereço fictício de testes",
    maps: null,
    description: "Traga seu controle e uma boa história.",
    slots: [Math.floor(Date.now() / 1000) + 90000],
  });
  const poll = await api("/polls", {
    title: "Nossa próxima aventura",
    opens: Math.floor(Date.now() / 1000) - 60,
    closes: Math.floor(Date.now() / 1000) + 86400,
  });
  await api("/polls/" + poll.id + "/nominations", {
    game: game.id,
    reason: "Vamos explorar essa ilha juntos.",
  });
  await api(
    "/admin/settings",
    { welcome: "Cada pessoa joga no seu ritmo. O encontro é de todos." },
    "PUT",
  );
  requests = [];
  await page.reload();
  await sample("home");
  await page.getByRole("button", { name: "Compartilhe sua gameplay…" }).click();
  await page
    .getByLabel("O que você anda jogando?")
    .fill("O melhor da partida é ter uma história para compartilhar.");
  await page
    .getByLabel("Adicionar fotos", { exact: true })
    .setInputFiles(["tests/fixtures/gameplay.png", "tests/fixtures/photo.jpg"]);
  await page
    .getByRole("button", { name: "Publicar", exact: true })
    .last()
    .click();
  await expect(
    page.getByText(
      "O melhor da partida é ter uma história para compartilhar.",
      { exact: true },
    ),
  ).toBeVisible();
  await sample("publicar");
  await page
    .locator("article.post")
    .first()
    .getByRole("button", { name: /Curtidas/ })
    .click();
  await expect(
    page
      .locator("article.post")
      .first()
      .getByRole("button", { name: /Curtidas/ }),
  ).toContainText("1");
  await sample("curtir");
  await page.reload();
  await expect(page.locator("article.post").first().getByRole("button", {name: /Curtidas/})).toHaveAttribute("aria-pressed", "true");
  await sample("reabrir home");
  await expect(page.locator("article.post").first().locator("img[src^='/api/images/']")).toHaveCount(2);
  await page
    .locator("article.post")
    .first()
    .getByRole("button", { name: /Comentários/ })
    .click();
  await sample("abrir comentários");
  await page.getByLabel("Seu comentário").fill("Bora jogar juntos!");
  await page.getByRole("button", { name: "Comentar", exact: true }).click();
  await expect(
    page.getByText("Bora jogar juntos!", { exact: true }),
  ).toBeVisible();
  await sample("comentar");
  await page.getByRole("button", { name: "Ampliar foto 1" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.goto("/#/ciclo/1");
  await page.getByLabel("Como está sua jornada?").selectOption("tried");
  await page.getByRole("button", { name: "Atualizar participação" }).click();
  await expect(
    page.getByText("Experimentei", { exact: true }).last(),
  ).toBeVisible();
  await sample("atualizar participação");
  await page.goto("/#/jogos/votacoes");
  await sample("navegar para votação");
  await page.getByRole("button", { name: "Votar neste jogo" }).click();
  await expect(
    page.getByRole("button", { name: "Voto enviado" }),
  ).toBeVisible();
  await sample("votar");
  await page.reload();
  await expect(page.getByRole("button", { name: "Voto enviado" })).toBeVisible();
  await page.goto("/#/encontro/" + meeting.id);
  await page.getByRole("button", { name: "Vou", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Vou", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Sua contribuição").fill("Suco e controles");
  await page.getByRole("button", { name: "Vou levar", exact: true }).click();
  await expect(
    page.getByText("Suco e controles", { exact: true }),
  ).toBeVisible();
  const me = await page.evaluate(
    async () => await (await fetch("/api/me")).json(),
  );
  await page.goto("/#/perfil/" + me.id);
  await expect(page.getByRole("heading", { name: "Alex do Clube" })).toBeVisible();
  const saveApp = page.getByRole("button", { name: "Salvar app", exact: true });
  if (testInfo.project.name === "mobile-webkit") {
    await saveApp.click();
    const instructions = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Salvar app" }) });
    await expect(instructions.getByText("Adicionar à Tela de Início")).toBeVisible();
    await instructions.getByRole("button", { name: "Fechar", exact: true }).click();
  } else {
    await expect(saveApp).toHaveCount(0);
  }
  await page
    .getByRole("button", { name: "Editar perfil", exact: true })
    .click();
  await page.getByLabel("Nickname", { exact: true }).fill("alex-retro");
  await page
    .getByLabel("Biografia", { exact: true })
    .fill("Jogando desde os 16 bits.");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(
    page.getByText("Jogando desde os 16 bits.", { exact: true }),
  ).toBeVisible();
  await page.goto("/#/admin");
  await page.getByLabel("E-mail do convidado").fill("amigo@example.test");
  await page
    .getByRole("button", { name: "Criar convite", exact: true })
    .click();
  await expect(page.getByText("Convite para amigo@example.test")).toBeVisible();
  await page.goto("/");
  mkdirSync(screenshots, { recursive: true });
  for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width >= 768 ? 1000 : 844 });
    await page.evaluate(() => document.fonts.ready);
    await expect(
      page.getByRole("button", { name: "Compartilhe sua gameplay…" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await expect(
      page.getByText(
        "O melhor da partida é ter uma história para compartilhar.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(page.locator(".skeleton")).toHaveCount(0);
    await page.screenshot({
      path: screenshots + "/home-" + width + ".png",
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/encontro/" + meeting.id);
  await expect(
    page.getByRole("heading", { name: "Uma noite de jogos", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: screenshots + "/encontro-390.png",
    fullPage: true,
  });
  await page.goto("/#/configuracoes");
  await page
    .getByRole("button", { name: "Encerrar sessão neste dispositivo" })
    .click();
  await expect(
    page.getByRole("button", { name: "Entrar no clube", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("E-mail", { exact: true })
    .fill("frontend@example.test");
  await page
    .getByLabel("Senha", { exact: true })
    .fill("senha-local-e2e-123456!");
  await page
    .getByRole("button", { name: "Entrar no clube", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Compartilhe sua gameplay…" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  await page.goto("/#/configuracoes");
  await page
    .getByRole("button", { name: "Encerrar sessão neste dispositivo" })
    .click();
  await page.screenshot({
    path: screenshots + "/login-390.png",
    fullPage: true,
  });
  // O worker fica registrado durante o teste. A resposta offline deve ser pública e sem dados do feed.
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBeTruthy();
  expect(
    await page.evaluate(async () => !!(await caches.match("/offline"))),
  ).toBeTruthy();
  await context.setOffline(true);
  await page.goto("/").catch(() => {});
  await expect(page.getByText("A gente se encontra já.")).toBeVisible();
  await context.setOffline(false);
});
