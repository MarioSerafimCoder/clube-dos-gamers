import { test, expect, type Page } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { fixture } from "../fixtures/navigation";
import { fixtureImage } from "../../scripts/performance/fixture-image.mjs";
import { splitWebpVariants } from "../../shared/image-variants";
import { build } from "vite";
test.use({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
const go = (page: Page, route: string) => page.evaluate(route => { location.hash = route; }, route);
const profile = (page: Page) => page.locator('[data-retained-section="profile"]');
const post = (id: number, overrides = {}) => ({ id, author: "navigation-a", authorName: "navigation-a", body: "Final fix publication " + id,
  images: [1], likes: 0, comments: 0, likedByMe: false, created: 1800000000 + id, mentions: [], ...overrides });

for (const fallback of [false,true]) test("FIX-01: carrossel respeita recorte horizontal e preserva as imagens admitidas"+(fallback ? " sem IntersectionObserver" : ""), async ({ page }) => {
  if(fallback) await page.addInitScript(()=>{Object.defineProperty(window,"IntersectionObserver",{value:undefined});});
  await fixture(page); const reads: number[] = [];
  await page.route(/\/api\/posts(?:\?.*)?$/, route => route.fulfill({ json: { items: [post(1,{ images: [1,2,3] })], next: null, revision: 1 } }));
  await page.route("**/api/images/*", async route => {
    reads.push(Number(new URL(route.request().url()).pathname.split("/").at(-1)));
    return route.fallback({url:new URL("/api/images/1",route.request().url()).href});
  });
  await page.goto("/"); const carousel = page.locator(".post-carousel"); await carousel.scrollIntoViewIfNeeded();
  await expect.poll(() => reads.length).toBe(1); expect(reads).toEqual([1]);
  await expect(carousel.locator("img").nth(1)).not.toHaveAttribute("src");
  await carousel.locator(".post-photo").nth(1).scrollIntoViewIfNeeded();
  await expect.poll(() => reads.includes(2)).toBe(true); expect(reads.includes(3)).toBe(false);
  await carousel.evaluate(node => { node.scrollLeft = 0; }); await expect(carousel.locator("img").first()).toHaveAttribute("src","/api/images/1");
  expect(reads.filter(id=>id===1)).toHaveLength(1);
});

test("FIX-02: uma confirmação compartilhada atualiza perfil oculto, Home e somente filtros pertinentes", async ({ page }) => {
  await fixture(page); let details=0;
  await page.route("**/api/images", route => route.fulfill({status:201,json:{id:1}}));
  await page.route("**/api/posts", route => route.request().method()==="POST" ? route.fulfill({status:201,json:{id:99}}) : route.fallback());
  await page.route("**/api/posts/99", route => { details++; return route.fulfill({json:post(99)}); });
  await page.goto("/#/perfil/navigation-a"); await expect(profile(page).locator(".profile-post-tile")).toHaveCount(16);
  await go(page,"/perfil/other-a"); await expect(page.locator(".profile-post-tile:visible")).toHaveCount(16);
  await go(page,"/"); await expect(page.locator("article.post:visible").first()).toBeVisible();
  await go(page,"/?compose=1"); await expect(page.getByRole("dialog",{name:"Nova publicação"})).toBeVisible();
  await page.locator('input[type="file"]').last().setInputFiles("tests/fixtures/gameplay.png");
  await page.getByRole("button", { name: "Avançar" }).click();
  await page.getByRole("button", { name: "Avançar" }).click();
  await page.locator('textarea[name="body"]').fill("Final fix publication 99");
  await page.getByRole("button",{name:"Compartilhar",exact:true}).first().click();
  await expect(page.getByRole("dialog",{name:"Nova publicação"})).not.toBeVisible();
  await go(page,"/perfil/navigation-a"); await expect(profile(page).locator(".profile-post-tile")).toHaveCount(17);
  await profile(page).locator(".profile-post-tile").first().click(); await expect(page.locator(".profile-post-dialog .post-body")).toHaveText("Final fix publication 99");
  await page.getByRole("button",{name:"Fechar",exact:true}).last().click();
  await go(page,"/"); await expect(page.locator("article.post:visible").first()).toContainText("Final fix publication 99");
  expect(details).toBe(1);
  await go(page,"/perfil/other-a"); await expect(page.locator(".profile-post-tile:visible")).toHaveCount(16);
});

test("FIX-03: paginação do arquivo volta a funcionar após suspensão durante request", async ({ page }) => {
  await fixture(page); let reads=0, release=()=>{};
  await page.route(/\/api\/archive\?.*before=/, async route => {
    reads++; if(reads===1) await new Promise<void>(resolve=>{release=resolve;}); return route.fallback().catch(()=>{});
  });
  await page.goto("/#/jogos/acervo"); const more=page.getByRole("button",{name:"Carregar mais jogos",exact:true});
  await expect(more).toBeEnabled(); await more.click(); await expect.poll(()=>reads).toBe(1);
  await go(page,"/clube"); await expect(page.locator(".club-members-grid:visible")).toBeVisible();
  await go(page,"/jogos/acervo"); await expect(more).toBeEnabled(); await more.click(); await expect.poll(()=>reads).toBe(2);
  release(); await expect(more).toBeEnabled(); await expect(page.getByRole("heading",{name:"Navigation game 100",exact:true})).toBeVisible();
});

test("FIX-04: curtida/persistência não renovam lista vencida; GET antigo não apaga confirmação", async ({ page }) => {
  await fixture(page); let reads=0, release=()=>{};
  await page.route(/\/api\/posts\?author=navigation-a/, async route => {
    reads++; if(reads===2) { await new Promise<void>(resolve=>{release=resolve;}); return route.fulfill({json:{items:[post(1,{likes:1,likedByMe:true})],next:null,revision:1}}); }
    return route.fallback();
  });
  const stored = () => page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open("clube-feed-v1",1);r.onsuccess=()=>resolve(r.result);});
    const rows=await new Promise<any[]>(resolve=>{const r=db.transaction("views").objectStore("views").getAll();r.onsuccess=()=>resolve(r.result);});db.close();return rows.find(row=>row.filter==="author=navigation-a");
  });
  await page.goto("/#/perfil/navigation-a"); await expect(profile(page).locator(".profile-post-tile")).toHaveCount(16);
  await expect.poll(async()=> (await stored())?.validationVersion).toBe(1); const before=await stored();
  await go(page,"/"); await expect(page.locator("article.post:visible").first()).toBeVisible();
  await page.evaluate(()=>{const now=Date.now.bind(Date);Date.now=()=>now()+61000;});
  await page.locator("article.post:visible").first().getByRole("button",{name:/Curtidas/}).click();
  await expect.poll(async()=> (await stored())?.items[0].likes).toBe(1);
  expect((await stored()).syncedAt).toBe(before.syncedAt); expect((await stored()).localChangedAt).toBeGreaterThan(before.syncedAt);
  await go(page,"/perfil/navigation-a"); await expect.poll(()=>reads).toBe(2);
  await profile(page).locator(".profile-post-tile").filter({has:page.locator("img")}).first().click();
  const like=page.locator(".profile-post-dialog").getByRole("button",{name:/Curtidas/}); await expect(like).toHaveAttribute("aria-pressed","true");
  await like.click(); await expect(like).toHaveAttribute("aria-pressed","false"); release();
  await expect(like).toHaveAttribute("aria-pressed","false");
  await expect.poll(async()=> (await stored())?.syncedAt).toBeGreaterThan(before.syncedAt);
});

