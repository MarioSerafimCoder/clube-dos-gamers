import { test, expect } from "@playwright/test";
test("performance comparativa móvel", async ({ page, context }) => {
  test.setTimeout(90000);
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  const registration = await page.request.post("/api/register", {headers:{Origin:`http://127.0.0.1:${process.env.CLUB_TEST_PORT ?? "8788"}`},data:{name:"Performance",email:`perf-${Date.now()}@example.test`,password:"performance-local-123!"}});
  expect(registration.ok()).toBe(true);
  await page.evaluate(async () => {
    for(let i=0;i<12;i++) await fetch("/api/posts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({body:"Publicação de desempenho "+i,link:null,game:null,spoiler:false,mentions:[],images:[]})});
  });
  test.skip(process.env.CLUB_MOBILE === "webkit", "CDP exige Chromium");
  const cdp=await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:80,downloadThroughput:200000,uploadThroughput:90000});
  await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
  for(const phase of ["cold","warm"]){
    const requests:string[]=[], returns:number[]=[], profileOpens:number[]=[];
    const count=(r:import("@playwright/test").Request)=>{if(r.url().includes("/api/"))requests.push(new URL(r.url()).pathname)};
    page.on("request",count);
    const start=Date.now();
    await page.reload();
    await expect(page.locator("article.post:visible").first()).toBeVisible();
    const firstPostMs=Date.now()-start;
    expect(requests.indexOf("/api/posts")).toBeGreaterThan(-1);
    if (requests.includes("/api/cycles/current"))
      expect(requests.indexOf("/api/posts")).toBeLessThan(requests.indexOf("/api/cycles/current"));
    const nav=page.getByRole("navigation",{name:"Navegação principal móvel"});
    for(let i=0;i<3;i++){
      const openingProfile=Date.now();
      await nav.getByRole("link",{name:"Perfil",exact:true}).click();
      await expect(page.locator(".profile-navigation")).toBeVisible();
      profileOpens.push(Date.now()-openingProfile);
      const back=Date.now();
      await nav.getByRole("link",{name:"Início",exact:true}).click();
      await expect(page.locator("article.post:visible").first()).toBeVisible();
      returns.push(Date.now()-back);
    }
    await page.waitForTimeout(300);
    page.off("request",count);
    expect(requests.filter((path) => /^\/api\/members\/[^/]+$/.test(path))).toEqual([]);
    console.log("PERF_V2",JSON.stringify({phase,firstPostMs,requests,profileOpens,returns}));
  }
});
