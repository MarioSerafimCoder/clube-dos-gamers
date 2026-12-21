import { test, expect } from "@playwright/test";
import { consoleThemes, defaultAppearance, type ConsoleTheme } from "../../shared/appearance";
import { fixture } from "../fixtures/navigation";
import { readFile } from "node:fs/promises";

test.use({serviceWorkers:"block"});

test("mesa do encontro: estados, 20 lugares e seis temas em 320, 390 e 430 px", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await fixture(page);
  const members = Array.from({ length: 20 }, (_, i) => ({
    id: "mesa-" + i, name: ["Ana Costa","Bruno Lima","Caio Alves","Duda Melo","Eva Silva","Felipe Luz"][i % 6] + (i >= 6 ? " " + (i + 1) : ""),
    profile: "{}", avatar: 901 + i % 6,
  }));
  let theme: ConsoleTheme | null = null;
  let arrivals = 0;
  let count = 6;
  let revision: number | null = null;
  let startedTurn: string | null = null;
  await page.route("**/api/me", route => route.fulfill({ json: {...members[0], role:"member", status:"active",
    appearance: {...defaultAppearance, consoleTheme:theme, mode:"dark", reducedMotion:true}} }));
  await page.route("**/api/members", route => route.fulfill({json:members}));
  await page.route(/\/api\/images\/90[1-6]$/, async route => {
    const index = Number(new URL(route.request().url()).pathname.split("/").at(-1)) - 901;
    await route.fulfill({contentType:"image/png",body:await readFile("tests/fixtures/meeting-avatars/"+index+".png")});
  });
  const starts = Math.floor(Date.now() / 1000);
  await page.route("**/api/meetings/780", route => route.fulfill({json:{
    id:780, title:"Encontro de dezembro", phase:arrivals === 0 ? "scheduled" : "in_progress", cycle:7, starts,
    location:"Sede do Clube", address:"Fortaleza", description:"", maps:null, slots:[], scoreRevision:revision,
    attendance:members.slice(0,count).map((p,i)=>({member:p.id,status:"yes",verified:Number(i<arrivals),mode:i<arrivals ? i<5 ? "player":"listener":null})),
    contributions:[{id:1,member:members[0].id,item:"Petiscos",validated:Number(arrivals>0)}],
    sync:{phase:arrivals===0?"scheduled":"in_progress",attendance:arrivals,scoreRevision:revision,cyclePhase:"meeting",scorePublished:null,poll:null,startIn:null}
  }}));
  await page.route("**/api/meetings/780/lobby", route => route.fulfill({json:{
    title:"Chrono Trigger",month:"2026-12",revision,turn:revision?members[0].id:null,startedTurn,turnBlocked:0,
    phase:"in_progress",cyclePhase:revision?"verdict":"meeting",closed_at:null,result:null,
    people:members.slice(0,arrivals).map((p,i)=>({member:p.id,name:p.name,player:Number(i<5),state:i<5?(revision && i===1?"done":"waiting"):null,marks:null,comment:null}))
  }}));
  await page.emulateMedia({colorScheme:"dark",reducedMotion:"reduce"});
  await page.setViewportSize({width:390,height:844});
  await page.goto("/#/encontro/780");
  const table = page.locator(".meeting-table");
  await expect(table).toBeVisible();
  await expect(table.locator(".table-seat[data-present=true]")).toHaveCount(0);
  await table.locator(".pixel-table").first().screenshot({path:testInfo.outputPath("mesa-01-vazia.png")});
  arrivals=3;
  await page.reload();
  await expect(table.locator(".table-seat[data-present=true]")).toHaveCount(3);
  await expect(table.locator(".seat-avatar img")).toHaveCount(3);
  await table.locator(".pixel-table").first().screenshot({path:testInfo.outputPath("mesa-02-parcial.png")});
  arrivals=6;
  await page.reload();
  await expect(table.locator(".table-seat[data-present=true]")).toHaveCount(6);
  await table.locator(".pixel-table").first().screenshot({path:testInfo.outputPath("mesa-03-completa.png")});
  revision=1;
  await page.reload();
  await expect(page.getByRole("button",{name:"Iniciar turno"})).toBeVisible();
  await page.getByRole("button",{name:"Iniciar turno"}).scrollIntoViewIfNeeded();
  await page.screenshot({path:testInfo.outputPath("mesa-04-aguardando.png")});
  startedTurn=members[0].id;
  arrivals=20;
  count=20;
  for (const item of [null,...Object.keys(consoleThemes)] as (ConsoleTheme|null)[]) {
    theme=item;
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-console-theme",theme??"modern");
    await expect(page.getByRole("slider")).toHaveCount(5);
    await expect(page.getByRole("button",{name:"Bloquear turno"})).toHaveCount(0);
    for (const width of [320,390,430]) {
      await page.setViewportSize({width,height:844});
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      await expect(table.locator(".table-seat[data-present=true]")).toHaveCount(20);
      expect(await table.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
      if(width===390) await table.locator(".pixel-table").first().screenshot({path:testInfo.outputPath("tema-"+(theme??"modern")+".png")});
    }
  }
  await expect(table.locator(".pixel-table")).toHaveCount(4);
});
