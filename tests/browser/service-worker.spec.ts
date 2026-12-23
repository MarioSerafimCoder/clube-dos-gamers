import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "allow" });

test("service worker ativo não guarda HTML como JavaScript nem API privada", async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("old-static-seeded")) {
      sessionStorage.setItem("old-static-seeded", "1"); void caches.open("clube-dos-gamers-static-v5");
    }
  });
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const result = await page.evaluate(async () => {
    await fetch("/assets/missing-bundle.js");
    await fetch("/api/me");
    const keys = await caches.keys();
    const entries = await Promise.all(keys.map(async (key) => {
      const cache = await caches.open(key);
      return (await cache.keys()).map((request) => new URL(request.url).pathname);
    }));
    return entries.flat();
  });
  expect(result).not.toContain("/assets/missing-bundle.js");
  expect(result).not.toContain("/api/me");
  const keys = await page.evaluate(() => caches.keys());
  expect(keys.some(key => /^clube-dos-gamers-static-[a-f0-9]{16}$/.test(key))).toBeTruthy();
  expect(keys).not.toContain("clube-dos-gamers-static-v5");
});
