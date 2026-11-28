import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { appearanceSchema, defaultAppearance, themes } from "../shared/appearance.ts";

function luminance(hex) {
  const words = hex.match(/../g).map((value) => Number.parseInt(value, 16) / 255);
  const color = words.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return color[0] * 0.2126 + color[1] * 0.7152 + color[2] * 0.0722;
}
test("Os cinco temas preservam contraste mínimo de texto e sons começam desligados", async () => {
  const base = await readFile("src/style.css", "utf8");
  const options = await readFile("src/experience.css", "utf8");
  assert.equal(defaultAppearance.sound, false);
  assert.equal(defaultAppearance.haptic, false);
  assert.equal(appearanceSchema.safeParse({ ...defaultAppearance, theme: "unknown" }).success, false);
  for (const id of Object.keys(themes)) {
    const content = id === "retro" ? base.match(/:root\s*\{([^}]+)}/)[1] :
      options.split(':root[data-theme="' + id + '"] {')[1].split("}")[0];
    const value = (name) => luminance(content.match(new RegExp("--" + name + ": #([0-9a-f]{6})"))[1]);
    for (const background of ["bg", "surface"]) {
      for (const ink of ["text", "muted"]) {
        const l = [value(background), value(ink)].sort((a, b) => b - a);
        assert.ok((l[0] + 0.05) / (l[1] + 0.05) >= 4.5, id + " " + ink + "/" + background);
      }
    }
  }
});
