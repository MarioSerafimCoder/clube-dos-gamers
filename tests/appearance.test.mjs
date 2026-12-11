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
  assert.deepEqual(consoleThemes.snes.palette, ["#201A34", "#35294D", "#643CB0", "#DEDBE6"]);
  assert.deepEqual(consoleThemes.playstation.palette, ["#23262D", "#414650", "#7296BA", "#D5D4CF"]);
  assert.deepEqual(consoleThemes.gameboy.palette, ["#303832", "#879B69", "#B6C28B", "#F1E8CA"]);
  assert.deepEqual(consoleThemes["gameboy-color"].palette, ["#29243D", "#77649E", "#BED68A", "#F0EDE4"]);
  assert.deepEqual(consoleThemes.megadrive.palette, ["#080C19", "#1B3265", "#568BFF", "#FFDB63"]);
});

test("Super Nintendo usa violeta e cinza-lilás nos ícones da navegação", () => {
  const light = consoleThemeTokens("snes", "light");
  assert.equal(light["--color-navigation-text"], "#5E556C");
  assert.equal(light["--color-navigation-active-text"], "#643CB0");
  for (const mode of ["light", "dark"]) {
    const tokens = consoleThemeTokens("snes", mode);
    assert.ok(contrastRatio(tokens["--color-icon"], tokens["--color-navigation"]) >= 4.5);
  }
});

test("Mega Drive usa realce amarelo e ícones claros na navegação escura", () => {
  const tokens = consoleThemeTokens("megadrive", "dark");
  assert.equal(tokens["--color-navigation-active-text"], "#FFDB63");
  assert.equal(tokens["--color-navigation-text"], "#CBD9F4");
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
