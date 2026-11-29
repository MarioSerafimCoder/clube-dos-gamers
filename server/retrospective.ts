import { z } from "zod";
import { challengeXp } from "../shared/challenges";
import { playerLevel } from "../shared/progression";
import type { Retrospective } from "../shared/retrospective";
import { fail, me, router, stmt } from "./core";

export const retrospective = router();
const params = z.object({
  year: z.coerce.number().int().min(1970).max(2100),
  month: z.coerce.number().int().min(1).max(12).optional(),
  scope: z.enum(["mine", "club"]).default("mine"),
});
retrospective.get("/retrospective", async (c) => {
  const { year, month, scope } = params.parse(c.req.query());
  const start = Date.UTC(year, (month ?? 1) - 1, 1, 3) / 1000;
  const end = Date.UTC(year, month ?? 12, 1, 3) / 1000;
  if (start > Date.now() / 1000) fail(400, "Este período ainda não começou");
  const owner = scope === "mine" ? me(c) : null;
  const journal = `FROM journal_sessions j JOIN members m ON m.id=j.owner
    WHERE j.started>=?1 AND j.started<?2 AND j.duration IS NOT NULL
      AND ((?3 IS NULL AND j.shared=1 AND m.status='active') OR j.owner=?3)`;
  const aggregate = `SELECT count(*) sessionCount, coalesce(sum(j.duration),0) seconds,
    count(DISTINCT CASE WHEN j.status IN ('playing','played','finished','replaying')
      THEN coalesce('club:'||j.game,'igdb:'||j.external_id,lower(j.title)) END) gamesPlayed,
    count(DISTINCT CASE WHEN j.status='finished'
      THEN coalesce('club:'||j.game,'igdb:'||j.external_id,lower(j.title)) END) gamesFinished
    ${journal}`;
  const [totals, participation, platforms, genres, titles, rated, personal] = await c.env.DB.batch([
    stmt(c, aggregate, start, end, owner),
    stmt(c, `SELECT
      (SELECT count(*) FROM member_activity a WHERE a.kind='poll.voted'
        AND a.occurred>=?1 AND a.occurred<?2 AND (?3 IS NULL OR a.member=?3)) votes,
      (SELECT count(*) FROM attendance a JOIN meetings m ON m.id=a.meeting WHERE a.status='yes'
        AND m.starts>=?1 AND m.starts<?2 AND m.starts<unixepoch() AND (?3 IS NULL OR a.member=?3)) encounters,
      (SELECT count(*) FROM posts WHERE created>=?1 AND created<?2 AND (?3 IS NULL OR author=?3)) posts`, start, end, owner),
    ...["platform", "genre"].map((field) => stmt(c, `SELECT j.${field} name,count(*) count ${journal}
       AND j.${field}<>'' GROUP BY lower(j.${field}) ORDER BY count DESC,name LIMIT 5`, start, end, owner)),
    stmt(c, `SELECT j.title,max(j.status='finished') finished ${journal}
      AND j.status IN ('playing','played','finished','replaying') GROUP BY lower(j.title)
      ORDER BY finished DESC,max(j.started) DESC LIMIT 16`, start, end, owner),
    stmt(c, `SELECT j.title,round(avg(j.rating),1) score ${journal}
      AND j.rating IS NOT NULL GROUP BY lower(j.title) ORDER BY score DESC,count(*) DESC,j.title LIMIT 1`, start, end, owner),
    ...(owner ? [stmt(c, `SELECT
      (SELECT count(*) FROM badges WHERE member=?3 AND earned>=?1 AND earned<?2) badges,
      (SELECT count(*) FROM mission_rewards WHERE member=?3 AND earned>=?1 AND earned<?2) missions,
      (SELECT count(*) FROM challenge_reports WHERE member=?3 AND progress=100 AND updated>=?1 AND updated<?2) challenges,
      (SELECT coalesce(sum(xp),0) FROM badges WHERE member=?3 AND earned<?2) +
      (SELECT coalesce(sum(xp),0) FROM mission_rewards WHERE member=?3 AND earned<?2) +
      (SELECT count(*)*?4 FROM challenge_rewards WHERE member=?3 AND earned<?2) xp`, start, end, owner, challengeXp),
      stmt(c, `SELECT code,earned FROM badges WHERE member=?3 AND earned>=?1 AND earned<?2 AND xp>0
        ORDER BY earned DESC,code LIMIT 8`, start, end, owner)] : []),
  ]);
  const unlocked = personal?.results[0] as { badges: number; missions: number; challenges: number; xp: number } | undefined;
  const badgeCodes = personal?.results[1] as { code: string; earned: number }[] | undefined;
  const data = {
    scope, year, month: month ?? null, ...(totals.results[0] as object), ...(participation.results[0] as object),
    platforms: platforms.results, genres: genres.results, titles: titles.results, rating: rated.results[0] ?? null,
    badges: unlocked?.badges ?? null, missions: unlocked?.missions ?? null, challenges: unlocked?.challenges ?? null,
    badgeCodes: scope === "mine" ? badgeCodes ?? [] : null,
    level: unlocked?.xp ? playerLevel(unlocked.xp).level : null,
  } as Retrospective;
  return c.json(data);
});
