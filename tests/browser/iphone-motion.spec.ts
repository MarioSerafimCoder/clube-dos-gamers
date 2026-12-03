import { test, expect, type Locator } from "@playwright/test";

test.use({ serviceWorkers: "block" });

// Sample the rendered transform, not merely the declared animation name.
async function frames(node: Locator, duration = 700) {
  return node.evaluate(async (element, duration) => {
    const values: string[] = [], pixels: string[] = [];
    const start = performance.now();
    while (performance.now() - start < duration) {
      values.push(getComputedStyle(element).transform);
      if (element instanceof HTMLCanvasElement) pixels.push(element.toDataURL());
      await new Promise(resolve => setTimeout(resolve, 35));
    }
    return { transforms: new Set(values).size, poses: new Set(pixels).size };
  }, duration);
}

for (const preference of ["normal", "ios", "club"] as const) {
  test(`iPhone: rotação durante sessão atrasada — ${preference}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: preference === "ios" ? "reduce" : "no-preference" });
    if (preference === "club") await page.addInitScript(() => localStorage.setItem("clube-appearance-last",
      JSON.stringify({ appearance: { reducedMotion: true } })));
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/me", async route => {
      await pending;
      await route.fulfill({ status: 401, json: { error: "Entre para continuar" } });
    });
    try {
      await page.goto("/");
      const controller = page.locator(".startup-orbit i").first();
      await expect(controller).toBeVisible();
      const sample = await frames(controller, 2200);
      expect(sample.transforms > 1).toBe(preference === "normal");
      release();
      await expect(page.getByRole("button", { name: "Entrar no clube", exact: true })).toBeVisible();
      await expect(controller).toBeHidden();
    } finally { release(); }
  });

  test(`iPhone: personagem, retomada e pulsos repetidos — ${preference}`, async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: preference === "ios" ? "reduce" : "no-preference" });
    const member = { id: "motion-test", name: "Teste de movimento", role: "member", status: "active", profile: "{}",
      character: JSON.stringify({ version: 1, body: "skin-05", hair: "afro-06", eyes: "classic", mouth: "grin",
        top: "tee-red", bottom: "shorts-blue", shoes: "sandals", face: "none", head: "headphones" }),
      appearance: { theme: "retro", consoleTheme: "gameboy", mode: "light", reducedMotion: preference === "club",
        sound: false, volume: 30, haptic: false } };
    let liked = false, saved = false, reject = false;
    await page.route("**/api/**", async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/me" || path === "/api/members/" + member.id) return route.fulfill({ json: member });
      if (path === "/api/posts") return route.fulfill({ json: { revision: 1, next: null, items: [
        { id: 40, author: "another", authorName: "Integrante", body: "Teste de movimento", created: 1700000000,
          images: [], mentions: [], spoiler: 0, pinned: 0, likes: Number(liked), likedByMe: liked, savedByMe: saved, comments: 0 },
      ] } });
      if (path === "/api/posts/40/like" || path === "/api/posts/40/save") {
        if (reject) return route.fulfill({ status: 403, json: { error: "Ação recusada no teste" } });
        if (path.endsWith("like")) liked = route.request().method() === "PUT";
        else saved = route.request().method() === "PUT";
        return route.fulfill({ json: { likedByMe: liked, likes: Number(liked), saved } });
      }
      if (path.endsWith("/progress-summary")) return route.fulfill({ json: { xp: 25, level: 1, title: "Novato", played: 0 } });
      if (path.endsWith("/achievements") || path === "/api/notifications") return route.fulfill({ json: [] });
      return route.fulfill({ status: 404, json: { error: "Indisponível" } });
    });
    await page.goto("/");
    const header = page.getByRole("link", { name: "Meu perfil" });
    const assertAvatar = async (avatar: Locator) => {
      await expect(avatar).toHaveAttribute("aria-label", "Personagem");
      const sample = await frames(avatar);
      if (preference === "normal") expect(sample.transforms > 1 || sample.poses > 1).toBeTruthy();
      else { expect(sample.transforms).toBe(1); expect(sample.poses).toBe(1); }
    };
    await assertAvatar(header.locator("canvas"));
    await header.click();
    const avatar = page.locator(".profile-avatar-button canvas");
    await assertAvatar(avatar);
    // Synthetic lifecycle coverage; this is not a physical iOS suspension test.
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
    expect((await frames(avatar)).poses).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await assertAvatar(avatar);
    await page.evaluate(() => { location.hash = "/"; });
    await assertAvatar(header.locator("canvas"));
    await header.click();
    await assertAvatar(avatar);
    await page.evaluate(() => { location.hash = "/"; });

    const post = page.locator("article.post").filter({ hasText: "Teste de movimento" });
    for (const [selector, color] of [[".post-like", "rgb(159, 33, 68)"], [".post-save", "rgb(34, 98, 61)"]]) {
      const button = post.locator(selector);
      const touch = () => testInfo.project.use.hasTouch ? button.tap() : button.click();
      for (const active of [true, false, true]) {
        // Start sampling before touch: a short animation may already have ended
        // by the time an assertion following an API response runs.
        await button.scrollIntoViewIfNeeded();
        await button.evaluate(element => {
          const samples: number[] = [];
          (window as any).__motionScales = samples;
          const start = performance.now();
          const sample = () => {
            const icon = element.querySelector(".post-action-icon")!;
            samples.push(new DOMMatrix(getComputedStyle(icon).transform).a);
            if (performance.now() - start < 1000) requestAnimationFrame(sample);
          };
          sample();
        });
        await touch();
        await expect(button).toHaveAttribute("aria-pressed", String(active));
        if (preference === "normal")
          await expect.poll(() => page.evaluate(() => Math.max(...(window as any).__motionScales))).toBeGreaterThan(1.2);
        await page.waitForTimeout(1050);
        if (preference !== "normal") expect(await page.evaluate(() => Math.max(...(window as any).__motionScales))).toBe(1);
        expect(await button.locator(".post-action-icon").evaluate(node => getComputedStyle(node).transform)).toBe("none");
        if (active) await expect(button).toHaveCSS("background-color", color);
      }
      reject = true;
      await touch();
      await expect(post.getByRole("alert")).toContainText("Ação recusada no teste");
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(button).toHaveCSS("background-color", color);
      reject = false;
    }
  });
}
