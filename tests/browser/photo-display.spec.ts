import { expect, test } from "@playwright/test";
import { fixture } from "../fixtures/navigation";

test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, hasTouch: true });

test("Fotos de publicações são estáticas e o carrossel continua navegável", async ({ page }) => {
  await fixture(page);
  let likes = 0;
  await page.route("**/api/posts/1/like", route => { likes++; return route.fulfill({ json: {} }); });
  await page.route(/\/api\/posts(?:\?.*)?$/, route => route.fulfill({ json: {
    items: [{ id: 1, author: "navigation-a", authorName: "Pessoa teste", body: "Foto de teste",
      images: [1, 2], likes: 0, comments: 0, likedByMe: false, created: 1800000001, mentions: [] }],
    next: null, revision: 1
  } }));
  await page.goto("/");
  const post = page.locator("#post-1");
  const photo = post.getByAltText("Foto 1 da publicação");
  await expect(photo).toBeVisible();
  await photo.tap();
  await photo.tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(post.getByRole("button", { name: /Ampliar foto/ })).toHaveCount(0);
  await expect(post.getByRole("button", { name: "0 Curtidas" })).toHaveAttribute("aria-pressed", "false");
  expect(likes).toBe(0);
  const carousel = post.getByRole("region", { name: "Fotos da publicação" });
  await carousel.evaluate(node => { node.scrollLeft = node.clientWidth; });
  await expect(post.locator(".gallery-controls")).toHaveText("2 / 2");
});
