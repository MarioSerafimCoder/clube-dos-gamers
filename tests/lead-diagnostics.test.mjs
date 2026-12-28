import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { failureIndex, lockIntegration, selectTests } from "../scripts/lead-diagnostics.mjs";

const root = resolve(import.meta.dirname, "..");

test("seleção inclui importações diretas e o próprio teste uma única vez", () => {
  const paths = ["src/manual-pdf.ts", "src/manual-pdf-settings.ts", "tests\\manual-pdf.test.mjs",
    "src/manual-reading.ts", "scripts/lead-diagnostics.mjs", "sem-teste.ts"];
  assert.deepEqual(selectTests(paths, root), {
    selected: ["tests/lead-diagnostics.test.mjs", "tests/manual-pdf.test.mjs", "tests/manual-reading.test.mjs"],
    unmatched: 1,
  });
});

test("seleção exclui testes que precisam de build e caminhos arbitrários", () => {
  assert.deepEqual(selectTests(["tests/image-variants.test.mjs", "tests/performance.test.mjs",
    "../fora.test.mjs", "--help", "tests/manual.test.mjs"], root), { selected: [], unmatched: 5 });
});

test("seleção alcança telemetria por meio do placar", () => {
  assert.deepEqual(selectTests(["scripts/team-telemetry.mjs"], root), {
    selected: ["tests/team-scorecard.test.mjs", "tests/team-telemetry.test.mjs"], unmatched: 0,
  });
});

test("grafo resolve reexportação, ciclo e restrição transitiva de build", t => {
  const dir = mkdtempSync(join(tmpdir(), "clube-grafo-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const path of ["tests", "src"]) mkdirSync(join(dir, path));
  writeFileSync(join(dir, "tests/calendar.test.mjs"), "import '../src/a.ts'");
  writeFileSync(join(dir, "src/a.ts"), "export * from './b'");
  writeFileSync(join(dir, "src/b.ts"), "import './a.ts'");
  assert.deepEqual(selectTests(["src/b.ts"], dir).selected, ["tests/calendar.test.mjs"]);
  writeFileSync(join(dir, "src/b.ts"), "const file = 'dist" + "/assets/x.js'");
  assert.deepEqual(selectTests(["src/b.ts"], dir).selected, []);
});

test("índice curto de falhas preserva o conteúdo no log", () => {
  const log = "ok\narquivo(1,2): error TS1234: dado privado\n✖ teste\nnot ok 3\nError: segredo\nFAIL outro";
  assert.equal(failureIndex(log), "L2 TS1234, L3, L4, L5");
  assert.equal(failureIndex("ok"), "");
});

test("integração concorrente é recusada e a próxima pode iniciar após liberação", t => {
  const dir = mkdtempSync(join(tmpdir(), "clube-validacao-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const release = lockIntegration(dir);
  assert.throws(() => lockIntegration(dir), /reservada/);
  release();
  lockIntegration(dir)();
});
