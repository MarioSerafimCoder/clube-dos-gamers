import { z } from "zod";
import { id } from "../shared/contracts";
import type { Recommendation, RecommendationGroup } from "../shared/recommendations";
import { body, me, router, stmt } from "./core";
import { relatedCatalogGames } from "./catalog";

export const recommendations = router();
const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
const matches = (label: string, values: readonly string[]) => {
  const target = normalize(label);
  return Boolean(target) && values.some((value) => value && (
    target === value || (value.length >= 3 && target.includes(value)) || (target.length >= 3 && value.includes(target))
  ));
};
type Candidate = {
  id: number; externalId: number | null; title: string; platform: string; genre: string; cover: string | null;
  status: string | null; wishlist: number; chosen: number; liked: number; played: number; clubVotes: number; reviews: number; choice: string | null;
};
type ProfilePrefs = { favoriteConsole?: string; favoriteGame?: string; genres?: string[]; games?: string[] };
type Seed = { externalId: number; title: string | null };
const card = (row: Candidate, reason: string): Recommendation => ({
  provider: row.externalId ? "igdb" : "club", game: row.externalId ?? row.id, title: row.title,
  platform: row.platform, cover: row.cover, reason, liked: row.choice === "like",
});

recommendations.get("/recommendations", async (c) => {
  const owner = me(c);
  const [profile, collection, signals, seeds] = await c.env.DB.batch([
    stmt(c, "SELECT profile FROM members WHERE id=?", owner),
    stmt(c, `SELECT g.id,g.title,g.platform,g.genre,s.external_id externalId,json_extract(g.details,'$.cover') cover,
      coalesce(p.status,(SELECT CASE WHEN cp.status='playing' THEN 'playing' END FROM progress cp JOIN cycles ON cycles.id=cp.cycle
        WHERE cycles.game=g.id AND cp.member=?1 ORDER BY cp.cycle DESC LIMIT 1)) status,
      coalesce(p.wishlist=1 OR p.status='want',0) wishlist, EXISTS(SELECT 1 FROM cycles c WHERE c.game=g.id) chosen,
      max(coalesce(p.favorite,0),coalesce(r.score>=4,0)) liked,
      (coalesce(p.status IN ('played','finished','abandoned'),0)
        OR EXISTS(SELECT 1 FROM game_experiences e WHERE e.member=?1 AND e.provider='igdb' AND e.external_id=s.external_id)
        OR EXISTS(SELECT 1 FROM progress k JOIN cycles c ON c.id=k.cycle WHERE c.game=g.id AND k.member=?1 AND k.status IN ('tried','finished'))
        OR EXISTS(SELECT 1 FROM journal_sessions j WHERE j.owner=?1 AND (j.game=g.id OR j.external_id=s.external_id)
          AND j.duration IS NOT NULL AND j.status IN ('played','finished','abandoned'))) played,
      (SELECT count(*) FROM nominations n JOIN votes v ON v.nomination=n.id WHERE n.game=g.id) clubVotes,
      ((SELECT count(*) FROM game_reviews r JOIN members m ON m.id=r.member AND m.status='active'
          WHERE r.provider='igdb' AND r.external_id=s.external_id AND r.member<>?1 AND r.score>=4)
        + (SELECT count(*) FROM journal_sessions j JOIN members m ON m.id=j.owner AND m.status='active'
          WHERE j.shared=1 AND j.owner<>?1 AND (j.game=g.id OR j.external_id=s.external_id) AND j.rating>=4)) reviews,
      coalesce((SELECT choice FROM recommendation_feedback WHERE member=?1 AND provider='igdb' AND game=s.external_id),
        (SELECT choice FROM recommendation_feedback WHERE member=?1 AND provider='club' AND game=g.id)) choice
      FROM games g LEFT JOIN game_sources s ON s.game=g.id AND s.provider='igdb'
      LEFT JOIN personal_games p ON p.member=?1 AND p.provider=CASE WHEN s.external_id IS NULL THEN 'club' ELSE 'igdb' END
        AND p.external_id=coalesce(s.external_id,g.id)
      LEFT JOIN game_ratings r ON r.member=?1 AND r.provider='igdb' AND r.external_id=s.external_id
      ORDER BY liked DESC,g.id DESC LIMIT 120`, owner),
    stmt(c, `SELECT platform,genre FROM journal_sessions WHERE owner=? AND duration IS NOT NULL
      AND (rating>=4 OR status='finished') ORDER BY started DESC LIMIT 12`, owner),
    stmt(c, `SELECT p.external_id externalId,g.title FROM personal_games p
      LEFT JOIN game_sources s ON s.provider='igdb' AND s.external_id=p.external_id LEFT JOIN games g ON g.id=s.game
      LEFT JOIN game_ratings r ON r.member=p.member AND r.provider=p.provider AND r.external_id=p.external_id
      WHERE p.member=? AND p.provider='igdb' AND (p.favorite=1 OR r.score>=4)
      ORDER BY p.favorite DESC,p.updated DESC LIMIT 1`, owner),
  ]);
  let prefs: ProfilePrefs = {};
  try { prefs = JSON.parse(String((profile.results[0] as { profile?: string } | undefined)?.profile ?? "{}")); } catch {}
  const rows = collection.results as Candidate[];
  const history = signals.results as { platform: string; genre: string }[];
  const liked = rows.filter((row) => row.liked || row.choice === "like" ||
    [...(prefs.games ?? []), prefs.favoriteGame ?? ""].some((title) => normalize(title) === normalize(row.title)));
  const platforms = [...(prefs.favoriteConsole ?? "").split(/[,;/]/), ...liked.map((row) => row.platform), ...history.map((row) => row.platform)].map(normalize);
  const genres = [...(prefs.genres ?? []), ...liked.map((row) => row.genre), ...history.map((row) => row.genre)].map(normalize);
  const available = rows.filter((row) => !row.played && !row.liked && row.choice !== "hide" && row.status !== "playing" && row.status !== "paused");
  const affinity = (row: Candidate) => Number(matches(row.platform, platforms)) * 3 + Number(matches(row.genre, genres)) * 4;
  const picked = new Set<string>();
  const groups: RecommendationGroup[] = [];
  const add = (title: string, entries: Recommendation[]) => {
    const seenPlatforms = new Map<string, number>();
    const items: Recommendation[] = [];
    for (const entry of entries) {
      const key = entry.provider + ":" + entry.game;
      const platform = normalize(entry.platform);
      if (picked.has(key) || (platform && (seenPlatforms.get(platform) ?? 0) >= 3)) continue;
      picked.add(key);
      seenPlatforms.set(platform, (seenPlatforms.get(platform) ?? 0) + 1);
      items.push(entry);
      if (items.length === 6) break;
    }
    if (items.length) groups.push({ title, items });
  };
  add("Salvos para indicar", rows.filter((row) => row.wishlist && !row.chosen && row.choice !== "hide" && !row.played)
    .map((row) => card(row, "Está no seu Quero jogar e ainda não foi escolhido pelo clube.")));
  add("Candidatos para o próximo mês", rows.filter((row) => !row.chosen && row.choice !== "hide" && !row.played && row.reviews > 0)
    .sort((a, b) => b.reviews - a.reviews || b.clubVotes - a.clubVotes)
    .map((row) => card(row, "Ainda não foi escolhido e recebeu avaliações positivas compartilhadas no clube.")));
  add("Continue de onde parou", rows.filter((row) => row.choice !== "hide" && (row.status === "playing" || row.status === "paused"))
    .map((row) => card(row, row.status === "paused" ? "Você pausou este jogo." : "Você marcou este jogo como em andamento.")));
  const seed = seeds.results[0] as Seed | undefined;
  if (seed && c.req.query("related") === "1") {
    const details = await relatedCatalogGames(c, seed.externalId).catch(() => null);
    if (details?.similar.length) {
      const { results } = await stmt(c, `SELECT external_id id FROM game_experiences WHERE member=?1 AND provider='igdb'
        UNION SELECT external_id FROM personal_games WHERE member=?1 AND provider='igdb' AND status IN ('finished','played','abandoned')
        UNION SELECT game FROM recommendation_feedback WHERE member=?1 AND provider='igdb' AND choice<>'like'`, owner).all<{ id: number }>();
      const excluded = new Set(results.map((row) => row.id));
      add("Porque você gostou de " + details.title, details.similar.filter((game) => !excluded.has(game.id))
        .map((game) => ({ provider: "igdb", game: game.id, title: game.title, platform: game.platforms[0] ?? "", cover: game.cover, reason: "Jogo semelhante segundo a IGDB." })));
    }
  }
  add("Recomendado para você", available.filter((row) => affinity(row) > 0).sort((a, b) => affinity(b) - affinity(a) || b.reviews - a.reviews)
    .map((row) => card(row, matches(row.genre, genres) ? "Combina com os gêneros que você costuma jogar." : "Disponível em um dos seus consoles preferidos.")));
  add("Seus amigos recomendam", available.filter((row) => row.reviews > 0).sort((a, b) => b.reviews - a.reviews)
    .map((row) => card(row, "Recebeu boas notas em registros compartilhados do clube.")));
  add("Populares no clube", available.filter((row) => row.clubVotes > 0).sort((a, b) => b.clubVotes - a.clubVotes)
    .map((row) => card(row, "Recebeu votos de integrantes do clube.")));
  add("Jogue algo diferente", available.map((row) => card(row, affinity(row) === 0 ? "Explore outro jogo do acervo do clube." : "Um jogo do acervo que combina com suas preferências.")));
  return c.json({ groups, hasRelated: Boolean(seed) });
});
recommendations.put("/recommendations/feedback", async (c) => {
  const feedback = await body(c, z.strictObject({ provider: z.enum(["club", "igdb"]), game: id, choice: z.enum(["like", "hide"]).nullable() }));
  if (feedback.choice === null) {
    await stmt(c, "DELETE FROM recommendation_feedback WHERE member=? AND provider=? AND game=?", me(c), feedback.provider, feedback.game).run();
  } else {
    await stmt(c, `INSERT INTO recommendation_feedback(member,provider,game,choice) VALUES(?,?,?,?)
      ON CONFLICT(member,provider,game) DO UPDATE SET choice=excluded.choice,updated=unixepoch()
      WHERE recommendation_feedback.choice<>excluded.choice`, me(c), feedback.provider, feedback.game, feedback.choice).run();
  }
  return c.json({ ok: true });
});
