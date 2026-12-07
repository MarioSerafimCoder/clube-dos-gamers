import type { CatalogImage, CatalogVideo } from "./catalog-cache";

export function horizontalImages(images: CatalogImage[]) {
  return images.filter(i => i.width >= 640 && i.height >= 320 && i.width / i.height >= 1.25 && i.width / i.height <= 2.5)
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "artwork" ? -1 : 1) ||
      Math.abs(a.width / a.height - 16 / 9) - Math.abs(b.width / b.height - 16 / 9) || b.width - a.width);
}
export function videoKind(name: string): CatalogVideo["kind"] {
  return /\b(gameplay|walkthrough|longplay|playthrough)\b/i.test(name) ? "gameplay"
    : /\b(trailer|teaser|commercial)\b/i.test(name) ? "trailer" : "video";
}
const words = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const platformAliases: Record<number, string[]> = {
  4: ["n64", "nintendo 64"], 6: ["pc", "dos", "windows"], 7: ["ps1", "psx", "playstation"],
  8: ["ps2", "playstation 2"], 11: ["xbox"], 18: ["nes", "famicom"],
  19: ["snes", "super nintendo", "super famicom"], 21: ["gamecube"], 22: ["game boy color", "gbc"],
  23: ["dreamcast"], 24: ["gba", "game boy advance"], 29: ["mega drive", "megadrive", "genesis"],
  32: ["saturn"], 33: ["game boy", "gameboy"], 52: ["arcade", "mame"], 64: ["master system"], 80: ["neo geo", "neogeo"],
  15: ["c64", "commodore 64", "commodore"], 16: ["amiga"], 25: ["amstrad cpc", "amstrad"], 26: ["zx spectrum", "spectrum"], 63: ["atari st", "atari ste"], 13: ["dos", "ms dos"],
};
export type MediaIdentity = { title: string; year?: number; platforms: string[]; platformIds: number[] };
export const videoSearchTerm = (g: MediaIdentity) => {
  const hardware = g.platformIds.find(id => id !== 6 && platformAliases[id]);
  const platform = hardware ? ([15, 25, 26, 63].includes(hardware) ? platformAliases[hardware][0] : g.platforms[g.platformIds.indexOf(hardware)] ?? platformAliases[hardware][0]) : g.platforms[0];
  return [g.title, g.year, platform, "gameplay"].filter(Boolean).join(" ");
};
// Conservative matching: all identity signals must occur in the title. Unknown editions stay absent.
export function relevantVideo(g: MediaIdentity, title: string) {
  const candidate = " " + words(title) + " ";
  const original = words(g.title);
  if (!candidate.includes(" " + original + " ") || !g.year || !candidate.includes(String(g.year))) return false;
  if (/\b(remake|remaster(?:ed)?|mod|review|analysis|retrospective|fanmade|hack|comparison|versus)\b/.test(candidate) &&
      !/\b(remake|remaster(?:ed)?|mod)\b/.test(original)) return false;
  const suffix = candidate.split(" " + original + " ")[1] ?? "";
  if (/^\s*(?:[2-9]|ii|iii|iv|vi|vii|viii|ix)\b/.test(suffix)) return false;
  const aliases = g.platformIds.flatMap(id => platformAliases[id] ?? []);
  const platforms = [...aliases, ...g.platforms.map(words)];
  // An extra subtitle immediately after the game name identifies another edition/game.
  // Only release/platform metadata or a video descriptor may follow the exact title.
  const continuation = suffix.trimStart();
  const markers = [String(g.year), ...platforms, "sega", "nintendo", "gameplay", "walkthrough", "longplay", "playthrough", "trailer", "teaser", "commercial", "full game"];
  if (continuation && !markers.some(marker => continuation === marker || continuation.startsWith(marker + " "))) return false;
  return platforms.some(p => candidate.includes(" " + p + " ")) && videoKind(title) !== "video";
}
