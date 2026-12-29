import { expect, test, type Page } from "@playwright/test";
import { fixture } from "../fixtures/navigation";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, hasTouch: true });

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!);
  expect(["localhost", "127.0.0.1", "[::1]"]).toContain(origin.hostname);
  await page.route("**/*", route => new URL(route.request().url()).origin === origin.origin
    ? route.continue() : route.abort());
  await fixture(page);
});

async function openMobile(page: Page, hash: string) {
  await page.goto("/" + hash);
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "modern");
}

test("Arcade Moderno · recuperar Todos sem repetir a consulta de Favoritos", async ({ page }) => {
  const reads: string[] = [];
  let recoverAll = false;
  const item = { id: 100, provider: "club", cycle: null, title: "Favorito sintético", cover: null,
    status: null, wishlist: 0, favorite: 1, rating: null, review: null };
  await page.route(/\/api\/collection(?:\?.*)?$/, route => {
    const { searchParams } = new URL(route.request().url());
    const filter = searchParams.get("filter")!;
    reads.push(filter);
    if (filter === "all" && !recoverAll) return route.fulfill({ status: 503, json: { error: "Falha sintética em Todos" } });
    return route.fulfill({ json: { items: filter === "want" ? [] : [item], next: null,
      ...(filter === "all" ? { counts: { all: 1, favorite: 1, want: 0 } } : {}) } });
  });
  await openMobile(page, "#/perfil/navigation-a/acervo");
  const failure = page.getByRole("alert").filter({ hasText: "Falha sintética em Todos" });
  await expect(failure).toBeVisible();
  await expect(page.getByText("Seus jogos aparecerão aqui.")).toHaveCount(0);
  const wanted = page.getByRole("button", { name: /^Quero jogar/ });
  await wanted.tap();
  await expect(page.getByText("Nenhum jogo neste filtro.")).toBeVisible();
  const favorites = page.getByRole("button", { name: /^Favoritos/ });
  await favorites.tap();
  const card = page.locator(".collection-game");
  await expect(card).toContainText("Favorito sintético");
  await expect(failure).toBeVisible();
  const before = [...reads];
  recoverAll = true;
  await failure.getByRole("button", { name: "Tentar novamente" }).tap();
  await expect(failure).toHaveCount(0);
  await expect(favorites).toHaveText("Favoritos 1");
  await expect(favorites).toHaveAttribute("aria-pressed", "true");
  await expect(card).toContainText("Favorito sintético");
  expect(reads).toEqual([...before, "all"]);
});

const now = () => Math.floor(Date.now() / 1000);
const poll = (id: number, title: string, open: boolean, monthly = true) => ({
  id, title, month: monthly ? "2026-12" : null, opens: now() - 60, closes: now() + (open ? 3600 : -10), winner: null,
  options: [], status: open ? "open" : "closed", totalVotes: 0, myVote: null, tied: false,
});
const game = (id: number, title: string) => ({ id, title, platform: "SNES", genre: "RPG", year: 1995, details: "{}" });

