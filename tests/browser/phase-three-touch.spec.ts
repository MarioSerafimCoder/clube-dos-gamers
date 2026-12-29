import { expect, test, type Locator, type Page } from "@playwright/test";
import { fixture } from "../fixtures/navigation";

test.use({ serviceWorkers: "block", hasTouch: true, isMobile: true, reducedMotion: "reduce" });

async function expectTouchTargets(group: Locator, targets: Locator[]) {
  await expect(group).toBeVisible();
  await group.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(document.getAnimations().filter(animation =>
      animation.effect?.getTiming().iterations !== Infinity).map(animation => animation.finished));
  });
  const bounds = await group.boundingBox();
  expect(bounds).not.toBeNull();
  const boxes: { x: number; y: number; width: number; height: number }[] = [];
  for (const target of targets) {
    await expect(target).toBeVisible();
    const box = await target.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x).toBeGreaterThanOrEqual(bounds!.x - 0.1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width + 0.1);
    for (const previous of boxes) {
      const overlapX = Math.min(box!.x + box!.width, previous.x + previous.width) - Math.max(box!.x, previous.x);
      const overlapY = Math.min(box!.y + box!.height, previous.y + previous.height) - Math.max(box!.y, previous.y);
      expect(overlapX <= 0 || overlapY <= 0).toBeTruthy();
    }
    boxes.push(box!);
  }
}

async function expectNoHorizontalOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
}

for (const width of [320, 360, 390]) {
  test(`Arcade Moderno · alvos e ações do feed e notificações em ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 760 });
    const origin = new URL(baseURL!);
    expect(["localhost", "127.0.0.1", "[::1]"]).toContain(origin.hostname);
    await page.route("**/*", route => new URL(route.request().url()).origin === origin.origin ? route.continue() : route.abort());
    const { state } = await fixture(page);
    state.comments = 2;
    let reaction: string | null = null;
    const comment = { id: 10, author: "other-a", authorName: "Outra pessoa", body: "Comentário sintético", created: 1700000001, parent: null };
    await page.route("**/api/posts/1/comments*", route => route.fulfill({ json: [
      { ...comment, myReaction: reaction, reactionCounts: reaction ? { [reaction]: 1 } : {}, reactionMembers: [] },
      { ...comment, id: 11, parent: 10, body: "Resposta sintética", myReaction: null, reactionCounts: {}, reactionMembers: [] },
    ] }));
    await page.route("**/api/comments/10/reaction", route => {
      expect(route.request().method()).toBe("PUT");
      reaction = route.request().postDataJSON().reaction;
      return route.fulfill({ json: {} });
    });
    await page.route("**/api/notifications", route => route.fulfill({ json: [
      { id: 1, kind: "comment", ref: "1:10", message: "Interação sintética", created: 1700000001, seen: 1 },
      { id: 2, kind: "admin", ref: "", message: "Aviso sintético", created: 1700000002, seen: 1 },
      { id: 3, kind: "achievement", ref: "", message: "Conquista sintética", created: 1700000003, seen: 1 },
    ] }));

    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-console-theme", "modern");
    const post = page.locator("#post-1");
    await expect(post).toContainText("Navigation publication 1");
    const footer = post.locator(".post-footer");
    const like = footer.getByRole("button", { name: "0 Curtidas" });
    const comments = footer.getByRole("button", { name: "2 Comentários" });
    const save = footer.getByRole("button", { name: "Salvar publicação" });
    const share = footer.getByRole("button", { name: "Compartilhar publicação" });
    await footer.scrollIntoViewIfNeeded();
    await expectTouchTargets(footer, [like, comments, save, share]);
    await expectNoHorizontalOverflow(page);
    await save.tap();
    await expect(footer.getByRole("button", { name: "Remover dos salvos" })).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => state.saved).toBe(true);
    await comments.tap();
    const panel = page.getByRole("region", { name: "Comentários" });
    await expect(panel).toBeVisible();
    const root = panel.locator("#comment-10");
    const reply = root.getByRole("button", { name: "Responder", exact: true });
    const react = root.locator("summary[aria-label='Escolher reação']");
    const shareComment = root.getByRole("button", { name: "Compartilhar comentário" });
    await expectTouchTargets(root, [reply, shareComment, react]);
    const nested = panel.locator("#comment-11");
    await expectTouchTargets(nested, [nested.getByRole("button", { name: "Compartilhar comentário" }), nested.locator("summary[aria-label='Escolher reação']")]);
    await react.tap();
    const options = root.getByRole("group", { name: "Reações" });
    const nostalgia = options.getByRole("button", { name: /Nostalgia/ });
    await expectTouchTargets(options, [nostalgia, options.getByRole("button", { name: /Obra-prima/ }), options.getByRole("button", { name: /Respeito/ }), options.getByRole("button", { name: /Desafio aceito/ })]);
    await nostalgia.tap();
    await expect(react).toContainText("Nostalgia");
    await expect.poll(() => reaction).toBe("nostalgia");
    await reply.tap();
    await expect(panel.getByLabel("Seu comentário")).toBeFocused();
    await expect(panel.getByText(/Respondendo a/)).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await panel.getByRole("button", { name: "Fechar comentários" }).tap();
    await expect(panel).toHaveCount(0);

    await page.getByRole("link", { name: "Notificações", exact: true }).tap();
    const filters = page.locator(".notice-filters");
    const all = filters.getByRole("button", { name: "Todas" });
    const interactions = filters.getByRole("button", { name: "Interações" });
    const achievements = filters.getByRole("button", { name: "Conquistas" });
    const club = filters.getByRole("button", { name: "Clube" });
    await expectTouchTargets(filters, [all, interactions, achievements, club]);
    for (const filter of [all, interactions, achievements, club]) await expect(filter).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".notice-row")).toHaveCount(3);
    for (const [filter, message] of [[interactions, "Interação sintética"], [achievements, "Conquista sintética"], [club, "Aviso sintético"]] as const) {
      await filter.tap();
      await expect(filter).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".notice-row")).toHaveCount(1);
      await expect(page.locator(".notice-row")).toContainText(message);
    }
    await all.tap();
    await expect(all).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".notice-row")).toHaveCount(3);
    await expectNoHorizontalOverflow(page);
  });
}
