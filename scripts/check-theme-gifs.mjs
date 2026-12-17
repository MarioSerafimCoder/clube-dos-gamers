import { readFileSync } from "node:fs";
import { join } from "node:path";

const groups = {
  modern: ["arcade-logo-light", "arcade-logo-dark", "arcade-neon", "arcade-create"],
  gameboy: ["gb-logo", "gb-led", "gb-cursor", "gb-landscape"],
  "gameboy-color": ["gbc-color", "gbc-led", "gbc-reflex", "gbc-water"],
  playstation: ["ps-disc", "ps-crt", "ps-blue"],
  megadrive: ["md-chrome", "md-gold", "md-led"],
  snes: ["snes-buttons", "snes-coins", "snes-selection"],
};
const css = readFileSync("src/theme-gifs.css", "utf8");
const app = readFileSync("src/main.tsx", "utf8");
if (!app.includes('import "./theme-gifs.css"')) throw Error("Missing theme GIF stylesheet import");

function frameCount(b) {
  if (!/^GIF8[79]a$/.test(b.subarray(0,6).toString("ascii"))) throw Error("Invalid GIF header");
  let i = 13 + ((b[10] & 128) ? 3 * 2 ** ((b[10] & 7) + 1) : 0), count = 0;
  function skipBlocks() {
    while (i < b.length) { const n = b[i++]; if (!n) return; i += n; }
    throw Error("Truncated GIF blocks");
  }
  while (i < b.length) {
    const tag = b[i++];
    if (tag === 0x3b) return count;
    if (tag === 0x21) { i++; skipBlocks(); continue; }
    if (tag !== 0x2c || i + 9 > b.length) throw Error("Invalid GIF image block");
    const flags = b[i + 8]; i += 9;
    if (flags & 128) i += 3 * 2 ** ((flags & 7) + 1);
    i++; skipBlocks(); count++;
  }
  throw Error("Missing GIF trailer");
}
const gifs = Object.values(groups).flat();
for (const name of gifs) {
  const path = join("public", "design", "console", "motion", name + ".gif");
  if (!css.includes("/design/console/motion/" + name + ".gif")) throw Error("Missing CSS reference: " + name);
  const frames = frameCount(readFileSync(path));
  if (frames < 2) throw Error("Not animated: " + name);
  console.log(name + ": " + frames + " frames");
}
console.log(`All ${gifs.length} theme GIFs validated.`);
