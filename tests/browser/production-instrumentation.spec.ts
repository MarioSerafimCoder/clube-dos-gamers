import { expect, test } from "@playwright/test";

test("o build público não instala instrumentação de diagnóstico", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).toBeVisible();
  expect(await page.evaluate(() => "__CDG_PERFORMANCE__" in window)).toBe(false);
  const scripts = await page.locator('script[type="module"][src]').evaluateAll(nodes =>
    nodes.map(node => (node as HTMLScriptElement).src));
  expect(scripts.length).toBeGreaterThan(0);
  for (const script of scripts)
    expect(await (await page.request.get(script)).text()).not.toContain("__CDG_PERFORMANCE__");
});