test("Arcade Moderno · recuperar o estado das indicações e depois a página de jogos que falhou", async ({ page }) => {
  const active = poll(91, "Rodada sintética", true);
  const monthlyReads: string[] = [];
  const gameReads: string[] = [];
  let recoverMonthly = false, recoverPage = false;
  await page.route("**/api/club/month", route => route.fulfill({ json: { cycle: null, meeting: null, poll: active, draw: null } }));
  await page.route("**/api/polls/monthly", route => {
    monthlyReads.push(route.request().method());
    return recoverMonthly ? route.fulfill({ json: active }) : route.fulfill({ status: 503, json: { error: "Falha sintética das indicações" } });
  });
  await page.route(/\/api\/game-options(?:\?.*)?$/, route => {
    const cursor = new URL(route.request().url()).searchParams.get("before") ?? "first";
    gameReads.push(cursor);
    if (cursor === "first") return route.fulfill({ json: { items: [game(100, "Jogo A"), game(90, "Jogo B")], next: 90 } });
    expect(cursor).toBe("90");
    return recoverPage
      ? route.fulfill({ json: { items: [game(80, "Jogo C")], next: null } })
      : route.fulfill({ status: 503, json: { error: "Falha sintética na segunda página" } });
  });
  await openMobile(page, "#/clube");
  await page.getByRole("button", { name: "Indicar um jogo", exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: "Indicar um jogo" });
  const monthlyFailure = dialog.getByRole("alert").filter({ hasText: "Falha sintética das indicações" });
  await expect(monthlyFailure).toBeVisible();
  await expect(dialog.getByText("As indicações estão encerradas.")).toHaveCount(0);
  await expect(dialog.getByLabel("Jogo do catálogo")).toHaveCount(0);
  expect(gameReads).toEqual([]);
  recoverMonthly = true;
  const priorMonthly = [...monthlyReads];
  await monthlyFailure.getByRole("button", { name: "Tentar novamente" }).tap();
  const select = dialog.getByLabel("Jogo do catálogo");
  await expect(select.locator("option")).toHaveText(["Escolher um jogo", "Jogo A", "Jogo B"]);
  await select.selectOption("90");
  await expect(dialog.getByRole("button", { name: "Indicar para o próximo mês" })).toBeVisible();
  expect(monthlyReads).toEqual([...priorMonthly, "GET"]);
  const more = dialog.getByRole("button", { name: "Carregar mais jogos" });
  await more.tap();
  const pageFailure = dialog.getByRole("alert").filter({ hasText: "Falha sintética na segunda página" });
  await expect(pageFailure).toBeVisible();
  await expect(select).toHaveValue("90");
  await expect(select.locator("option")).toHaveText(["Escolher um jogo", "Jogo A", "Jogo B"]);
  expect(gameReads).toEqual(["first", "90"]);
  recoverPage = true;
  await pageFailure.getByRole("button", { name: "Tentar novamente" }).tap();
  await expect(select.locator("option")).toHaveText(["Escolher um jogo", "Jogo A", "Jogo B", "Jogo C"]);
  await expect(select).toHaveValue("90");
  await expect(pageFailure).toHaveCount(0);
  await expect(more).toHaveCount(0);
  expect(gameReads).toEqual(["first", "90", "90"]);
  expect(monthlyReads).toEqual([...priorMonthly, "GET"]);
});

test("Arcade Moderno · estante indisponível não exibe falso vazio e permite recuperação", async ({ page }) => {
  let recovered = false;
  const reads: string[] = [];
  await page.route(/\/api\/archive(?:\?.*)?$/, route => {
    reads.push(new URL(route.request().url()).search);
    return recovered ? route.fulfill({ json: [] }) : route.fulfill({ status: 503, json: { error: "Falha sintética na estante" } });
  });
  await openMobile(page, "#/jogos/acervo");
  const error = page.getByRole("alert").filter({ hasText: "Falha sintética na estante" });
  await expect(error).toBeVisible();
  const empty = page.getByText("Nenhum jogo neste filtro.", { exact: true });
  await expect(empty).toHaveCount(0);
  recovered = true;
  await error.getByRole("button", { name: "Tentar novamente" }).tap();
  await expect(empty).toBeVisible();
  await expect(error).toHaveCount(0);
  expect(reads).toEqual(["", ""]);
});

test("Arcade Moderno · votações abertas antes do histórico e erro de detalhes sem falsas indicações vazias", async ({ page }) => {
  const current = poll(100, "Indicações abertas sintéticas", true);
  const past = poll(103, "Sorteio anterior sintético", false);
  const openDecision = poll(101, "Decisão aberta sintética", true, false);
  const pastDecision = poll(102, "Decisão anterior sintética", false, false);
  let recovered = false;
  const detailReads: number[] = [];
  await page.route("**/api/polls", route => route.fulfill({ json: [past, pastDecision, openDecision, current] }));
  await page.route("**/api/polls/monthly", route => route.fulfill({ json: current }));
  await page.route(/\/api\/polls\/\d+$/, route => {
    const id = Number(new URL(route.request().url()).pathname.split("/").at(-1));
    detailReads.push(id);
    if (id === past.id && !recovered) return route.fulfill({ status: 503, json: { error: "Falha sintética nos resultados anteriores" } });
    return route.fulfill({ json: [current, past, openDecision, pastDecision].find(p => p.id === id) });
  });
  await openMobile(page, "#/jogos/votacoes");
  const cards = page.locator(".poll-card");
  await expect(cards.locator("h2")).toHaveText([current.title, openDecision.title, past.title, pastDecision.title]);
  const card = cards.filter({ has: page.getByRole("heading", { name: past.title }) });
  const error = card.getByRole("alert");
  await expect(error).toContainText("Falha sintética nos resultados anteriores");
  const empty = card.getByText("Ainda estamos esperando as primeiras indicações.");
  await expect(empty).toHaveCount(0);
  const before = detailReads.filter(id => id === past.id).length;
  recovered = true;
  await error.getByRole("button", { name: "Tentar novamente" }).tap();
  await expect(empty).toBeVisible();
  await expect(error).toHaveCount(0);
  expect(detailReads.filter(id => id === past.id)).toHaveLength(before + 1);
});
