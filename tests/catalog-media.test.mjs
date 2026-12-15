import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { horizontalImages, relevantVideo, videoSearchTerm } from "../shared/catalog-media.ts";

const identities = [
  ["Battletoads",1993,29,"Sega Genesis"], ["Sonic the Hedgehog",1991,29,"Mega Drive"],
  ["Chrono Trigger",1995,19,"SNES"], ["Super Mario World",1990,19,"SNES"],
  ["Castlevania",1986,18,"NES"], ["EarthBound",1994,19,"SNES"],
  ["Metal Slug",1996,80,"Neo Geo"], ["Street Fighter II",1991,52,"Arcade"],
  ["Resident Evil",1996,7,"PlayStation"], ["Final Fantasy VII",1997,7,"PlayStation"],
  ["Super Metroid",1994,19,"SNES"], ["The Legend of Zelda",1986,18,"NES"],
  ["Super Mario 64",1996,4,"Nintendo 64"], ["GoldenEye 007",1997,4,"Nintendo 64"],
  ["Shenmue",1999,23,"Dreamcast"], ["Sonic Adventure",1998,23,"Dreamcast"],
  ["Halo: Combat Evolved",2001,11,"Xbox"], ["Metroid Prime",2002,21,"GameCube"],
  ["Castlevania: Aria of Sorrow",2003,24,"Game Boy Advance"], ["God of War",2005,8,"PlayStation 2"],
].map(([title,year,platform,platformName],i)=>({id:10001+i,title,year,platformIds:[platform],platforms:[platformName]}));
const pause = ms => new Promise(r=>setTimeout(r,ms));
const videoId = id => "V"+String(id).padStart(10,"0");

test("20 identidades rejeitam edição, sequência, mod e análise incorretos", () => {
  for (const game of identities) {
    const good = videoSearchTerm(game);
    assert.equal(relevantVideo(game, good), true, game.title);
    for (const bad of [good+" remastered", good+" review", good+" mod", good.replace(String(game.year),"2025"), good.replace(game.title,game.title+" 3"), good.replace(game.platforms[0],"Unknown Console")])
      assert.equal(relevantVideo(game,bad),false,bad);
  }
  assert.equal(relevantVideo(identities[0], "1993 Battletoads & Double Dragon: The Ultimate Team (Sega Genesis) Game Playthrough Video Game"), false);
  assert.equal(relevantVideo(identities[0], "Battletoads Legacy Collection 1993 Sega Genesis gameplay"), false);
  const flimbo = { title: "Flimbo's Quest", year: 1990, platformIds: [15], platforms: ["Commodore C64/128/MAX"] };
  assert.equal(relevantVideo(flimbo, "C64 Longplay 1990 Flimbos Quest"), true);
  assert.ok(videoSearchTerm(flimbo).includes("c64"));
  assert.ok(videoSearchTerm({ title: "Golden Axe", year: 1989, platformIds: [3, 5, 29, 6], platforms: ["Linux", "Wii", "Sega Mega Drive/Genesis", "PC"] }).includes("Sega Mega Drive/Genesis"));
  const images = [
    {id:"portrait",width:1200,height:1800,kind:"artwork"},
    {id:"small",width:320,height:180,kind:"artwork"},
    {id:"screenshot",width:1920,height:1080,kind:"screenshot"},
    {id:"official",width:1280,height:720,kind:"artwork"},
  ];
  assert.deepEqual(horizontalImages(images).map(i=>i.id),["official","screenshot"]);
});

