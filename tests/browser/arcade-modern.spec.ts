import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";

test("Início V4 segue o modo do dispositivo e mantém apenas o jogo e o feed", async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({colorScheme:"light",reducedMotion:"reduce"});
  const headers = {Origin:`http://127.0.0.1:${process.env.CLUB_TEST_PORT ?? "8788"}`};
  const signed = await page.request.post("/api/register",{headers,data:{
    email:"arcade-modern@example.test",name:"Integrante V4",password:"senha-local-e2e-123456!",
  }});
  expect(signed.ok()).toBeTruthy();
  const game = await page.request.post("/api/games",{headers,data:{
    title:"Aventura V4",platform:"SNES",genre:"RPG",year:1995,
    details:{developer:"Clube",synopsis:"",legal:"",trivia:""},
  }});
  expect(game.ok()).toBeTruthy();
  const cycle = await page.request.post("/api/cycles",{headers,data:{game:(await game.json()).id,month:"2018-04"}});
  expect(cycle.ok()).toBeTruthy();
  const photo = await page.request.post("/api/images",{
    headers:{...headers,"Content-Type":"image/jpeg"},data:await readFile("tests/fixtures/photo.jpg"),
  });
  expect(photo.ok()).toBeTruthy();
  const post = await page.request.post("/api/posts",{headers,data:{
    body:"Foto e conversa do clube",spoiler:false,images:[(await photo.json()).id],
  }});
  expect(post.ok()).toBeTruthy();

  await page.addInitScript(() => {
    const paint = {cls:0};
    Object.defineProperty(window, "__v4Paint", {value:paint});
    if (PerformanceObserver.supportedEntryTypes.includes("layout-shift")) {
      new PerformanceObserver(entries => {
        for (const entry of entries.getEntries() as (PerformanceEntry & {value:number;hadRecentInput:boolean})[]) {
          if (!entry.hadRecentInput) paint.cls += entry.value;
        }
      }).observe({type:"layout-shift",buffered:true});
    }
  });
  const started = Date.now();
  await page.goto("/");
  const home = page.locator(".home-route");
  await expect(home.locator(".month-card.compact")).toContainText("Aventura V4");
  await expect(home.locator("article.post").first()).toContainText("Foto e conversa do clube");
  const visibleMs = Date.now() - started;
  await expect(home.getByRole("button",{name:"Ampliar foto 1"}).first()).toBeVisible();
  const closeReward = page.getByRole("button",{name:"Fechar celebração"});
  if (await closeReward.isVisible()) await closeReward.click();
  await expect(home.locator(".player-lobby,.score-reveal,.xp-guide,.club-activity")).toHaveCount(0);
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-console-theme","modern");
  for (const [mode,bg] of [["light","rgb(245, 245, 245)"],["dark","rgb(20, 20, 20)"]] as const) {
    await page.emulateMedia({colorScheme:mode,reducedMotion:"reduce"});
    await expect(root).toHaveAttribute("data-appearance-mode",mode);
    await expect(page.locator("body")).toHaveCSS("background-color",bg);
    await expect(page.locator(".topbar")).toHaveCSS("background-color",bg);
    await expect(page.locator(".mobile-brand .brand-logo")).toHaveCSS("background-image",new RegExp("arcade-"+mode));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:".local/screenshots/v4-home-"+mode+".png"});
  }
  const like = home.locator("article.post").first().getByRole("button", {name: /Curtidas/});
  await like.evaluate(button => {
    button.addEventListener("click", () => {
      const start = performance.now();
      const observer = new MutationObserver(() => {
        if (button.getAttribute("aria-pressed") !== "true") return;
        observer.disconnect();
        requestAnimationFrame(() => button.setAttribute("data-v4-feedback-ms", String(performance.now() - start)));
      });
      observer.observe(button, {attributes:true,attributeFilter:["aria-pressed"]});
    }, {capture:true,once:true});
  });
  await like.click();
  await expect(like).toHaveAttribute("aria-pressed","true");
  await expect(like).toHaveAttribute("data-v4-feedback-ms",/^\d/);
  const feedbackMs = Number(await like.getAttribute("data-v4-feedback-ms"));
  const cls = await page.evaluate(() => (window as Window & {__v4Paint?:{cls:number}}).__v4Paint?.cls);
  console.log("PERF_V4",JSON.stringify({visibleMs,feedbackMs,cls,width:390,network:"local, sem limitação"}));
  if (cls !== undefined) expect(cls).toBeLessThanOrEqual(0.1);
});
