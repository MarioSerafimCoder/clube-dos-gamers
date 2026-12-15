import test from "node:test";
import assert from "node:assert/strict";
import { verifyLobbyQuota, readLobbyQuota } from "../server/lobby-quota.ts";

test("O cron só libera o Lobby com plano gratuito explícito e métricas completas", async () => {
  let proof;
  let calls = 0;
  let reserved = 0;
  const env = {
    LOBBY_QUOTA_API_TOKEN:"fixture", LOBBY_QUOTA_ACCOUNT_ID:"a".repeat(32), READ_LIMITER:{},
    DB:{prepare:sql=>({bind:(_,value)=>({
      run:async()=>{proof=value; reserved=0;},
      first:async()=> {
        if (!sql.includes("INSERT INTO lobby_quota_reservation")) return proof;
        if (reserved >= 256) return null;
        return { reserved: reserved += 8 };
      },
    })})},
  };
  const run = (plan, requests=1000, status=200) => verifyLobbyQuota(env, Date.now(), async url => {
    calls++;
    if (url.endsWith("/subscriptions")) return Response.json({success:true,result:plan},{status});
    return Response.json({data:{viewer:{accounts:[{
      workers:[{sum:{requests}}],d1:[{sum:{rowsRead:1200,rowsWritten:100}}],
    }]}}});
  });
  const free = [{state:"Provisioned",price:0,rate_plan:{id:"free",public_name:"Workers Free",sets:["workers"]}}];
  await run(free);
  assert.equal(await readLobbyQuota(env),true);
  assert.equal(JSON.parse(proof).reason,"verified");
  assert.equal(calls,2);
  for (let i=1;i<256;i++) assert.equal(await readLobbyQuota(env),true);
  assert.equal(reserved,256);
  assert.equal(await readLobbyQuota(env),false);
  env.LOBBY_QUOTA_ACCOUNT_ID="b".repeat(32);
  assert.equal(await readLobbyQuota(env),false);
  env.LOBBY_QUOTA_ACCOUNT_ID="a".repeat(32);
  await run(free,36_000);
  assert.equal(await readLobbyQuota(env),false);
  assert.equal(JSON.parse(proof).reason,"quota_reserve_exceeded");
  await run([{state:"Provisioned",price:0,rate_plan:{id:"free",public_name:"Free Plan",sets:["pages"]}}]);
  assert.equal(await readLobbyQuota(env),false);
  assert.equal(JSON.parse(proof).reason,"workers_free_plan_not_proven");
  await run([{state:"Provisioned",price:0,rate_plan:{id:"lite",public_name:"Workers Free",sets:["workers"]}}]);
  assert.equal(await readLobbyQuota(env),false);
  await run(free);
  await run(free,1000,403);
  assert.equal(await readLobbyQuota(env),false);
  assert.equal(JSON.parse(proof).reason,"subscriptions_http_403");
  await run([]);
  assert.equal(await readLobbyQuota(env),false);
  await run(free,1000,429);
  assert.equal(await readLobbyQuota(env),false);
  assert.equal(JSON.parse(proof).reason,"subscriptions_http_429");
  await verifyLobbyQuota(env,Date.now(),async()=>{throw new DOMException("fixture","TimeoutError");});
  assert.equal(JSON.parse(proof).reason,"subscriptions_timeout");
  const checked = Date.now()-20*60_000;
  proof=JSON.stringify({checked,until:checked+18*60_000});
  assert.equal(await readLobbyQuota(env),false);
});