test("FIX-05: corpus local usa orçamento único, miniatura compacta e WebP compatível com leitores antigos", async ({ page }) => {
  await build({configFile:false,publicDir:false,build:{lib:{entry:"src/images.ts",formats:["es"],fileName:"images"},outDir:".local/final-fix-harness",emptyOutDir:true}});
  await fixture(page);
  await page.route("**/final-fix-harness.js", route=>readFile(".local/final-fix-harness/images.js","utf8").then(body=>route.fulfill({body,contentType:"application/javascript"})));
  await page.goto("/"); const results=[];
  for(const width of [512,1280,1920]) {
    const source=await fixtureImage(width,Math.round(width*2/3));
    const measured=await page.evaluate(async bytes=>{
      const harness = "/final-fix-harness.js";
      const { compressPublication } = await import(harness) as typeof import("../../src/images");
      const packed=await compressPublication(new File([new Uint8Array(bytes)],"local.jpg",{type:"image/jpeg"}));
      const bitmap=await createImageBitmap(packed); const dimensions={width:bitmap.width,height:bitmap.height};bitmap.close();
      return {bytes:[...new Uint8Array(await packed.arrayBuffer())],dimensions};
    },[...source.bytes]);
    const split=splitWebpVariants(new Uint8Array(measured.bytes))!;
    expect(measured.bytes.length).toBeLessThanOrEqual(524288); expect(split.thumbnail!.length).toBeLessThanOrEqual(32768);
    expect(split.thumbnail!.length).toBeLessThan(split.main.length); expect(measured.dimensions.width).toBeLessThanOrEqual(1280);
    results.push({sourceWidth:width,sourceBytes:source.bytes.length,storedBytes:measured.bytes.length,mainBytes:split.main.length,thumbnailBytes:split.thumbnail!.length,
      gridReductionPercent:100*(1-split.thumbnail!.length/split.main.length)});
  }
  await writeFile(".local/performance/final-fix-image-bytes.json",JSON.stringify(results,null,2)); console.log("FINAL_FIX_IMAGE_BYTES",JSON.stringify(results));
});

