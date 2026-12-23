import test from "node:test";
import assert from "node:assert/strict";
import { assertPrivateGeneration, bindPrivateMember, onPrivateReset, privateGeneration, privateMember, privateSignal, resetPrivateSession } from "../src/private-session.ts";
import { readFeedDraft, saveFeedDraft } from "../src/feed-draft.ts";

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

test("rascunhos retornam ao mesmo titular após expiração e são expurgados na troca de conta", () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  const storage = Object.create(null);
  Object.defineProperties(storage, {
    getItem:{value:key=>storage[key] ?? null},
    setItem:{value:(key,value)=>{storage[key]=value;}},
    removeItem:{value:key=>{delete storage[key];}},
  });
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:storage});
  try {
    bindPrivateMember("draft-a");
    saveFeedDraft("draft-a","Texto sintético");
    resetPrivateSession("authorization");
    bindPrivateMember("draft-a");
    assert.equal(readFeedDraft("draft-a").text,"Texto sintético");
    bindPrivateMember("draft-b");
    assert.equal(readFeedDraft("draft-a").text,"");
    saveFeedDraft("draft-b","Outro texto");
    resetPrivateSession("logout");
    assert.equal(readFeedDraft("draft-b").text,"");
  } finally {
    if (previousStorage) Object.defineProperty(globalThis,"localStorage",previousStorage);
    else delete globalThis.localStorage;
  }
});
