import { badgeCatalog, type Metric } from "../shared/progression";
import { me, stmt, type C } from "./core";

const attemptCtes = `
  activity AS (SELECT kind,subject FROM member_activity WHERE member=?1),
  attempts AS (
    SELECT c.game AS game, p.status='finished' AS finished
      FROM progress p JOIN cycles c ON c.id=p.cycle
      WHERE p.member=?1 AND p.status IN ('tried','finished')
    UNION ALL SELECT c.game,a.kind='cycle.finished' FROM activity a JOIN cycles c ON c.id=a.subject
      WHERE a.kind IN ('cycle.played','cycle.finished')
    UNION ALL SELECT s.game,e.status='finished' FROM game_experiences e
      JOIN game_sources s ON s.provider=e.provider AND s.external_id=e.external_id WHERE e.member=?1
    UNION ALL SELECT s.game,a.kind='catalog.finished' FROM activity a
      JOIN game_sources s ON s.provider='igdb' AND s.external_id=a.subject
      WHERE a.kind IN ('catalog.played','catalog.finished')
  )`;

const playedCount = `(SELECT count(DISTINCT game) FROM attempts)`;
export const playedSql = `WITH ${attemptCtes} SELECT ${playedCount} AS played WHERE EXISTS(SELECT 1 FROM members WHERE id=?1 AND status='active')`;

const factsSql = `WITH ${attemptCtes},
  cycles_seen AS (
    SELECT cycle FROM progress WHERE member=?1 AND status IN ('playing','tried','finished')
  ),
  reviews AS (
    SELECT external_id FROM game_reviews WHERE member=?1 AND provider='igdb'
    UNION SELECT subject FROM activity WHERE kind='catalog.reviewed'
  ),
  voted AS (
    SELECT v.poll FROM votes v JOIN polls p ON p.id=v.poll WHERE v.member=?1 AND p.month IS NULL
    UNION SELECT a.subject FROM activity a JOIN polls p ON p.id=a.subject
      WHERE a.kind='poll.voted' AND p.month IS NULL
  ),
  rated AS (
    SELECT c.game FROM ratings r JOIN cycles c ON c.id=r.cycle WHERE r.member=?1
    UNION SELECT s.game FROM game_ratings r
      JOIN game_sources s ON s.provider=r.provider AND s.external_id=r.external_id WHERE r.member=?1
  )
  SELECT 1 AS registered,
    EXISTS(SELECT 1 FROM members WHERE id=?1 AND avatar IS NOT NULL AND length(trim(json_extract(profile,'$.bio')))>0) AS character,
    ${playedCount} AS played,
    (SELECT count(DISTINCT game) FROM attempts WHERE finished) AS finished,
    (SELECT count(*) FROM voted) AS votes,
    (SELECT count(*) FROM reviews r JOIN game_sources s ON s.provider='igdb' AND s.external_id=r.external_id) AS reviews,
    (SELECT count(*) FROM cycles_seen) AS cycles,
    (SELECT count(DISTINCT lower(trim(g.platform))) FROM games g JOIN attempts a ON a.game=g.id WHERE trim(g.platform)<>'') AS platforms,
    (SELECT count(DISTINCT lower(trim(g.genre))) FROM games g JOIN attempts a ON a.game=g.id WHERE trim(g.genre)<>'') AS genres,
    (SELECT count(*) FROM rated) AS ratings,
    (SELECT count(DISTINCT c.meeting) FROM contributions c WHERE c.member=?1 AND
      (c.validator IS NOT NULL OR EXISTS(SELECT 1 FROM xp_events e WHERE e.member=?1
        AND e.kind='contribute' AND e.ref=CAST(c.meeting AS TEXT)))) AS meetings`;

type Earned = { code: string; earned: number; xp: number };
export async function progressFacts(c: C, includeFeatured = true) {
  const [facts, earned, featured] = await c.env.DB.batch([
    stmt(c, factsSql, me(c)),
    stmt(c, "SELECT code,earned,xp FROM badges WHERE member=?", me(c)),
    ...(includeFeatured ? [stmt(c, "SELECT code FROM featured_badges WHERE member=? ORDER BY slot", me(c))] : []),
  ]);
  return {
    metrics: facts.results[0] as Record<Metric, number>,
    earned: new Map((earned.results as Earned[]).map((entry) => [entry.code, entry])),
    pinned: ((featured?.results ?? []) as { code: string }[]).map((entry) => String(entry.code)),
  };
}

export async function reconcileBadges(c: C, lease: number) {
  const facts = await progressFacts(c, false);
  const newAwards = badgeCatalog.filter((badge) =>
    facts.metrics[badge.metric] >= badge.target && (badge.metric === "character"
      ? !facts.earned.has(badge.code) : (facts.earned.get(badge.code)?.xp ?? 0) === 0),
  );
  if (!newAwards.length) return [];
  const awards = JSON.stringify(newAwards.map(({ code, title, xp }) => ({ code, title, xp })));
  const [, result] = await c.env.DB.batch([
    stmt(c, `INSERT INTO achievements(code,title)
      SELECT json_extract(value,'$.code'),json_extract(value,'$.title') FROM json_each(?)
      WHERE 1 ON CONFLICT(code) DO NOTHING`, awards),
    stmt(c, `INSERT INTO badges(member,code,xp)
      SELECT ?,json_extract(value,'$.code'),json_extract(value,'$.xp') FROM json_each(?)
      WHERE NOT EXISTS(SELECT 1 FROM paused_club_features WHERE feature='journey')
        AND EXISTS(SELECT 1 FROM progression_queue q JOIN members m ON m.id=q.member
          WHERE q.member=? AND q.locked_until=? AND m.status='active')
      ON CONFLICT(member,code) DO UPDATE SET xp=excluded.xp WHERE badges.xp=0
      RETURNING code`, me(c), awards, me(c), lease),
  ]);
  return (result.results as { code: string }[]).map((entry) => String(entry.code));
}
