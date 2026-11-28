import assert from "node:assert/strict";
import test from "node:test";
import { weekStart, weeklyMissions } from "../shared/missions.ts";
import { badgeCatalog, playerLevel, playerLevels } from "../shared/progression.ts";

test("Fortaleza muda a semana à meia-noite local e mantém missões estáveis", () => {
  const epoch = (value) => Date.parse(value) / 1000;
  const cutoff = epoch("2026-11-30T03:00:00Z");
  assert.equal(weekStart(cutoff - 1), cutoff - 7 * 86400);
  assert.equal(weekStart(cutoff), cutoff);
  const before = weeklyMissions("jogador-1", weekStart(cutoff - 1));
  const after = weeklyMissions("jogador-1", weekStart(cutoff));
  assert.equal(before.length, 3);
  assert.ok(before.every(({ ends }) => ends === cutoff));
  assert.ok(after.every(({ starts }) => starts === cutoff));
  assert.deepEqual(weeklyMissions("jogador-1", weekStart(cutoff + 4800)), after);
});

test("O catálogo tem códigos únicos e os vinte níveis avançam sem perder XP", () => {
  assert.equal(badgeCatalog.length, 56);
  assert.equal(new Set(badgeCatalog.map(({ code }) => code)).size, badgeCatalog.length);
  assert.equal(playerLevels.length, 20);
  for (const [index, tier] of playerLevels.entries()) {
    assert.equal(playerLevel(tier.xp).level, index + 1);
    if (index) assert.equal(playerLevel(tier.xp - 1).level, index);
  }
});