test("FIX-03: feed e catálogo liberam paginação cancelada sem perder páginas", async ({ page }) => {
  await fixture(page); let feedReads=0, catalogReads=0, releaseFeed=()=>{}, releaseCatalog=()=>{};
  await page.route(/\/api\/posts\?author=navigation-a/, async route=>{
    const cursor=new URL(route.request().url()).searchParams.has("cursor");
    if(cursor && ++feedReads===1) await new Promise<void>(resolve=>{releaseFeed=resolve;});
    return route.fulfill({json:{items:[post(cursor?2:1)],next:cursor?null:"1.1",revision:1}}).catch(()=>{});
  });
  await page.route("**/api/catalog?*",route=>route.fulfill({json:{enabled:true,maxYear:2006}}));
  await page.route("**/api/catalog/filters?*",route=>route.fulfill({json:{platforms:[],genres:[],themes:[]}}));
  await page.route("**/api/catalog/explore?*",async route=>{
    const more=new URL(route.request().url()).searchParams.get("offset")==="24";
    if(more && ++catalogReads===1) await new Promise<void>(resolve=>{releaseCatalog=resolve;});
    return route.fulfill({json:{items:[{id:more?102:101,title:more?"Final pagination 102":"Final pagination 101",platforms:[],genres:[]}],next:more?null:"24",metric:"rated"}}).catch(()=>{});
  });
  await page.goto("/#/perfil/navigation-a"); const moreFeed=page.getByRole("button",{name:"Mais conversas do clube",exact:true});
  await moreFeed.click(); await expect.poll(()=>feedReads).toBe(1);
  await go(page,"/clube"); await expect(page.locator(".club-members-grid:visible")).toBeVisible();
  await go(page,"/perfil/navigation-a"); await expect(moreFeed).toBeEnabled(); await moreFeed.click();
  await expect(profile(page).locator(".profile-post-tile")).toHaveCount(2); releaseFeed();
  await go(page,"/jogos/explorar"); const moreCatalog=page.getByRole("button",{name:"Carregar mais jogos",exact:true});
  await moreCatalog.click(); await expect.poll(()=>catalogReads).toBe(1);
  await go(page,"/clube"); await expect(page.locator(".club-members-grid:visible")).toBeVisible(); await page.waitForTimeout(180);
  await go(page,"/jogos/explorar"); await expect(moreCatalog).toBeEnabled(); await moreCatalog.click();
  await expect(page.locator('strong[title="Final pagination 102"]')).toBeVisible(); releaseCatalog();
});
