import assert from "node:assert/strict";
import test from "node:test";
import { measureAffinity } from "../shared/affinity.ts";
const empty = { games: [], platforms: [], genres: [], played: [], ratings: {}, cycles: [] };

test("A afinidade exige dois sinais comparáveis e trata variações de nome como o mesmo console", () => {
  assert.equal(measureAffinity({ ...empty, platforms: ["SNES"] }, { ...empty, platforms: ["Super Nintendo"] }).score, null);
  const match = measureAffinity({ ...empty, games: ["Chrono Trigger"], platforms: ["SNES"] },
    { ...empty, games: ["chrono trigger"], platforms: ["Super Nintendo Entertainment System"] });
  assert.equal(match.score, 100);
  assert.deepEqual(match.games, ["Chrono Trigger"]);
  assert.deepEqual(match.platforms, ["SNES"]);
});
test("Ausência de afinidade medida e ausência de dados produzem resultados diferentes", () => {
  assert.equal(measureAffinity(empty, empty).score, null);
  const score = measureAffinity({ ...empty, games: ["Jogo A"], genres: ["Ação"] },
    { ...empty, games: ["Jogo B"], genres: ["Puzzle"] });
  assert.equal(score.score, 0);
});
