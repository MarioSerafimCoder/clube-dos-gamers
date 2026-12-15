import { z } from "zod";
import { badgeCatalog, playerLevel, playerLevels, type BadgeProgress, type Metric, type PlayerProgress, type ProfileProgress } from "../shared/progression";
import { type C, admin, body, fail, me, router, stmt } from "./core";
import { disabledFeatures } from "./governance";
import { legacyChallengeXp } from "../shared/progression";
import { earnedBadges, earnedBadgeQuery, type EarnedBadgeRow } from "./achievements";

export const progression = router();
progression.get("/admin/progression-queue", async (c) => {
  admin(c);
  const [counts, failed] = await c.env.DB.batch([
    stmt(c, `SELECT count(*) pending,sum(failed) failed FROM progression_queue`),
    stmt(c, `SELECT member,attempts,updated FROM progression_queue WHERE failed=1 ORDER BY updated DESC LIMIT 20`),
  ]);
  return c.json({ counts: counts.results[0], failed: failed.results });
});

progression.post("/admin/progression-queue/:member/retry", async (c) => {
  admin(c);
  const result = await stmt(c, `UPDATE progression_queue SET failed=0,attempts=0,available=0,locked_until=0,updated=unixepoch()
    WHERE member=? RETURNING member`, c.req.param("member")).first();
  if (!result) fail(404, "Operação pendente ausente");
  return c.json({ retried: true });
});

const factsSql = `WITH
  activity AS (SELECT kind,subject FROM member_activity WHERE member=?1),
  cycles_seen AS (
    SELECT cycle FROM progress WHERE member=?1 AND status IN ('playing','tried','finished')
  ),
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
    (SELECT count(DISTINCT game) FROM attempts) AS played,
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
async function progressFacts(c: C) {
  const [facts, earned, featured] = await c.env.DB.batch([
    stmt(c, factsSql, me(c)),
    stmt(c, "SELECT code,earned,xp FROM badges WHERE member=?", me(c)),
    stmt(c, "SELECT code FROM featured_badges WHERE member=? ORDER BY slot", me(c)),
  ]);
  return {
    metrics: facts.results[0] as Record<Metric, number>,
    earned: new Map((earned.results as Earned[]).map((entry) => [entry.code, entry])),
    pinned: (featured.results as { code: string }[]).map((entry) => String(entry.code)),
  };
}

export async function reconcileBadges(c: C) {
  if (await stmt(c, "SELECT 1 FROM paused_club_features WHERE feature='journey'").first()) return [];
  const facts = await progressFacts(c);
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
      WHERE NOT EXISTS(SELECT 1 FROM paused_club_features WHERE feature='journey') ON CONFLICT(member,code) DO UPDATE SET xp=excluded.xp WHERE badges.xp=0
      RETURNING code`, me(c), awards),
  ]);
  return (result.results as { code: string }[]).map((entry) => String(entry.code));
}

export async function playerXp(c: C, memberId = me(c)) {
  const total = await stmt(c, "SELECT xp FROM xp_totals WHERE member=?", memberId).first<number>("xp");
  return total ?? 0;
}

const xpEventTitle = `CASE WHEN e.kind='vote' AND EXISTS(
  SELECT 1 FROM polls WHERE id=CAST(e.ref AS INTEGER) AND month IS NOT NULL
) THEN 'Voto mensal histórico' ELSE r.title END`;

progression.get("/progression/xp", async (c) => {
  const [rules, today, history, total] = await c.env.DB.batch([
    stmt(c, "SELECT kind,title,base,scope,quota,cap,decay FROM xp_rules ORDER BY kind"),
    stmt(c, "SELECT quota,count(*) count,sum(xp) xp FROM xp_events WHERE member=? AND period=date('now','-3 hours') GROUP BY quota", me(c)),
    stmt(c, `SELECT ${xpEventTitle} title,e.earned,e.xp FROM xp_events e JOIN xp_rules r ON r.kind=e.kind WHERE e.member=?1
      UNION ALL SELECT 'Correção · '||r.title,a.created,a.delta FROM attendance_adjustments a JOIN xp_events e ON e.id=a.event JOIN xp_rules r ON r.kind=e.kind WHERE e.member=?1 ORDER BY earned DESC LIMIT 12`, me(c)),
    stmt(c, "SELECT xp FROM xp_totals WHERE member=?", me(c)),
  ]);
  const level = playerLevel(Number((total.results[0] as { xp: number }).xp)).level;
  const rewardRules = (rules.results as { base: number; decay: number }[]).map((row) => ({
    ...row, effective: Math.max(1, Math.round(row.base * (1 - row.decay * ((level - 1) / 99)))),
  }));
  return c.json({ rules: rewardRules, today: today.results, history: history.results });
});

progression.post("/progression/active", async (c) => {
  await body(c, z.strictObject({}));
  const member = me(c);
  const [, earned] = await c.env.DB.batch([
    stmt(c, `INSERT INTO xp_award(member,kind,ref)
      SELECT ?1,'active',date('now','-3 hours')
      WHERE EXISTS(SELECT 1 FROM xp_events WHERE member=?1 AND kind='visit'
        AND ref=date('now','-3 hours') AND earned<=unixepoch()-120)`, member),
    stmt(c, "SELECT xp FROM xp_events WHERE member=? AND kind='active' AND ref=date('now','-3 hours')", member),
  ]);
  return c.json({ counted: earned.results.length !== 0 });
});

