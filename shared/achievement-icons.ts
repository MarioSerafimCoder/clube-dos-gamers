import { badgeCatalog } from "./progression";

const spriteSheet30 = [
  "registered-1", "character-1", "reviews-1", "reviews-3", "reviews-5", "reviews-10",
  "reviews-20", "tried", "played-3", "played-5", "played-10", "played-25",
  "played-50", "played-100", "platforms-1", "platforms-2", "platforms-3", "platforms-5",
  "platforms-8", "genres-1", "genres-2", "genres-3", "genres-5", "genres-8",
  "finished", "finished-3", "finished-5", "finished-10", "finished-25", "finished-50",
] as const;
const spriteSheet26 = [
  "finished-100", "ratings-1", "ratings-3", "ratings-5", "ratings-10", "ratings-25",
  "votes-1", "votes-3", "votes-5", "votes-10", "votes-15", "votes-25",
  "votes-50", "cycles-1", "cycles-2", "cycles-3", "cycles-6", "cycles-9",
  "cycles-12", "cycles-18", "cycles-24", "meetings-1", "meetings-3", "meetings-6",
  "meetings-12", "meetings-24",
] as const;

const source = new Map<string, { sheet: string; row: number; column: number }>();
for (const [index, code] of spriteSheet30.entries()) source.set(code, {
  sheet: "sprite-sheet-retro", row: Math.floor(index / 6) + 1, column: index % 6 + 1,
});
for (const [index, code] of spriteSheet26.entries()) source.set(code, {
  sheet: "achievements-31-56", row: Math.floor(index / 6) + 1, column: index % 6 + 1,
});

const badges = new Map(badgeCatalog.map((badge) => [badge.code, badge]));
if (source.size !== 56 || badges.size !== 56 || [...source.keys()].some((code) => !badges.has(code)) ||
    [...badges.keys()].some((code) => !source.has(code))) {
  throw new Error("O manifesto visual deve mapear exatamente os 56 identificadores persistentes do catálogo.");
}

export const achievementIconManifest = Object.freeze(Object.fromEntries(
  [...source].map(([code, original]) => {
    const badge = badges.get(code)!;
    return [code, Object.freeze({
      code,
      path: `/assets/achievements/${code}.png`,
      title: badge.title,
      category: badge.category,
      rarity: badge.rarity,
      xp: badge.xp,
      source: original,
    })];
  }),
));
export type AchievementCode = keyof typeof achievementIconManifest;
export const achievementIcon = (code: string) =>
  achievementIconManifest[code as AchievementCode];
