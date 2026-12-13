import test from "node:test";
import assert from "node:assert/strict";
import { PrefetchQueue } from "../src/prefetch-queue.ts";

const settle = () => new Promise(resolve => setImmediate(resolve));
function fixture(limit = 8) {
  let idle, eligible = true;
  const events = [], runs = [];
  const queue = new PrefetchQueue({ eligible: () => eligible, idle: run => { idle = run; return () => { idle = undefined; }; },
    report: (event, task) => events.push(event + ":" + task.key) }, limit);
  const task = (key, priority = 2, run = async () => true) => ({ key, priority, kind: "module", route: "/", run: signal => { runs.push(key); return run(signal); } });
  const tick = async () => { const run = idle; idle = undefined; run?.(); await settle(); };
  return { queue, events, runs, task, tick, available: value => { eligible = value; } };
}

test("P0 bloqueia especulação; P1 passa à frente e só uma tarefa executa por vez", async () => {
  const { queue, task, tick, runs } = fixture();
  const end = queue.beginForeground();
  queue.enqueue(task("opportunistic")); queue.enqueue(task("intent", 1));
  await tick(); assert.deepEqual(runs, []);
  end(); await tick(); assert.deepEqual(runs, ["intent"]);
  await tick(); assert.deepEqual(runs, ["intent", "opportunistic"]);
});

test("chave deduplica e navegação real protege trabalho compartilhado; uso só após sucesso", async () => {
  const { queue, task, tick, events, runs } = fixture();
  let finish;
  const shared = task("profile", 2, () => new Promise(resolve => { finish = resolve; }));
  const first = queue.enqueue(shared);
  assert.equal(queue.enqueue({ ...shared, priority: 1 }), first);
  await tick(); queue.claim("profile"); const end = queue.beginForeground();
  assert.deepEqual(events, ["started:profile"]);
  finish(true); assert.equal(await first, true); await settle(); end();
  queue.claim("profile"); assert.equal(await queue.enqueue(shared), false);
  assert.deepEqual(runs, ["profile"]);
  assert.deepEqual(events, ["started:profile", "completed:profile", "used:profile"]);
});

test("logout/troca de sessão cancela inclusive trabalho reivindicado e ignora conclusão antiga", async () => {
  const { queue, task, tick, events } = fixture();
  let finish, oldSignal;
  const old = queue.enqueue(task("old", 2, signal => { oldSignal = signal; return new Promise(resolve => { finish = resolve; }); }));
  await tick(); queue.claim("old"); const oldEnd = queue.beginForeground(); queue.reset();
  assert.equal(oldSignal.aborted, true); assert.equal(await old, false);
  queue.enqueue(task("new")); await tick(); assert.deepEqual(events, ["started:old", "cancelled:old"]);
  finish(true); await settle(); oldEnd(); await tick();
  assert.deepEqual(events, ["started:old", "cancelled:old", "started:new", "completed:new"]);
});

test("teto por sessão, falha sem retry, pressão suspende até reset", async () => {
  const { queue, task, tick, runs } = fixture(2);
  const failed = task("failed", 2, async () => { throw Error("unavailable"); });
  const result = queue.enqueue(failed); await tick(); assert.equal(await result, false);
  assert.equal(await queue.enqueue(failed), false);
  queue.enqueue(task("second")); await tick();
  assert.equal(await queue.enqueue(task("over-budget")), false); assert.equal(runs.length, 2);
  queue.reset(); queue.suspend(true);
  assert.equal(await queue.enqueue(task("paused")), false);
  queue.reset(); queue.enqueue(task("next-session")); await tick(); assert.equal(runs.at(-1), "next-session");
});

test("offline/oculto e cancelamento de fila não prendem tarefas elegíveis; P0 aborta especulação sem consumidor", async () => {
  const { queue, task, tick, runs, available, events } = fixture();
  available(false); const controller = new AbortController();
  const cancelled = queue.enqueue({ ...task("irrelevant"), signal: controller.signal });
  queue.enqueue(task("relevant")); await tick(); assert.deepEqual(runs, []);
  available(true); queue.wake(); controller.abort(); assert.equal(await cancelled, false);
  await tick(); assert.deepEqual(runs, ["relevant"]);
  let finish, signal;
  const active = queue.enqueue(task("speculation", 2, value => { signal = value; return new Promise(resolve => { finish = resolve; }); }));
  await tick(); const end = queue.beginForeground();
  assert.equal(signal.aborted, true); assert.equal(await active, false);
  finish(true); end(); await settle();
  assert.equal(events.includes("cancelled:speculation"), true);
  assert.equal(events.includes("completed:speculation"), false);
});
