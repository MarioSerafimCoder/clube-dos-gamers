import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { statistics } from "../scripts/performance/statistics.mjs";

test("Percentis preservam amostras atípicas e valores ausentes não viram zero", () => {
  const result = statistics([...Array.from({ length: 29 }, (_, i) => i + 1), 10000, null, undefined, NaN]);
  assert.deepEqual(result, { n: 30, min: 1, median: 15.5, p75: 23, p95: 29, max: 10000 });
  assert.equal(statistics([]).p95, null);
});

test("Build habitual não contém diagnóstico, observadores ou API de exportação da Fase 00", async () => {
  const files = (await readdir("dist/assets")).filter(file => file.endsWith(".js"));
  const code = (await Promise.all(files.map(file => readFile("dist/assets/" + file, "utf8")))).join("\n");
  for (const marker of ["__CDG_PERFORMANCE__", "navigation:interaction", "query:revalidate", "mount:profile", "react:mount", "progress-summary achievements history"]) assert.equal(code.includes(marker), false, marker);
});
