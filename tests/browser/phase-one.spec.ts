import { expect, test, type Page } from "@playwright/test";
import { fixture } from "../fixtures/navigation";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, hasTouch: true });

const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Navegação principal móvel" })
  .getByRole("link", { name, exact: true });

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!);
  expect(["localhost", "127.0.0.1", "[::1]"]).toContain(origin.hostname);
  await page.route("**/*", route => new URL(route.request().url()).origin === origin.origin
    ? route.continue() : route.abort());
  await fixture(page);
});

async function openHome(page: Page, hash = "#/") {
  await page.goto("/" + hash);
  await expect(page.locator("html")).toHaveAttribute("data-console-theme", "modern");
  await expect(tab(page, "Início")).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#post-10")).toContainText("Navigation publication 10");
}

for (const entry of ["link direto", "sino com o feed montado"]) {
  test(`Arcade Moderno · ${entry} abre a conversa e revela o comentário solicitado`, async ({ page }) => {
    const destination = "#/?post=10&comment=7";
    const comments = Array.from({ length: 42 }, (_, i) => ({
      id: 42 - i, author: "other-a", authorName: "Outra pessoa", body: "Comentário " + (42 - i),
      created: 1700000100 - i, parent: 42 - i === 7 ? 3 : null, myReaction: null, reactionCounts: {}, reactionMembers: [],
    }));
    await page.route("**/api/notifications", route => route.fulfill({ json: [
      { id: 1, kind: "comment", ref: "10:7", message: "Conversa de teste", created: 1700000200, seen: 1 },
    ] }));
    await page.route("**/api/posts/10/comments*", route => {
      const params = new URL(route.request().url()).searchParams;
      if (params.has("before")) {
        expect(params.get("before")).toBe("13");
        expect(params.has("focus")).toBe(false);
        return route.fulfill({ json: comments.slice(30) });
      }
      const extras = params.get("focus") === "7" ? comments.filter(c => c.id === 7 || c.id === 3) : [];
      return route.fulfill({ json: [...comments.slice(0, 30), ...extras] });
    });
    if (entry === "link direto") await openHome(page, destination);
    else {
      await openHome(page);
      await expect(page.getByRole("region", { name: "Comentários" })).toHaveCount(0);
      await page.getByRole("link", { name: "Notificações", exact: true }).tap();
      await page.getByRole("link", { name: /^Conversa de teste/ }).tap();
    }
    await expect(page).toHaveURL(url => url.hash === destination);
    const conversation = page.getByRole("region", { name: "Comentários" });
    await expect(conversation).toBeVisible();
    await expect(page.locator("#post-10 button[aria-expanded=true][aria-label$='Comentários']")).toHaveCount(1);
    const target = conversation.locator("#comment-7");
    await expect(target).toHaveAttribute("aria-current", "true");
    await expect(target.getByText("Comentário 7", { exact: true })).toBeInViewport({ ratio: 1 });
    const thread = conversation.locator(".comment-thread").filter({ has: page.locator("#comment-3") });
    await expect(thread.locator("#comment-7")).toHaveCount(1);
    await expect(conversation.locator(".comment")).toHaveCount(32);
    const previous = conversation.getByRole("button", { name: "Comentários anteriores" });
    await previous.tap();
    await expect(conversation.locator(".comment")).toHaveCount(42);
    await expect(conversation.locator("#comment-3")).toHaveCount(1);
    await expect(target).toHaveCount(1);
    await expect(previous).toHaveCount(0);
  });
}

for (const [name, section, root, initial, path] of [
  ["Perfil", "Acervo", "Publicações", "Seções do perfil", "#/perfil/navigation-a"],
  ["Perfil", "Histórico", "Publicações", "Seções do perfil", "#/perfil/navigation-a"],
  ["Jogos", "Acervo do clube", "Explorar", "Seções de jogos", "#/jogos"],
]) {
  test(`Arcade Moderno · ${name} retoma ${section} e outro toque volta a ${root}`, async ({ page }) => {
    await openHome(page);
    const sections = page.getByRole("navigation", { name: initial });
    const selected = sections.getByRole("link", { name: section, exact: true });
    const first = sections.getByRole("link", { name: root, exact: true });
    await tab(page, name).tap();
    await expect(first).toHaveAttribute("aria-current", "page");
    await selected.tap();
    await expect(selected).toHaveAttribute("aria-current", "page");
    const last = page.url();
    await tab(page, "Início").tap();
    await expect(tab(page, "Início")).toHaveAttribute("aria-current", "page");
    await expect(sections).toBeHidden();
    await tab(page, name).tap();
    await expect(page).toHaveURL(last);
    await expect(selected).toHaveAttribute("aria-current", "page");
    await tab(page, name).tap();
    await expect(page).toHaveURL(url => url.hash === path);
    await expect(first).toHaveAttribute("aria-current", "page");
  });
}

test("Arcade Moderno · tocar novamente em Início sobe ao topo do feed", async ({ page }) => {
  await openHome(page);
  await page.locator("#post-10").scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  await tab(page, "Início").tap();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(tab(page, "Início")).toHaveAttribute("aria-current", "page");
});
