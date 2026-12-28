import test from "node:test";
import assert from "node:assert/strict";
import { browserCounts } from "../scripts/browser-summary-reporter.mjs";

test("resumo distingue primeira tentativa, reteste, falha e ignorado", () => {
  const tests = [["expected", 1], ["flaky", 2], ["unexpected", 2], ["skipped", 0]]
    .map(([outcome, attempts]) => ({ outcome: () => outcome, results: Array(attempts).fill({}) }));
  assert.deepEqual(browserCounts(tests), {
    testes: 4, primeira: 1, aposReteste: 1, falhas: 1, ignorados: 1, tentativas: 5,
  });
});
