import { z } from "zod";
import { affinityLabel, measureAffinity, type AffinityResult, type AffinitySignals } from "../shared/affinity";
import { body, fail, me, router, stmt, type C } from "./core";

export const affinity = router();
type SharedProfile = { id: string; profile: string; enabled: number };
type Preferences = { favoriteGame?: string; games?: string[]; favoriteConsole?: string; genres?: string[] };
function preferences(value: string): Preferences {
  try { return JSON.parse(value) as Preferences; } catch { return {}; }
}

async function profileSignals(c: C, row: SharedProfile): Promise<AffinitySignals> {
  const prefs = preferences(row.profile);
  const [favorites, attempts, ratings, cycles] = await c.env.DB.batch([
    stmt(c, `SELECT g.title,g.platform,g.genre FROM personal_games p
      JOIN game_sources s ON s.provider=p.provider AND s.external_id=p.external_id JOIN games g ON g.id=s.game
      WHERE p.member=? AND p.favorite=1 ORDER BY p.updated DESC LIMIT 25`, row.id),
    stmt(c, `SELECT title FROM (
      SELECT g.title FROM progress p JOIN cycles c ON c.id=p.cycle JOIN games g ON g.id=c.game
        WHERE p.member=?1 AND p.status IN ('tried','finished')
      UNION SELECT g.title FROM game_experiences e JOIN game_sources s ON s.provider=e.provider AND s.external_id=e.external_id
        JOIN games g ON g.id=s.game WHERE e.member=?1
      UNION SELECT j.title FROM journal_sessions j WHERE j.owner=?1 AND j.duration IS NOT NULL
        AND j.status IN ('playing','played','finished','replaying')
    ) ORDER BY title LIMIT 60`, row.id),
    stmt(c, `SELECT game,score FROM (
      SELECT coalesce('club:'||s.game,'igdb:'||r.external_id) game,r.score,r.updated
        FROM game_ratings r LEFT JOIN game_sources s ON s.provider=r.provider AND s.external_id=r.external_id
        WHERE r.member=?1 AND r.provider='igdb'
      UNION ALL SELECT 'club:'||c.game,r.score,0 FROM ratings r JOIN cycles c ON c.id=r.cycle WHERE r.member=?1
    ) ORDER BY updated ASC LIMIT 60`, row.id),
    stmt(c, `SELECT month FROM cycles c JOIN cycle_participation p ON p.cycle=c.id
      WHERE p.member=? AND p.status IN ('playing','tried','finished') ORDER BY month DESC LIMIT 24`, row.id),
  ]);
  const labels = favorites.results as { title: string; platform: string; genre: string }[];
  return {
    games: [...(prefs.games ?? []), prefs.favoriteGame ?? "", ...labels.map((game) => game.title)],
    platforms: [...(prefs.favoriteConsole ?? "").split(/[,;/]/), ...labels.map((game) => game.platform)],
    genres: [...(prefs.genres ?? []), ...labels.map((game) => game.genre)],
    played: (attempts.results as { title: string }[]).map(({ title }) => title),
    ratings: Object.fromEntries((ratings.results as { game: string; score: number }[]).map(({ game, score }) => [game, score])),
    cycles: (cycles.results as { month: string }[]).map(({ month }) => month),
  };
}

affinity.get("/affinity/preferences", async (c) => c.json({
  enabled: (await stmt(c, "SELECT enabled FROM affinity_preferences WHERE member=?", me(c)).first<number>("enabled")) === 1,
}));
affinity.put("/affinity/preferences", async (c) => {
  const { enabled } = await body(c, z.strictObject({ enabled: z.boolean() }));
  await stmt(c, `INSERT INTO affinity_preferences(member,enabled) VALUES(?,?)
    ON CONFLICT(member) DO UPDATE SET enabled=excluded.enabled WHERE enabled<>excluded.enabled`, me(c), +enabled).run();
  return c.json({ enabled });
});
affinity.get("/affinity/:id", async (c) => {
  const target = z.string().min(1).max(80).parse(c.req.param("id"));
  if (target === me(c)) fail(400, "Escolha outro integrante");
  const { results } = await stmt(c, `SELECT m.id,m.profile,coalesce(p.enabled,0) enabled FROM members m
    LEFT JOIN affinity_preferences p ON p.member=m.id WHERE m.status='active' AND m.id IN (?,?)`, me(c), target).all<SharedProfile>();
  if (results.length !== 2 || results.some((row) => !row.enabled)) return c.json({ status: "private" as const });
  const [own, other] = await Promise.all([
    profileSignals(c, results.find((row) => row.id === me(c))!),
    profileSignals(c, results.find((row) => row.id === target)!),
  ]);
  const measurement = measureAffinity(own, other);
  if (measurement.score === null) return c.json({ status: "insufficient" as const });
  const library = (await stmt(c, "SELECT id,title,platform,genre FROM games ORDER BY id DESC LIMIT 80")
    .all<{ id: number; title: string; platform: string; genre: string }>()).results;
  const played = new Set([...own.played, ...other.played, ...own.games, ...other.games].map((label) => affinityLabel(label)));
  const genres = new Set(measurement.genres.map((genre) => affinityLabel(genre)));
  const platforms = new Set(measurement.platforms.map((platform) => affinityLabel(platform, true)));
  const suggestions = library.filter((game) => !played.has(affinityLabel(game.title)) &&
    (genres.has(affinityLabel(game.genre)) || platforms.has(affinityLabel(game.platform, true))))
    .slice(0, 4).map(({ id, title, platform }) => ({ id, title, platform }));
  return c.json({ status: "ready" as const, result: { ...measurement, suggestions } satisfies AffinityResult });
});
