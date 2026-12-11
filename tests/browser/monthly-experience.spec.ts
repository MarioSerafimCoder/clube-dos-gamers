import { test, expect, type APIRequestContext } from "@playwright/test";

const origin = `http://127.0.0.1:${process.env.CLUB_TEST_PORT ?? "8788"}`;
const password = "senha-local-e2e-123456!";

async function call(
  context: APIRequestContext,
  path: string,
  method = "GET",
  data?: unknown,
  status?: number,
) {
  const response = await context.fetch("/api" + path, { method, data, headers: { Origin: origin } });
  if (status) expect(response.status()).toBe(status);
  else expect(response.ok(), `${method} ${path}`).toBeTruthy();
  return response.json();
}

test("central mensal mantém indicações, disponibilidade e administração em seus fluxos", async ({ page, browser }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await call(page.request, "/register", "POST", {
    email: "monthly@example.test", name: "Admin Mensal", password,
  });
  const memberContext = await browser.newContext({ baseURL: origin, viewport: { width: 320, height: 844 } });
  try {
    await call(memberContext.request, "/register", "POST", { email: "member-monthly@example.test", name: "Integrante Mensal", password });
    const member = await call(memberContext.request, "/me");
    await call(memberContext.request, "/polls/monthly", "GET", undefined, 200);

    const games: { id: number; title: string }[] = [];
    for (const title of ["Aventura mensal A", "Aventura mensal B", "Aventura mensal C", "Aventura mensal D", "Aventura mensal E"]) {
      const game = await call(page.request, "/games", "POST", {
        title, platform: "Super Nintendo", genre: "RPG", year: 1995,
        details: { developer: "Clube", synopsis: title, legal: "", trivia: "" },
      });
      games.push({ id: game.id, title });
    }
    const poll = await call(page.request, "/polls/monthly");
    await call(memberContext.request, `/polls/${poll.id}/nominations`, "POST", { game: games[0].id });
    const requests: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() === "GET" && path.startsWith("/api/polls")) requests.push(path);
    });
    await page.goto("/#/jogo/" + games[0].id);
    await expect(page.getByText("Este jogo já foi indicado por outro membro e está participando do próximo sorteio.")).toBeVisible();
    expect(requests).toEqual(["/api/polls/monthly"]);
    await expect(page.getByText("0/3 indicações utilizadas")).toBeVisible();
    await page.goto("/#/clube");
    const next = page.getByRole("region", { name: "Próximo jogo" });
    await expect(next.getByText(/0\/3 indicações utilizadas/)).toBeVisible();
    await next.getByRole("button", { name: "Indicar um jogo" }).click();
    const nomination = page.getByRole("dialog", { name: "Indicar um jogo" });
    await nomination.getByLabel("Jogo do catálogo").selectOption(String(games[1].id));
    await nomination.getByRole("button", { name: "Indicar para o próximo mês" }).click();
    await expect(nomination).toHaveCount(0);
    await expect(next.getByText(/1\/3 indicações utilizadas/)).toBeVisible();
    for (const game of games.slice(2, 4)) {
      await call(page.request, `/polls/${poll.id}/nominations`, "POST", { game: game.id });
    }
    await page.reload();
    await next.getByRole("button", { name: "Gerenciar minhas 3 indicações" }).click();
    const manage = page.getByRole("dialog", {name: "Gerenciar minhas 3 indicações"});
    for (const game of games.slice(1, 4)) await expect(manage.getByRole("listitem").filter({hasText: game.title})).toBeVisible();
    await manage.getByLabel("Jogo do catálogo").selectOption(String(games[4].id));
    await manage.getByRole("button", {name: "Substituir uma indicação"}).click();
    await expect(page.getByRole("dialog", {name: "Substituir indicação"}).getByRole("button", {name: games[3].title})).toBeVisible();
    await page.goto("/#/jogo/" + games[4].id);
    await page.reload();
    await expect(page.getByText("3/3 indicações utilizadas")).toBeVisible();
    await page.getByRole("button", { name: "Substituir uma indicação" }).click();
    const replacement = page.getByRole("dialog", { name: "Substituir indicação" });
    await replacement.getByRole("button", { name: games[3].title }).click();
    await expect(page.getByRole("button", { name: "Remover minha indicação" })).toBeVisible();
    await expect(page.getByText("3/3 indicações utilizadas")).toBeVisible();
    await page.getByRole("button", { name: "Remover minha indicação" }).click();
    await expect(page.getByText("2/3 indicações utilizadas")).toBeVisible();

    await page.goto("/#/encontros");
    await page.getByRole("button", { name: "Propor datas" }).click();
    const planner = page.getByRole("dialog", { name: "Propor datas" });
    const local = new Date(Date.now() + 3600_000).toISOString().slice(0, 16);
    const month = local.slice(0, 7);
    await planner.getByLabel("Mês planejado").fill(month);
    await planner.getByRole("button", { name: "Adicionar opção" }).click();
    await planner.getByRole("button", { name: "Remover opção 2" }).click();
    await planner.getByLabel("Opção 1").fill(local);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    expect(await planner.evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth)).toBeTruthy();
    await planner.getByRole("button", { name: "Abrir enquete de disponibilidade" }).click();
    await expect(page).toHaveURL(/#\/encontro\/\d+/);

    const meetingURL = page.url();
    const memberPage = await memberContext.newPage();
    await memberPage.goto(meetingURL);
    await expect(memberPage.getByRole("heading", { name: "Encontro do clube" })).toBeVisible();
    await expect(memberPage.getByRole("button", { name: "Confirmar encontro" })).toHaveCount(0);
    await memberPage.getByRole("button", { name: "Registrar disponibilidade" }).click();
    const available = memberPage.getByRole("dialog", { name: "Sua disponibilidade" }).locator(".availability");
    await available.click();
    await expect(available).toHaveAttribute("aria-pressed", "true");
    await expect(available).toContainText("1 disponíveis");

    const summary = await call(memberContext.request, "/club/month");
    // An already confirmed future meeting takes priority over this planning poll.
    if (meetingURL.endsWith("/" + summary.meeting?.id)) {
      expect(summary.meeting.myAvailability).toBe(1);
      await memberPage.goto("/#/clube");
      await memberPage.getByRole("link", {name: "Ver minha resposta"}).click();
      await expect(memberPage.getByRole("dialog", {name: "Sua disponibilidade"})).toBeVisible();
    }
    await page.reload();
    await page.getByRole("button", { name: "Confirmar encontro" }).click();
    const confirm = page.getByRole("dialog", { name: "Confirmar encontro" });
    await expect(confirm.getByRole("option").last()).toContainText("1 disponíveis");
    await confirm.getByLabel("Data e horário").selectOption({ index: 1 });
    await confirm.getByLabel("Local", { exact: true }).fill("Sede dos testes");
    await confirm.getByLabel("Endereço").fill("Rua de teste");
    await confirm.getByRole("button", { name: "Confirmar encontro", exact: true }).click();
    await expect(page.getByText("Sede dos testes", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Vou", exact: true })).toBeVisible();

    const upcoming = await call(page.request, "/meetings", "POST", {
      title: "Presença e ausências", starts: Math.floor(Date.now() / 1000),
      location: "Sede", address: "Rua de teste", description: "",
    });
    await page.goto("/#/encontro/" + upcoming.id);
    await page.getByRole("button", { name: "Iniciar encontro" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Motivo").fill("Encontro iniciado");
    await dialog.getByRole("button", { name: "Confirmar", exact: true }).click();
    await page.getByLabel("Integrante presente").selectOption(member.id);
    await page.getByRole("button", { name: "Validar presença" }).click();
    await expect(page.getByText("Presença validada · Ouvinte")).toBeVisible();
    await page.getByRole("button", { name: "Encerrar encontro" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Motivo").fill("Encontro encerrado");
    await dialog.getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Presenças e ausências" })).toBeVisible();
    await expect(page.getByText(/Presença validada · 0 ausências acumuladas/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();

    await memberPage.goto("/#/encontro/" + upcoming.id);
    await expect(memberPage.getByRole("heading", { name: "Presença e ausências" })).toBeVisible();
    await expect(memberPage.getByRole("heading", { name: "Presenças e ausências" })).toHaveCount(0);

    const pending = await browser.newPage({ baseURL: origin, viewport: { width: 320, height: 844 } });
    try {
      const registration = await call(pending.request, "/register", "POST", {
        email: "convidado-v4@example.invalid", name: "Convidado V4", password,
      });
      await pending.goto("/#/clube");
      await expect(pending.getByRole("heading", { name: "Solicitação enviada" })).toBeVisible();
      await expect(pending.getByRole("button", { name: "Sair", exact: true })).toBeVisible();
      expect(await pending.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      await call(page.request, "/admin/members/" + registration.user.id, "PUT", { status: "active" });
      await pending.getByRole("button", { name: "Verificar acesso" }).click();
      await expect(pending.getByRole("heading", { name: "Solicitação enviada" })).toHaveCount(0);
    } finally {
      await pending.close();
    }
  } finally {
    await memberContext.close();
  }
});
