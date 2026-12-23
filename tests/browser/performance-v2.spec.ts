import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test.use({ serviceWorkers: "block" });

test("performance comparativa móvel", async ({ page, context }) => {
  test.skip(process.env.CLUB_MOBILE === "webkit", "CDP exige Chromium");
  test.setTimeout(90000);
  await page.setViewportSize({width:390,height:844});
  const headers = {Origin:`http://127.0.0.1:${process.env.CLUB_TEST_PORT ?? "8788"}`};
  const registration = await page.request.post("/api/register", {headers,data:{name:"Performance",email:"performance@example.test",password:"performance-local-123!"}});
  expect(registration.ok()).toBe(true);
  const game = await page.request.post("/api/games", {headers,data:{
    title:"Jogo do benchmark",platform:"SNES",genre:"RPG",year:1995,
    details:{developer:"Clube",synopsis:"",legal:"",trivia:""},
  }});
  expect(game.ok()).toBe(true);
  const cycle = await page.request.post("/api/cycles", {headers,data:{game:(await game.json()).id,month:"2017-03"}});
  expect(cycle.ok()).toBe(true);
  const photo = await page.request.post("/api/images", {
    headers: {...headers, "Content-Type": "image/jpeg"}, data: await readFile("tests/fixtures/photo.jpg"),
  });
  expect(photo.ok()).toBe(true);
  for (let i=0; i<3; i++) {
    const publication = await page.request.post("/api/posts", {headers,data:{
      body:"Publicação de desempenho "+i,link:null,game:null,spoiler:false,mentions:[],
      images:i===2 ? [(await photo.json()).id] : [],
    }});
    expect(publication.ok()).toBe(true);
  }
  await page.addInitScript(() => {
    const paints = {cls:0};
    Object.assign(window, {benchmarkPaints:paints});
    new PerformanceObserver(list => {
      for (const entry of list.getEntries() as (PerformanceEntry & {value:number;hadRecentInput:boolean})[])
        if (!entry.hadRecentInput) paints.cls += entry.value;
    }).observe({type:"layout-shift",buffered:true});
  });
  const cdp=await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:80,downloadThroughput:200000,uploadThroughput:90000});
  await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
  for(const phase of ["cold","warm"]){
    const requests:string[]=[], returns:number[]=[], profileOpens:number[]=[];
    const count=(r:import("@playwright/test").Request)=>{
      if(r.url().includes("/api/")) requests.push(new URL(r.url()).pathname.replace(/\/members\/[^/]+/, "/members/:id").replace(/\/\d+\b/g,"/:id"));
    };
    page.on("request",count);
    const start=Date.now();
    await page.goto("/", {waitUntil:"domcontentloaded"});
    const first = page.locator("article.post:visible").first();
    const cardReady = expect(page.locator(".month-card.compact")).toBeVisible().then(() => Date.now()-start);
    await expect(first).toContainText("Publicação de desempenho 2");
    const firstPostMs = Date.now()-start;
    const image = first.locator(".post-carousel img").first();
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    await image.evaluate((el: HTMLImageElement) => el.decode());
    const photoMs = Date.now()-start;
    const monthCardMs = await cardReady;
    const firstPaint = await page.evaluate(() => {
      const names = ["/api/me","/api/posts","/api/posts/updates","/api/cycles/current"];
      const calls = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      return {
        cls: (window as Window & {benchmarkPaints?: {cls:number}}).benchmarkPaints?.cls,
        waterfall: names.flatMap(name => calls.filter(call => new URL(call.name).pathname === name).map(call => ({
          name, start:Math.round(call.startTime), duration:Math.round(call.duration), bytes:call.transferSize,
        }))),
        heapBytes: (performance as Performance & {memory?: {usedJSHeapSize:number}}).memory?.usedJSHeapSize,
      };
    });
    const feedIndex = requests.findIndex(path => path === "/api/posts" || path === "/api/posts/updates");
    expect(feedIndex).toBeGreaterThan(-1);
    if (requests.includes("/api/cycles/current") && phase === "cold")
      expect(feedIndex).toBeLessThan(requests.indexOf("/api/cycles/current"));
    const nav=page.getByRole("navigation",{name:"Navegação principal móvel"});
    for(let i=0;i<3;i++){
      const openingProfile=Date.now();
      await nav.getByRole("link",{name:"Perfil",exact:true}).click();
      await expect(page.locator(".profile-section-tabs")).toBeVisible();
      profileOpens.push(Date.now()-openingProfile);
      const back=Date.now();
      await nav.getByRole("link",{name:"Início",exact:true}).click();
      await expect(page.locator("article.post:visible").first()).toBeVisible();
      returns.push(Date.now()-back);
    }
    await page.waitForTimeout(300);
    page.off("request",count);
    expect(requests.filter((path) => /^\/api\/members\/[^/]+$/.test(path))).toEqual([]);
    console.log("PERF_V2",JSON.stringify({phase,firstPostMs,monthCardMs,photoMs,...firstPaint,requests,profileOpens,returns}));
  }
});
