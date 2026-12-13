import test from "node:test";
import assert from "node:assert/strict";
import { assertPrivateGeneration, bindPrivateMember, onPrivateReset, privateGeneration, privateMember, privateSignal, resetPrivateSession } from "../src/private-session.ts";

test("A fronteira cancela trabalhos e rejeita respostas antigas mesmo após trocar de conta", async () => {
  bindPrivateMember("account-a");
  const generation = privateGeneration(), signal = privateSignal();
  let release;
  const delayed = new Promise(resolve => { release = resolve; }).then(() => assertPrivateGeneration(generation));
  let cleared;
  const unsubscribe = onPrivateReset((previous, reason) => { cleared = { previous, reason }; });
  resetPrivateSession("logout");
  assert.equal(signal.aborted, true);
  assert.deepEqual(cleared, { previous: "account-a", reason: "logout" });
  bindPrivateMember("account-b");
  assert.equal(privateMember(), "account-b");
  const current = privateGeneration();
  bindPrivateMember("account-b");
  assert.equal(privateGeneration(), current);
  release();
  await assert.rejects(delayed, { name: "AbortError" });
  assert.doesNotThrow(() => assertPrivateGeneration(current));
  unsubscribe();
});