test("workerd: resolução, D1, concorrência, cotas e backoff com provedores simulados", {timeout:120000}, async t => {
  const dir=resolve(".local/catalog-media-tests");
  await mkdir(dir,{recursive:true});
  const config=resolve(dir,"wrangler.json");
  await writeFile(config,JSON.stringify({name:"catalog-media-test",main:resolve("tests/fixtures/catalog-worker.ts"),compatibility_date:"2026-11-01",compatibility_flags:["nodejs_compat"]}));
  execFileSync(process.execPath,[resolve("node_modules/wrangler/bin/wrangler.js"),"deploy","--dry-run","--config",config,"--outdir",resolve(dir,"worker")],{stdio:"pipe"});
  let requests=[],youtubeStatus=200,igdbStatus=200,mediaStatus=200;
  const outboundService=async request=>{
    const url=new URL(request.url);
    requests.push(url.hostname+url.pathname);
    if(url.hostname==="id.twitch.tv") return Response.json({access_token:"fixture",expires_in:3600});
    if(url.hostname==="api.igdb.com") {
      if(igdbStatus!==200) return Response.json({}, {status:igdbStatus});
      const query=await request.text();
      const id=Number(query.match(/(?:where id|where game) = (\d+)/)?.[1]);
      const game=identities.find(g=>g.id===id)??{...identities[0],id};
      if (!url.pathname.endsWith("/games") && mediaStatus!==200) return Response.json({}, {status:mediaStatus});
      if(url.pathname.endsWith("/artworks")) return Response.json([{image_id:"art"+id,width:1280,height:720}]);
      if(url.pathname.endsWith("/screenshots")) return Response.json([{image_id:"shot"+id,width:1920,height:1080}]);
      if(url.pathname.endsWith("/game_videos")) return Response.json([{name:"Gameplay",video_id:videoId(id)}]);
      return Response.json([{id:game.id,name:game.title,first_release_date:Date.UTC(game.year,6,1)/1000,
        platforms:[{id:game.platformIds[0],name:game.platforms[0]}],cover:{image_id:"cover"+id},
        artworks:(id===10001||id>=10021)?[]:[{image_id:"art"+id,width:1280,height:720}],
        screenshots:[{image_id:"shot"+id,width:1920,height:1080}],
        videos:id===10001?[]:[{name:"Gameplay",video_id:videoId(id)}]}]);
    }
    if(url.hostname==="www.googleapis.com") {
      if(youtubeStatus==="timeout") { await pause(5000); return Response.json({items:[]}); }
      if(youtubeStatus!==200) return Response.json({}, {status:youtubeStatus});
      if(url.pathname.endsWith("/search")) {
        assert.equal(url.searchParams.get("videoEmbeddable"),"true");
        assert.equal(url.searchParams.get("videoSyndicated"),"true");
        return Response.json({items:[{id:{videoId:videoId(10001)},snippet:{title:videoSearchTerm(identities[0])}}]});
      }
      return Response.json({items:url.searchParams.get("id").split(",").filter(id=>!id.startsWith("X")).map(id=>({id,status:{embeddable:true,privacyStatus:"public",uploadStatus:"processed"},contentDetails:{},snippet:{title:videoSearchTerm(identities.find(g=>videoId(g.id)===id)??identities[0]),thumbnails:{high:{url:`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}}}}))});
    }
    throw Error("Unexpected outbound host");
  };
  const options={modules:true,scriptPath:resolve(dir,"worker/catalog-worker.js"),compatibilityDate:"2026-11-01",compatibilityFlags:["nodejs_compat"],d1Databases:["DB"],outboundService,
    bindings:{IGDB_CLIENT_ID:"fixture-media",IGDB_CLIENT_SECRET:"fixture",CATALOG_FREE_VERIFIED_AT:new Date().toISOString(),
      CATALOG_FREE_VERIFIED_UNTIL:new Date(Date.now()+3600_000).toISOString(),YOUTUBE_API_KEY:"fixture",
      YOUTUBE_FREE_VERIFIED_AT:new Date().toISOString(),YOUTUBE_FREE_VERIFIED_UNTIL:new Date(Date.now()+3600_000).toISOString(),YOUTUBE_DAILY_BUDGET:"100",YOUTUBE_DAILY_SEARCH_BUDGET:"10"}};
  const mf=new Miniflare(convertV4MiniflareOptions(options));
  try {
    const db=await mf.getD1Database("DB");
    await db.prepare("CREATE TABLE provider_limits(provider TEXT PRIMARY KEY,window INTEGER,hits INTEGER)").run();
    const migration=await readFile("migrations/0036_catalog_media_cache.sql","utf8");
    await db.batch(migration.trim().split(/;\r?\n(?=CREATE )/).map(sql=>db.prepare(sql)));
    await db.prepare("ALTER TABLE catalog_resolution ADD COLUMN lease_token TEXT").run();
    const get=async(id,host="catalog.test")=>{
      const response=await mf.dispatchFetch(`http://${host}/catalog/games/${id}?metadata=1`);
      const data=await response.json();
      return {status:response.status,data,cache:response.headers.get("X-Catalog-Cache")};
    };
    const cold=[],warm=[],resolved=[];
    await t.test("20 fichas resolvem e reutilizam metadados públicos entre regiões",async()=>{
      for(const game of identities) {
        const start=performance.now();
        let result=await get(game.id);
        if(result.status===429){await pause(1050);result=await get(game.id);}
        assert.equal(result.status,200);
        cold.push(performance.now()-start);
        for(let n=0;result.data.media.status==="pending"&&n<50;n++){await pause(100);result=await get(game.id);}
        resolved.push(performance.now()-start);
        assert.equal(result.data.media.status,"resolved",game.title+JSON.stringify(result.data.media));
        assert.ok(result.data.banner.endsWith(`/art${game.id}.jpg`));
        assert.equal(result.data.video.validated,true);
        const before=requests.length,startWarm=performance.now();
        const other=await get(game.id,"another-region.test");
        warm.push(performance.now()-startWarm);
        assert.equal(other.data.video.id,result.data.video.id);
        assert.equal(other.cache,"L3");
        await pause(20);
        const edgeHit=await get(game.id,"another-region.test");
        assert.equal(edgeHit.cache,"L3");
        assert.equal(requests.length,before);
        const stored=await db.prepare("SELECT payload FROM catalog_metadata WHERE igdb_id=?").bind(game.id).first();
        assert.ok(stored);
        for(const key of ["personal","myReview","experiences"]) assert.equal(Object.hasOwn(JSON.parse(stored.payload),key),false);
        await pause(370);
      }
      const external=requests.filter(r=>!r.startsWith("id.twitch.tv")).length;
      const metrics={mode:"simulated providers, synthetic IGDB IDs; not real media coverage",games:20,banners:20,validatedVideos:20,identityCases:identities.map(g=>g.title),coldMeanMs:cold.reduce((a,b)=>a+b)/20,resolvedMeanMs:resolved.reduce((a,b)=>a+b)/20,warmMeanMs:warm.reduce((a,b)=>a+b)/20,repeatCacheHits:20,repeatRequests:20,externalRequests:external,externalRequestsAvoided:external,youtube:await db.prepare("SELECT units,searches FROM catalog_provider_budget WHERE provider='youtube'").first()};
      await writeFile(resolve(dir,"metrics.json"),JSON.stringify(metrics,null,2));
      console.log("SIMULATED_CATALOG_METRICS",JSON.stringify(metrics));
    });
    const youtube=async primary=>{
      const response=await mf.dispatchFetch("http://catalog.test/youtube",{method:"POST",body:JSON.stringify({game:identities[0],primary}),headers:{"Content-Type":"application/json"}});
      return response.json();
    };
    await t.test("vídeo IGDB indisponível aciona busca e validação secundárias",async()=>{
      const result=await youtube([{id:"XXXXXXXXXXX",kind:"gameplay",source:"igdb"}]);
      assert.equal(result.videos[0].validated,true);
      assert.equal(result.videos[0].source,"youtube");
    });
    await t.test("trailer IGDB não impede descobrir gameplay validado",async()=>{
      const before=requests.filter(r=>r.endsWith("/search")).length;
      const result=await youtube([{id:"TTTTTTTTTTT",kind:"trailer",source:"igdb"}]);
      assert.equal(requests.filter(r=>r.endsWith("/search")).length,before+1);
      assert.equal(result.videos[0].kind,"gameplay");
      assert.equal(result.videos[0].source,"youtube");
      assert.equal(result.videos[0].validated,true);
      assert.ok(result.videos.some(video=>video.kind==="trailer"));
      const duplicate=await youtube([{id:videoId(10001),kind:"trailer",source:"igdb"}]);
      assert.equal(duplicate.videos[0].kind,"gameplay");
      assert.equal(duplicate.videos.filter(video=>video.id===videoId(10001)).length,1);
    });
    await t.test("429 não se torna ausência definitiva; reserva não é devolvida",async()=>{
      youtubeStatus=429;
      const result=await youtube([]);
      assert.equal(result.diagnostic,"youtube_temporary_failure");
      youtubeStatus=200;
      const before=requests.length;
      await db.prepare("UPDATE catalog_provider_budget SET searches=10 WHERE provider='youtube'").run();
      const denied=await youtube([]);
      assert.equal(denied.diagnostic,"youtube_budget_exhausted");
      assert.equal(requests.length,before);
    });
    await t.test("resolução concorrente deduplica e 503 mantém ficha com backoff compartilhado",async()=>{
      await pause(1050);
      mediaStatus=503;
      const before=requests.filter(r=>r.endsWith("/games")).length;
      const results=await Promise.all(Array.from({length:6},()=>get(10021,"concurrent.test")));
      assert.ok(results.every(r=>r.status===200));
      assert.equal(requests.filter(r=>r.endsWith("/games")).length,before+1);
      let stored;
      for(let n=0;n<30;n++){
        const row=await db.prepare("SELECT payload FROM catalog_metadata WHERE igdb_id=10021").first();
        stored=row&&JSON.parse(row.payload);
        if(stored?.media.status==="retry") break;
        await pause(100);
      }
      assert.equal(stored.media.status,"retry");
      assert.ok(stored.media.retryAt>Date.now());
      assert.equal(stored.title,identities[0].title);
      const count=requests.length;
      const hit=await get(10021,"backoff.test");
      assert.equal(hit.data.media.status,"retry");
      assert.equal(requests.length,count);
      mediaStatus=200;
    });
    await t.test("limite diário é atômico entre chamadas concorrentes",async()=>{
      await db.prepare("UPDATE catalog_provider_budget SET searches=9 WHERE provider='youtube'").run();
      const results=await Promise.all(Array.from({length:5},()=>youtube([])));
      assert.equal(results.filter(r=>r.diagnostic==="youtube_budget_exhausted").length,4);
      const budget=await db.prepare("SELECT searches FROM catalog_provider_budget WHERE provider='youtube'").first();
      assert.equal(budget.searches,10);
    });
    await t.test("timeout preserva vídeo IGDB sem transformá-lo em ausência",async()=>{
      youtubeStatus="timeout";
      const result=await youtube([{id:videoId(10001),kind:"gameplay",source:"igdb"}]);
      assert.equal(result.diagnostic,"youtube_temporary_failure");
      assert.equal(result.videos[0].id,videoId(10001));
      youtubeStatus=200;
    });
    await t.test("stale-while-revalidate preserva a ficha completa durante falha do provedor",async()=>{
      await mf.setOptions(convertV4MiniflareOptions(options));
      const currentDb=await mf.getD1Database("DB");
      const cached=await currentDb.prepare("SELECT payload FROM catalog_metadata WHERE igdb_id=10002").first();
      const previous=JSON.parse(cached.payload);
      previous.media.expires=0;
      await currentDb.prepare("UPDATE catalog_metadata SET payload=?,expires=0 WHERE igdb_id=10002").bind(JSON.stringify(previous)).run();
      igdbStatus=503;
      const stale=await get(10002,"stale.test");
      assert.equal(stale.data.title,previous.title);
      assert.equal(stale.data.video.validated,true);
      assert.equal(stale.data.media.status,"pending");
      for(let n=0;n<30;n++){
        const row=await currentDb.prepare("SELECT payload FROM catalog_metadata WHERE igdb_id=10002").first();
        const entry=JSON.parse(row.payload);
        if(entry.media.status==="retry"){
          assert.equal(entry.video.id,previous.video.id);
          assert.ok(entry.media.retryAt>Date.now());
          igdbStatus=200;
          return;
        }
        await pause(100);
      }
      assert.fail("Missing shared backoff after revalidation failure");
    });
    await t.test("cota desconhecida bloqueia YouTube e conserva IGDB",async()=>{
      await mf.setOptions(convertV4MiniflareOptions({...options,bindings:{...options.bindings,YOUTUBE_API_KEY:""}}));
      const before=requests.length;
      const result=await youtube([{id:videoId(10001),kind:"gameplay",source:"igdb"}]);
      assert.equal(result.diagnostic,"youtube_key_missing");
      assert.equal(result.videos.length,1);
      assert.equal(requests.length,before);
      await mf.setOptions(convertV4MiniflareOptions({...options,bindings:{...options.bindings,YOUTUBE_FREE_VERIFIED_UNTIL:"2000-01-01"}}));
      assert.equal((await youtube([])).diagnostic,"youtube_free_quota_unverified");
      assert.equal(requests.length,before);
      await mf.setOptions(convertV4MiniflareOptions(options));
      await (await mf.getD1Database("DB")).prepare("DROP TABLE catalog_provider_budget").run();
      assert.equal((await youtube([])).diagnostic,"youtube_counter_unavailable");
      assert.equal(requests.length,before);
    });
  } finally { await mf.dispose(); }
});
