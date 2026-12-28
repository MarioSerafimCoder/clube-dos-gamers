import { expect, test, type Page } from "@playwright/test";

test.use({ serviceWorkers: "block" });
const person = { id: "test-ux", name: "Lia", nickname: null, profile: "{}", avatar: null, cover: null };
const member = { ...person, role: "member", status: "active" };
const post = (id: number) => ({ id, author: member.id, authorName: member.name, body: "Conversa " + id,
  images: [], mentions: [], likes: 0, comments: 0, created: 1700000000 + id });

// Event and touch-list properties work on desktop as well as touch-enabled engines.
async function touch(page: Page, type: string, x: number, y: number, fingers = 1) {
  await page.locator("main:visible").evaluate((main, args) => {
    const event = new Event(args.type, { bubbles: true, cancelable: true });
    Object.assign(event, { touches: Array(args.fingers).fill({ clientX: args.x, clientY: args.y }),
      changedTouches: [{ clientX: args.x, clientY: args.y }] });
    main.dispatchEvent(event);
  }, { type, x, y, fingers });
}

test("gesto no Início compartilha a sincronização, preserva a lista e permite recuperação", async ({ page }) => {
  let reads = 0, fail = false, newest = false;
  let release: (() => void) | undefined;
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/me") return route.fulfill({ json: member });
    if (path === "/api/posts") return route.fulfill({ json: { items: [post(1)], revision: 1, next: null } });
    if (path === "/api/posts/updates") {
      reads++;
      if (reads === 1) await new Promise<void>(resolve => { release = resolve; });
      return route.fulfill({ status: fail ? 503 : 200, json: fail ? {} :
        { revision: newest ? 3 : 2, posts: [post(newest ? 4 : 3)], deleted: [], reset: false } });
    }
    return route.fulfill({ json: null });
  });
  await page.goto("/");
  const button = page.getByRole("button", { name: "Atualizar feed" });
  await expect(button).toBeAttached();
  await expect(page.locator(".feed-refresh svg")).toHaveCount(0);
  await expect.poll(() => page.locator(".feed-refresh").evaluate(el => el.clientHeight)).toBe(0);
  for (const [x, y, finish, fingers] of [[0, 30, "touchend", 1], [95, 80, "touchend", 1],
    [0, 90, "touchcancel", 1], [0, 90, "touchend", 2]] as const) {
    await touch(page, "touchstart", 0, 0);
    await touch(page, "touchmove", x, y, fingers);
    await touch(page, finish, x, y, 0);
  }
  await page.evaluate(() => { document.body.style.minHeight = "220vh"; window.scrollTo({ top: 200, behavior: "instant" }); });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(200);
  await touch(page, "touchstart", 0, 0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await touch(page, "touchmove", 0, 90);
  await touch(page, "touchend", 0, 90, 0);
  expect(reads).toBe(0);
  await touch(page, "touchstart", 0, 0);
  await touch(page, "touchmove", 0, 90);
  await expect(page.locator(".pull-indicator")).toHaveCSS("opacity", "1");
  await expect(page.locator(".feed-refresh [role='status']")).toHaveCount(0);
  await touch(page, "touchend", 0, 90, 0);
  await expect.poll(() => reads).toBe(1);
  await touch(page, "touchstart", 0, 0);
  await touch(page, "touchmove", 0, 90);
  await touch(page, "touchend", 0, 90, 0);
  await expect(button).toBeDisabled();
  await expect(page.locator(".feed-refresh")).toHaveText("Atualizar feed");
  expect(reads).toBe(1);
  release!();
  await expect(page.locator("article.post").first()).toContainText("Conversa 3");
  await expect(page.locator(".feed-refresh")).toHaveText("Atualizar feed");
  await expect(page.locator(".pull-indicator")).toHaveAttribute("data-state", "complete");
  fail = true;
  await button.focus();
  await button.press("Enter");
  await expect.poll(() => reads).toBe(2);
  await expect(button).toBeEnabled();
  await expect(page.locator(".feed-refresh")).toHaveText("Atualizar feed");
  await expect(page.locator(".pull-indicator")).toHaveAttribute("data-state", "failed");
  await expect(page.getByText("Conversa 1")).toBeVisible();
  fail = false; newest = true;
  await button.press("Enter");
  await expect(page.locator("article.post").first()).toContainText("Conversa 4");
  await expect(page.locator("article.post")).toHaveCount(3);
});