progression.get("/progression/summary", async (c) => {
  const xp = await playerXp(c);
  const level = playerLevel(xp);
  return c.json({ level: level.level, title: level.title, xp, pending: 0 });
});

progression.get("/members/:id/progress-summary", async (c) => {
  const memberId = c.req.param("id");
  if ((await disabledFeatures(c)).includes("journey")) {
    const player = await stmt(c, `SELECT mc.number,mc.joined FROM members m
      LEFT JOIN member_credentials mc ON mc.member=m.id WHERE m.id=? AND m.status='active'`, memberId)
      .first<{ number: number | null; joined: number | null }>();
    if (!player) fail(404, "Integrante ausente");
    const credential = player.number !== null && player.joined !== null ? { number: player.number, joined: player.joined } : null;
    return c.json({ paused: true, credential, level: 1, title: "", xp: 0, played: 0, badgeCodes: [], badgeCount: 0 });
  }
  const [identity, facts, unlocked] = await c.env.DB.batch([
    stmt(c, `SELECT mc.number,mc.joined,coalesce(x.xp,0) xp FROM members m
      LEFT JOIN member_credentials mc ON mc.member=m.id LEFT JOIN xp_totals x ON x.member=m.id
      WHERE m.id=? AND m.status='active'`, memberId),
    stmt(c, factsSql, memberId),
    earnedBadgeQuery(c, memberId),
  ]);
  const member = identity.results[0] as { number: number | null; joined: number | null; xp: number } | undefined;
  if (!member) fail(404, "Integrante ausente");
  const xpTotal = member.xp;
  const level = playerLevel(xpTotal);
  const badges = earnedBadges(unlocked.results as EarnedBadgeRow[]);
  const summary: ProfileProgress = {
    level: level.level,
    title: level.title,
    xp: xpTotal,
    played: Number((facts.results[0] as { played?: number } | undefined)?.played ?? 0),
    credential: member.number !== null && member.joined !== null ? { number: member.number, joined: member.joined } : null,
    badgeCodes: badges.slice(0, 5).map(({ code }) => code),
    badgeCount: badges.length,
  };
  return c.json(summary);
});

progression.get("/progression", async (c) => {
  const { metrics, earned, pinned } = await progressFacts(c);
  const [xp, recent] = await Promise.all([
    playerXp(c),
    stmt(c, `SELECT title,earned,xp FROM mission_rewards WHERE member=?1
      UNION ALL SELECT c.title,r.earned,?2 xp FROM challenge_rewards r JOIN challenges c ON c.id=r.challenge
        WHERE r.member=?1 UNION ALL SELECT ${xpEventTitle},e.earned,e.xp FROM xp_events e JOIN xp_rules r ON r.kind=e.kind WHERE e.member=?1
      UNION ALL SELECT 'Correção · '||r.title,a.created,a.delta FROM attendance_adjustments a JOIN xp_events e ON e.id=a.event JOIN xp_rules r ON r.kind=e.kind WHERE e.member=?1 ORDER BY earned DESC LIMIT 15`, me(c), legacyChallengeXp).all<PlayerProgress["rewards"][number]>(),
  ]);
  const level = playerLevel(xp);
  const badges: BadgeProgress[] = badgeCatalog.flatMap(({ metric, secret, ...badge }) => {
    const unlock = earned.get(badge.code);
    if (secret && !unlock) return [];
    return [{ ...badge, xp: unlock?.xp ?? badge.xp, progress: unlock ? badge.target : Math.min(metrics[metric], badge.target), earned: unlock?.earned ?? null }];
  });
  return c.json<PlayerProgress>({
    xp, level, nextLevel: playerLevels[level.level] ?? null, badges, pinned, rewards: recent.results,
  });
});

progression.post("/progression/sync", async (c) => {
  const unlocked = await reconcileBadges(c);
  return c.json({ unlocked, missions: [] });
});

progression.put("/progression/featured", async (c) => {
  const { codes } = await body(c, z.strictObject({
    codes: z.array(z.string().max(40)).max(3).refine((items) => new Set(items).size === items.length),
  }));
  const list = JSON.stringify(codes);
  const [verify, remove, add] = await c.env.DB.batch<{ owned: number }>([
    stmt(c, "SELECT count(*) AS owned FROM badges WHERE member=? AND code IN (SELECT value FROM json_each(?))", me(c), list),
    stmt(c, `DELETE FROM featured_badges WHERE member=?1 AND
      (SELECT count(*) FROM badges WHERE member=?1 AND code IN (SELECT value FROM json_each(?2)))=json_array_length(?2)`, me(c), list),
    stmt(c, `INSERT INTO featured_badges(member,code,slot)
      SELECT ?1,value,key FROM json_each(?2) WHERE
      (SELECT count(*) FROM badges WHERE member=?1 AND code IN (SELECT value FROM json_each(?2)))=json_array_length(?2)`, me(c), list),
  ]);
  if (verify.results[0]?.owned !== codes.length) fail(409, "Escolha somente conquistas que você já desbloqueou");
  return c.json({ codes, changes: remove.meta.changes + add.meta.changes });
});

progression.get("/members/:id/featured", async (c) => {
  const { results } = await stmt(c, `SELECT f.code,a.title FROM featured_badges f JOIN
    achievements a ON a.code=f.code JOIN members m ON m.id=f.member
    WHERE m.status='active' AND f.member=? ORDER BY f.slot`, c.req.param("id")).all<{ code: string; title: string }>();
  return c.json(results);
});

progression.get("/progression/cosmetics", (c) => c.json({ error: "Os acessórios de personagem foram descontinuados" }, 410));
