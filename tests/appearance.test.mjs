import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
  appearanceInputSchema,
  appearanceSchema,
  consoleThemeTokens,
  modernThemeTokens,
  consoleThemes,
  contrastRatio,
  defaultAppearance,
  legacyDefaultAppearance,
} from "../shared/appearance.ts";

test("Cinco identidades e dois modos mantêm contraste WCAG AA", async () => {
  const generated = await readFile("src/console-theme-tokens.css", "utf8");
  assert.equal(defaultAppearance.consoleTheme, null);
  assert.equal(defaultAppearance.theme, "modern");
  assert.equal(defaultAppearance.mode, "system");
  assert.equal(defaultAppearance.sound, false);
  assert.equal(legacyDefaultAppearance.consoleTheme, null);
  assert.equal(legacyDefaultAppearance.mode, "dark");
  assert.equal(appearanceSchema.safeParse({ ...defaultAppearance, consoleTheme: "unknown" }).success, false);
  assert.equal(appearanceInputSchema.safeParse({ theme: "arcade", reducedMotion: false, sound: false, volume: 30, haptic: false }).success, true);

  const names = ["snes", "playstation", "gameboy", "gameboy-color", "megadrive"];
  assert.deepEqual(Object.keys(consoleThemes), names);
  for (const id of names) {
    assert.equal(consoleThemes[id].palette.length, 4);
    for (const mode of ["light", "dark"]) {
      assert.match(generated, new RegExp(`data-console-theme="${id}"\\]\\[data-appearance-mode="${mode}"`));
      const tokens = consoleThemeTokens(id, mode);
      const requiredPairs = [
        ["--color-text", "--color-background"],
        ["--color-text-muted", "--color-background"],
        ["--color-surface-text", "--color-surface"],
        ["--color-surface-muted", "--color-surface"],
        ["--color-primary-contrast", "--color-primary"],
        ["--color-accent-text", "--color-background"],
        ["--color-surface-accent-text", "--color-surface"],
        ["--color-warning-text", "--color-background"],
        ["--color-surface-warning-text", "--color-surface"],
        ["--color-icon-active", "--color-background"],
        ["--color-navigation-active-text", "--color-navigation-active"],
        ["--color-navigation-text", "--color-navigation"],
      ];
      for (const [ink, background] of requiredPairs)
        assert.ok(contrastRatio(tokens[ink], tokens[background]) >= 4.5, `${id}/${mode}: ${ink} on ${background}`);
    }
  }
  assert.deepEqual(consoleThemes.snes.palette, ["#292735", "#454152", "#8875B5", "#E2DDE8"]);
  assert.deepEqual(consoleThemes.playstation.palette, ["#23262D", "#414650", "#7296BA", "#D5D4CF"]);
  assert.deepEqual(consoleThemes.gameboy.palette, ["#303832", "#879B69", "#B6C28B", "#F1E8CA"]);
  assert.deepEqual(consoleThemes["gameboy-color"].palette, ["#29243D", "#77649E", "#BED68A", "#F0EDE4"]);
  assert.deepEqual(consoleThemes.megadrive.palette, ["#191C23", "#303B4C", "#BC4C45", "#E4E0D8"]);
});

test("Arcade Moderno preserva a paleta oficial e contraste do texto", () => {
  for (const mode of ["light", "dark"]) {
    const tokens = modernThemeTokens(mode);
    assert.equal(tokens["--color-background"], mode === "light" ? "#F5F5F5" : "#141414");
    for (const [text, background] of [
      ["--color-text", "--color-background"], ["--color-text-muted", "--color-surface"],
      ["--color-primary-contrast", "--color-primary"], ["--color-success", "--color-success-surface"],
    ]) assert.ok(contrastRatio(tokens[text], tokens[background]) >= 4.5, mode + " " + text);
  }
});