test("Memórias abre direto e reutiliza o diretório ao filtrar e ampliar", async ({ page }) => {
  const paths: string[] = [];
  let empty = false;
  await page.route("**/api/**", async route => {
    const url = new URL(route.request().url()), path = url.pathname;
    paths.push(path);
    if (path === "/api/me") return route.fulfill({ json: member });
    if (path === "/api/members") return route.fulfill({ json: [person, { ...person, id: "rui", name: "Rui" }] });
    if (path === "/api/memories/options") return route.fulfill({ json: { albums: [], meetings: [], games: [] } });
    if (path === "/api/memories") return route.fulfill({ json: { next: null, items: empty || url.searchParams.has("period") ? [] :
      [{ id: 1, post: 9, caption: "Foto do encontro", created: 1700000000, participants: '["rui"]', author: person.id }] } });
    return route.fulfill({ json: null });
  });
  await page.goto("/#/memorias");
  await expect(page.getByRole("button", { name: /Foto do encontro/ })).toBeVisible();
  expect(paths).not.toContain("/api/members");
  const filter = page.getByRole("button", { name: /Filtrar fotos/ });
  await filter.click();
  await page.getByRole("combobox", { name: /^Integrante/ }).selectOption(person.id);
  expect(paths.filter(path => path === "/api/members")).toHaveLength(1);
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(filter).toContainText("filtros ativos");
  await page.getByRole("button", { name: /Foto do encontro/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Lia", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Participantes: Rui", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Fechar" }).click();
  await filter.click();
  await page.getByLabel(/Ano ou mês/).fill("1999");
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page.getByText("Nenhuma foto corresponde aos filtros.")).toBeVisible();
  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(page.getByRole("button", { name: /Foto do encontro/ })).toBeVisible();
  expect(paths.filter(path => path === "/api/members")).toHaveLength(1);
  empty = true;
  await page.reload();
  await expect(page.getByText("As fotos publicadas no feed ou em encontros aparecem aqui.")).toBeVisible();
});

for (const enabled of [false, true]) test("IGDB encaminha ao acervo · " + (enabled ? "falha temporária" : "desligada"), async ({ page }) => {
  let fail = true;
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/me") return route.fulfill({ json: member });
    if (path === "/api/catalog") return route.fulfill({ json: { enabled, maxYear: 2006 } });
    if (path === "/api/catalog/explore") return route.fulfill({status: fail ? 503 : 200, json: { items: [], next: null }});
    if (path === "/api/catalog/filters") return route.fulfill({json: {platforms: [], genres: [], themes: []}});
    if (path === "/api/archive") return route.fulfill({json: []});
    return route.fulfill({ json: null });
  });
  await page.goto("/#/jogos/explorar");
  const fallback = page.getByRole("link", { name: "Ver acervo do clube" });
  await expect(fallback).toHaveAttribute("href", "#/jogos/acervo");
  if (!enabled) {
    await expect(page.getByRole("heading", { name: "Catálogo temporariamente indisponível" })).toBeVisible();
    await fallback.click();
    await expect(page.getByRole("heading", {name: "Estante do clube"})).toBeVisible();
    await page.goBack();
    await expect(fallback).toBeVisible();
    return;
  }
  await expect(page.getByText("Catálogo temporariamente indisponível")).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByText("Não encontramos jogos para estes filtros.")).toBeVisible();
});

test("Compartilhar foto preserva o rascunho no cancelamento e no erro de envio", async ({ page }) => {
  let fail = true;
  await page.addInitScript(() => localStorage.setItem("club-feed-draft:test-ux", "Legenda anterior"));
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/me") return route.fulfill({json: member});
    if (path === "/api/images") return route.fulfill({status: 201, json: {id: 7}});
    if (path === "/api/posts" && route.request().method() === "POST") {
      expect(route.request().postDataJSON().body).toBe("Legenda anterior");
      return route.fulfill({status: fail ? 503 : 200, json: fail ? {error: "Envio indisponível"} : {id: 2}});
    }
    if (path === "/api/posts") return route.fulfill({json: {items: [], next: null, revision: 1}});
    if (path === "/api/posts/2") return route.fulfill({json: post(2)});
    return route.fulfill({json: path === "/api/cycles/current" ? null : []});
  });
  await page.goto("/");
  const create = page.getByRole("button", {name: "Criar", exact: true});
  await create.click();
  const action = page.getByRole("button", {name: /Compartilhar foto/});
  const select = async () => {
    const chooser = page.waitForEvent("filechooser");
    await action.click();
    return await chooser;
  };
  const cancelled = await select();
  await cancelled.element().dispatchEvent("cancel");
  await expect(action).toBeVisible();
  await (await select()).setFiles(["tests/fixtures/gameplay.png", "tests/fixtures/photo.jpg"]);
  await page.getByRole("button", {name: "Editar foto 2"}).click();
  await page.getByRole("button", {name: "Remover foto 2"}).click();
  await expect(page.getByRole("button", {name: "Editar foto 2"})).toHaveCount(0);
  await page.getByRole("button", {name: "Avançar"}).click();
  await expect(page.getByLabel("O que você anda jogando?")).toHaveValue("Legenda anterior");
  const publish = page.getByRole("button", {name: "Publicar", exact:true}).last();
  await publish.click();
  await expect(page.getByText("Envio indisponível")).toBeVisible();
  await expect(page.getByAltText("Prévia da publicação")).toBeVisible();
  fail = false;
  await publish.click();
  await expect(page.getByRole("dialog", {name: "Nova publicação"})).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("club-feed-draft:test-ux"))).toBeNull();
});

