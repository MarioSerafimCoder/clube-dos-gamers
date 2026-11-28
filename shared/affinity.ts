export type AffinitySignals = {
  games: string[]; platforms: string[]; genres: string[]; played: string[];
  ratings: Record<string, number>; cycles: string[];
};

const folded = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();
const platformAliases: Record<string, string> = {
  snes: "super nintendo", "super nintendo entertainment system": "super nintendo",
  genesis: "mega drive", "sega genesis": "mega drive", ps1: "playstation",
  "playstation 1": "playstation", ps2: "playstation 2", n64: "nintendo 64",
};
export function affinityLabel(value: string, platform = false) {
  const label = folded(value);
  return platform ? platformAliases[label] ?? label : label;
}
function compare(a: string[], b: string[], platform = false) {
  const left = new Map(a.map((name) => [affinityLabel(name, platform), name]).filter(([key]) => Boolean(key)) as [string, string][]);
  const right = new Set(b.map((name) => affinityLabel(name, platform)).filter(Boolean));
  const union = new Set([...left.keys(), ...right]);
  const shared = [...left].filter(([key]) => right.has(key)).map(([, value]) => value);
  return { shared, value: left.size && right.size ? shared.length / union.size : null };
}
export function measureAffinity(a: AffinitySignals, b: AffinitySignals) {
  const games = compare(a.games, b.games);
  const platforms = compare(a.platforms, b.platforms, true);
  const genres = compare(a.genres, b.genres);
  const played = compare(a.played, b.played);
  const cycles = compare(a.cycles, b.cycles);
  const rated = Object.keys(a.ratings).filter((id) => Object.hasOwn(b.ratings, id));
  const ratingAgreement = rated.length >= 2 ? rated.reduce((sum, key) => sum + (1 - Math.abs(a.ratings[key] - b.ratings[key]) / 4), 0) / rated.length : null;
  const signals = [
    { ratio: games.value, weight: 4 }, { ratio: platforms.value, weight: 2 }, { ratio: genres.value, weight: 2 },
    { ratio: played.value, weight: 3 }, { ratio: ratingAgreement, weight: 3 }, { ratio: cycles.value, weight: 1 },
  ];
  const measured = signals.filter(({ ratio }) => ratio !== null);
  const sum = measured.reduce((value, item) => value + item.weight, 0);
  return {
    score: measured.length >= 2 ? Math.round(measured.reduce((value, item) => value + item.weight * (item.ratio ?? 0), 0) * 100 / sum) : null,
    games: games.shared, platforms: platforms.shared, genres: genres.shared, sharedPlayed: played.shared,
    sharedCycles: cycles.shared.length, ratedTogether: rated.length,
  };
}
export type AffinityResult = ReturnType<typeof measureAffinity> & {
  suggestions: { id: number; title: string; platform: string }[];
};
