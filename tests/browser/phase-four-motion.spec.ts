import { expect, test } from "@playwright/test";
import { defaultAppearance } from "../../shared/appearance-values";
import { fixture } from "../fixtures/navigation";

test.use({ serviceWorkers: "block", viewport: { width: 360, height: 740 }, hasTouch: true });

for (const preference of ["normal", "system", "club"] as const) {
  test(`Arcade Moderno · feedback e foco no celular · ${preference}`, async ({ page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    await page.route(url => url.origin !== origin, route => route.abort());
    const { state } = await fixture(page);
    state.comments = 1;
    await page.route("**/api/me", route => route.fulfill({ json: {
      id: state.owner, name: "Pessoa teste", role: "member", status: "active",
      appearance: { ...defaultAppearance, reducedMotion: preference === "club" },
    } }));
    await page.route("**/api/posts/1/comments", route => route.fulfill({ json: [{
      id: 7, author: "other-a", authorName: "Outra pessoa", body: "Conversa sintética",
      created: 1700000000, parent: null, reactionCounts: {}, reactionMembers: [],
    }] }));
    await page.emulateMedia({ reducedMotion: preference === "system" ? "reduce" : "no-preference" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-console-theme", "modern");
    const nav = page.getByRole("navigation", { name: "Navegação principal móvel" });
    const profile = nav.getByRole("link", { name: "Perfil", exact: true });
    await profile.tap();
    await expect(profile).toHaveAttribute("aria-current", "page");
    const translations = await page.locator("#main-content").evaluate(async main => {
      const values: string[] = [];
      for (let index = 0; index < 5; index++) {
        values.push(getComputedStyle(main).translate);
        await new Promise(requestAnimationFrame);
      }
      return values;
    });
    expect(translations.every(value => value === "none" || value === "0px" || value === "0px 0px")).toBe(true);
    await expect(page.locator("#main-content")).not.toHaveAttribute("data-entry", /.+/);
    await nav.getByRole("link", { name: "Início", exact: true }).tap();
    const post = page.locator("#post-1");
    await post.getByRole("button", { name: "Salvar publicação" }).tap();
    const saved = post.getByRole("button", { name: "Remover dos salvos" });
    await expect(saved).toHaveAttribute("aria-pressed", "true");
    if (preference !== "normal") {
      expect(await saved.locator(".post-action-icon").evaluate(icon => getComputedStyle(icon).animationName)).toBe("none");
    }
    const comments = post.getByRole("button", { name: "1 Comentários" });
    await comments.tap();
    const panel = page.getByRole("region", { name: "Comentários" });
    await expect(panel.getByText("Conversa sintética")).toBeVisible();
    await panel.getByRole("button", { name: "Fechar comentários" }).tap();
    await expect(panel).toHaveCount(0);
    await expect(comments).toBeFocused();
  });
}