test("Configurações preserva escolha ao falhar e confirma movimento reduzido", async ({ page }) => {
  let fail = true;
  let appearance = {theme: "retro", consoleTheme: "gameboy", mode: "light", reducedMotion: false, sound: false, volume: 30, haptic: false};
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/me") return route.fulfill({json: {...member, appearance, disabled: ["social", "webPush"]}});
    if (path === "/api/appearance") {
      if (fail) return route.fulfill({status: 503, json: {error: "Falha ao salvar aparência"}});
      appearance = route.request().postDataJSON();
      return route.fulfill({json: appearance});
    }
    return route.fulfill({json: null});
  });
  await page.goto("/#/configuracoes");
  await page.getByText("Acessibilidade", {exact: true}).click();
  const motion = page.getByLabel("Reduzir movimento");
  await motion.check();
  const save = page.getByRole("button", {name: "Salvar aparência"});
  await save.click();
  await expect(page.getByText("Falha ao salvar aparência")).toBeVisible();
  await expect(motion).toBeChecked();
  fail = false;
  await save.click();
  await expect(page.getByText("Aparência salva")).toBeVisible();
  await page.reload();
  await page.getByText("Acessibilidade", {exact: true}).click();
  await expect(motion).toBeChecked();
});

test("Clube prioriza decisões abertas e mantém respostas acessíveis", async ({ page }) => {
  const now = Math.floor(Date.now() / 1000);
  const poll = {id: 2, title: "Escolha mensal", closes: now + 7200, myNominations: 0, nominations: 1, nominatingMembers: 1};
  const meeting = {id: 5, title: "Encontro local", starts: now + 3600, phase: "scheduled", planning: 0, myAttendance: null as string | null, intentions: 1, checkedIn: 0};
  let finished = false;
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/me") return route.fulfill({json: member});
    if (path === "/api/cycles/current") return route.fulfill({json: {id: 11, title: "Jogo atual", platform: "Super Nintendo", year: 1995, month: "2026-12", details: "{}", participation: "{}"}});
    if (path === "/api/posts") return route.fulfill({json: {items: [], next: null, revision: 1}});
    if (path === "/api/club/month") return route.fulfill({json: finished ? {poll: null, meeting: null, draw: {winnerTitle: "Jogo A"}} : {poll, meeting}});
    return route.fulfill({json: []});
  });
  await page.goto("/#/clube");
  const first = page.locator(".club-activity").first();
  await expect(first.getByRole("link", {name: "Confirmar presença"})).toHaveClass(/primary/);
  const voting = page.locator(".club-activity").filter({ has: page.getByRole("heading", { name: "Escolha do mês" }) });
  await expect(first.getByText("1 intenção de comparecer")).toBeVisible();
  await expect(voting.getByText(/1 jogo indicado · 1 integrante/)).toBeVisible();
  meeting.myAttendance = "yes";
  await page.reload();
  await expect(voting.getByRole("button", {name: "Indicar um jogo"})).toHaveClass(/primary/);
  await expect(page.getByRole("link", {name: "Ver minha resposta"})).toHaveClass(/secondary/);
  await page.goto("/#/");
  await expect(page.getByRole("link", {name: /Ver detalhes/})).toBeVisible();
  await expect(page.getByText("Indique o próximo jogo", {exact: true})).toHaveCount(0);
  await expect(page.locator(".home-pending")).toHaveCount(0);
  await page.goto("/#/clube");
  poll.myNominations = 3;
  await page.reload();
  await expect(voting.getByRole("link", {name: "Ver indicações e resultados"})).toBeVisible();
  await expect(voting.getByRole("link", {name: "Votar", exact: true})).toHaveCount(0);
  await expect(voting.getByRole("button", {name: "Gerenciar minhas 3 indicações"})).toHaveClass(/secondary/);
  finished = true;
  await page.reload();
  await expect(voting.getByText("Jogo A", {exact: true})).toBeVisible();
  await expect(page.getByRole("button", {name: "Indicar um jogo"})).toHaveCount(0);
  await expect(page.getByRole("button", {name: "Propor datas"})).toHaveCount(0);
});
