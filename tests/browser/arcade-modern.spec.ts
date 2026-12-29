import { openCreate } from "../fixtures/composer";
import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";

test("Início V4 segue o modo do dispositivo e mantém apenas o jogo e o feed", async ({ page }, testInfo) => {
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
  const cycleId = (await cycle.json()).id;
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
  await expect(home.getByAltText("Foto 1 da publicação").first()).toBeVisible();
  await expect(home.getByRole("button",{name:/Ampliar foto/})).toHaveCount(0);
  await expect(home.getByText("Ampliar foto", { exact: true })).toHaveCount(0);
  await expect(home.locator(".gallery-controls")).toHaveCount(0);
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
    await page.screenshot({path:testInfo.outputPath(mode === "light" ? "01-inicio-claro.png" : "02-inicio-escuro.png")});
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

  await page.emulateMedia({colorScheme:"light",reducedMotion:"reduce"});
  const member = await (await page.request.get("/api/me")).json();
  const pages = [
    ["/jogos/acervo", "Jogos", "03-biblioteca"],
    ["/ciclo/" + cycleId, "Aventura V4", "04-detalhe"],
    ["/clube", "Clube", "05-central"],
    ["/perfil/" + member.id, "Integrante V4", "17-perfil"],
    ["/perfil/" + member.id + "/temas", "Temas", "25-aparencia"],
  ];
  for (const [route, heading, file] of pages) {
    await page.goto("/#" + route);
    await expect(page.getByRole("heading", {name:heading, exact:true}).first()).toBeVisible();
    await page.screenshot({path:testInfo.outputPath(file + ".png")});
  }

  await page.goto("/#/perfil/" + member.id);
  const credential = page.locator(".profile-credential");
  const name = credential.getByRole("heading", {name:"Integrante V4", exact:true});
  const avatar = credential.locator(".credential-avatar .avatar");
  await expect(name).toBeVisible();
  await expect(credential.locator(".credential-member")).toContainText(/ID #\d{4}Desde \p{L}{3,4}\/\d{4}/u);
  await expect(avatar).toBeVisible();
  await expect(credential.getByRole("progressbar", {name:"Experiência neste nível"})).toBeVisible();
  for (const [mode, width] of [["light", 320], ["dark", 1280]] as const) {
    await page.setViewportSize({width, height:844});
    await page.emulateMedia({colorScheme:mode,reducedMotion:"reduce"});
    await expect(root).toHaveAttribute("data-appearance-mode", mode);
    await expect(credential.locator(".credential-paper")).toHaveCSS("color-scheme", "dark");
    await expect(credential.locator(".credential-stripes")).toBeVisible();
    expect((await avatar.boundingBox())!.x).toBeLessThan((await name.boundingBox())!.x);
    await expect(credential.getByRole("button", {name:"Mostrar QR"})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await credential.screenshot({path:testInfo.outputPath(`perfil-arcade-${mode}-${width}.png`)});
  }

  await credential.getByRole("link", {name:"Ver todas as conquistas"}).click();
  await expect(credential).toHaveClass(/profile-credential-compact/);
  await expect(name).toBeVisible();
  expect((await avatar.boundingBox())!.x).toBeLessThan((await name.boundingBox())!.x);
  await expect(credential.getByRole("button", {name:"Mostrar QR"})).toBeVisible();

  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({colorScheme:"light",reducedMotion:"reduce"});
  const mobile = page.getByRole("navigation", {name:"Navegação principal móvel"});
  await openCreate(page, () => mobile.getByRole("button", {name:"Criar",exact:true}).click());
  await expect(page.getByRole("dialog", {name:"Nova publicação"})).toBeVisible();
  await page.screenshot({path:testInfo.outputPath("21-publicacao.png")});
});
