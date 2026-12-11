import assert from "node:assert/strict";
import test from "node:test";
import { badgeCatalog, playerLevel, playerLevels } from "../shared/progression.ts";

test("O catálogo tem códigos únicos e os cem níveis avançam sem perder XP", () => {
  assert.equal(badgeCatalog.length, 56);
  const rewards = {common:25, uncommon:50, rare:100, epic:200, legendary:350};
  for (const badge of badgeCatalog) assert.equal(badge.xp,rewards[badge.rarity]);
  assert.equal(badgeCatalog.find(b => b.code === "character-1").xp,25);
  assert.equal(new Set(badgeCatalog.map(({ code }) => code)).size, badgeCatalog.length);
  assert.equal(playerLevels.length, 100);
  for (const [index, tier] of playerLevels.entries()) {
    assert.equal(playerLevel(tier.xp).level, index + 1);
    if (index < 20) assert.ok(playerLevel(15 * index * (index + 1)).level >= index + 1);
    if (index) assert.equal(playerLevel(tier.xp - 1).level, index);
  }
});
