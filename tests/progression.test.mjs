import assert from "node:assert/strict";
import test from "node:test";
import { badgeCatalog, playerLevel, playerLevels } from "../shared/progression.ts";

test("O catálogo tem códigos únicos e os cem níveis avançam sem perder XP", () => {
  assert.equal(badgeCatalog.length, 56);
  assert.equal(new Set(badgeCatalog.map(({ code }) => code)).size, badgeCatalog.length);
  assert.equal(playerLevels.length, 100);
  for (const [index, tier] of playerLevels.entries()) {
    assert.equal(playerLevel(tier.xp).level, index + 1);
    if (index < 20) assert.ok(playerLevel(15 * index * (index + 1)).level >= index + 1);
    if (index) assert.equal(playerLevel(tier.xp - 1).level, index);
  }
});
