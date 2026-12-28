import test from "node:test";
import assert from "node:assert/strict";
import { handoffBrief, memoryBrief, stateBrief } from "../scripts/lead-context.mjs";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("repasse usa escopo explícito sem histórico e rejeita caminhos externos", () => {
  const brief = handoffBrief("G15", "frontend-engineer", "Ajustar foto e validar gesto", ["src/editor.tsx", "src/editor.tsx"], tmpdir());
  assert.match(brief, /G15.*frontend-engineer/);
  assert.match(brief, /fork_turns=none/);
  assert.equal(brief.match(/src\/editor\.tsx/g).length, 1);
  assert.throws(() => handoffBrief("G15", "frontend-engineer", "Objetivo", ["../fora"], tmpdir()));
  assert.throws(() => handoffBrief("G15", "desconhecido", "Objetivo", ["src/a"], tmpdir()));
});

test("resumo mantém riscos, decisões e pendências, sem repetir histórico ou Git", () => {
  const notes = "## Estado atual\r\nRisco\r\n## Decisões permanentes\r\nRegra\r\n## Pendências\r\nValidar\r\n## Referências ao histórico\r\nAntigo\r\n## Git\r\nVersão";
  const result = memoryBrief(notes);
  assert.match(result, /Risco[\s\S]*Regra[\s\S]*Validar/);
  assert.doesNotMatch(result, /Antigo|Versão/);
});

test("índice localiza título e corpo sem acentos, indica linha e mostra ausência sem escolher outra seção", () => {
  const state = "# Clube dos Gamers\n## Outro\nUm\n## Votação\nDois\n## Registro\nVotação antiga";
  const brief = stateBrief(state, "votacao");
  assert.match(brief, /2 seções · L4 Votação\nDois\nL6 Registro/);
  assert.doesNotMatch(brief, /Outro/);
  assert.match(stateBrief(state, "antiga"), /L6 Registro\nVotação antiga/);
  assert.match(stateBrief(state, "manual"), /sem correspondência/);
  assert.match(stateBrief(state), /L2 Outro\nUm/);
});

test("trecho longo avisa sobre o corte e não substitui o contrato", () => {
  const brief = stateBrief("## Teste\n" + "a".repeat(2000));
  assert.ok(brief.length < 900);
  assert.match(brief, /trecho parcial.*\n.*contrato/);
});

test("especialista consulta o estado sem Git, memória, placar ou escrita local", t => {
  const dir = mkdtempSync(join(tmpdir(), "clube-consulta-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "scripts"));
  mkdirSync(join(dir, "docs"));
  copyFileSync(new URL("../scripts/lead-context.mjs", import.meta.url), join(dir, "scripts/lead-context.mjs"));
  writeFileSync(join(dir, "docs/STATE.md"), "## Tema antigo\nHistórico\n## Tema atual\nCritério vigente");
  const output = execFileSync(process.execPath, ["scripts/lead-context.mjs", "tema atual"], { cwd: dir, encoding: "utf8" });
  assert.match(output, /L3 Tema atual\nCritério vigente/);
  assert.doesNotMatch(output, /Histórico/);
  assert.deepEqual(readdirSync(dir).sort(), ["docs", "scripts"]);
});
