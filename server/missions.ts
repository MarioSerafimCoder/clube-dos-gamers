import { z } from "zod";
import { missionMetrics, weekLength, weekStart, weeklyMissions, type MissionDefinition, type MissionMetric, type MissionProgress } from "../shared/missions";
import { admin, body, fail, me, router, stmt, type C } from "./core";

export const missions = router();

type MissionCount = { metric: MissionMetric; personal: number; collective: number; contributors: number };
const eventRecords = `WITH time_events AS (
    SELECT a.member,a.kind,a.subject FROM member_activity a JOIN members m ON m.id=a.member
    WHERE m.status='active' AND a.occurred>=?2 AND a.occurred<?3
  ), records AS (
    SELECT e.member,k.metric,s.game AS subject
      FROM time_events e JOIN game_sources s ON s.provider='igdb' AND s.external_id=e.subject
      JOIN (SELECT 'catalog.played' kind,'played' metric UNION ALL SELECT 'catalog.finished','finished'
            UNION ALL SELECT 'catalog.finished','played' UNION ALL SELECT 'catalog.reviewed','reviewed') k ON k.kind=e.kind
    UNION SELECT e.member,'played',c.game FROM time_events e JOIN cycles c ON c.id=e.subject
      WHERE e.kind IN ('cycle.played','cycle.finished')
    UNION SELECT e.member,'finished',c.game FROM time_events e JOIN cycles c ON c.id=e.subject
      WHERE e.kind='cycle.finished'
    UNION SELECT member,'cycle',subject FROM time_events WHERE kind IN ('cycle.played','cycle.finished')
    UNION SELECT member,'voted',subject FROM time_events WHERE kind='poll.voted'
  )`;
const eventCounts = eventRecords + `
  SELECT metric, SUM(member=?1) AS personal, count(*) AS collective, count(DISTINCT member) AS contributors
  FROM records GROUP BY metric`;

async function getMissions(c: C, now: number) {
  const start = weekStart(now);
  // Include the previous week so every contributor can collect a collective reward after the deadline.
  const special = (await stmt(c, `SELECT 'special-'||id code,title,description,metric,target,starts,ends,40 xp
    FROM special_missions WHERE ends>? AND starts<=? ORDER BY starts DESC,id DESC LIMIT 12`, start - weekLength, now)
    .all<MissionDefinition>()).results;
  const definitions = [
    ...weeklyMissions(me(c), start),
    ...weeklyMissions(me(c), start - weekLength),
    ...special,
  ];
  const ranges = new Map(definitions.map((item) => [item.starts + "|" + item.ends, item]));
  const [recorded, ...counts] = await c.env.DB.batch([
    stmt(c, "SELECT code,starts FROM mission_rewards WHERE member=? AND starts>=?", me(c), start - 3 * weekLength),
    ...[...ranges.values()].map((item) => stmt(c, eventCounts, me(c), item.starts, Math.min(item.ends, now + 1))),
  ]);
  const byPeriod = new Map([...ranges.keys()].map((key, index) => [
    key, new Map((counts[index].results as MissionCount[]).map((count) => [count.metric, count])),
  ]));
  const rewarded = new Set((recorded.results as { code: string; starts: number }[]).map((row) => row.code + "|" + row.starts));
  return definitions.map((item): MissionProgress => {
    const count = byPeriod.get(item.starts + "|" + item.ends)?.get(item.metric);
    const collectiveReady = item.collective && (count?.contributors ?? 0) < 2
      ? Math.min(item.target - 1, count?.collective ?? 0)
      : count?.collective ?? 0;
    return {
      ...item,
      progress: Math.min(item.target, item.collective ? collectiveReady : count?.personal ?? 0),
      contributed: (count?.personal ?? 0) > 0,
      rewardEarned: rewarded.has(item.code + "|" + item.starts),
    };
  });
}

export async function reconcileMissions(c: C) {
  const now = Math.floor(Date.now() / 1000);
  const list = await getMissions(c, now);
  const completed = list.filter((item) => item.contributed && item.progress === item.target && !item.rewardEarned);
  const earned = completed.filter((item) => !item.collective);
  const collective = completed.filter((item) => item.collective);
  const groupAwards = await Promise.all(collective.map(async (item) => {
    const { results } = await stmt(c, eventRecords + `
      INSERT INTO mission_rewards(member,code,title,starts,xp)
      SELECT member,?4,?5,?2,?6 FROM records WHERE metric='played'
      GROUP BY member ON CONFLICT(member,code,starts) DO NOTHING RETURNING member,code`,
      me(c), item.starts, Math.min(item.ends, now + 1), item.code, item.title, item.xp)
      .all<{ member: string; code: string }>();
    return results.filter((row) => row.member === me(c)).map((row) => row.code);
  }));
  const unlocked = groupAwards.flat();
  if (!earned.length) return unlocked;
  const { results } = await stmt(c, `INSERT INTO mission_rewards(member,code,title,starts,xp)
    SELECT ?, json_extract(value,'$.code'), json_extract(value,'$.title'), json_extract(value,'$.starts'), json_extract(value,'$.xp')
    FROM json_each(?) WHERE 1 ON CONFLICT(member,code,starts) DO NOTHING RETURNING code`,
    me(c), JSON.stringify(earned)).all<{ code: string }>();
  return [...unlocked, ...results.map((item) => item.code)];
}

missions.get("/missions", async (c) => {
  const now = Math.floor(Date.now() / 1000);
  const items = await getMissions(c, now);
  return c.json({ now, items: items.filter((item) => item.ends > now) });
});

missions.get("/admin/missions", async (c) => {
  admin(c);
  return c.json((await stmt(c, `SELECT id,title,description,metric,target,starts,ends FROM special_missions
    ORDER BY id DESC LIMIT 30`).all()).results);
});

missions.post("/admin/missions", async (c) => {
  admin(c);
  const item = await body(c, z.strictObject({
    title: z.string().trim().min(1).max(80),
    description: z.string().trim().min(1).max(300),
    metric: z.enum(missionMetrics),
    target: z.number().int().min(1).max(30),
    starts: z.number().int().positive(),
    ends: z.number().int().positive(),
  }));
  const now = Math.floor(Date.now() / 1000);
  if (item.starts < now - 60 || item.starts > now + 90 * 86400 || item.ends <= now ||
      item.ends <= item.starts || item.ends - item.starts > 14 * 86400)
    fail(400, "Escolha um prazo de até 14 dias e um início futuro");
  const result = await stmt(c, `INSERT INTO special_missions(owner,title,description,metric,target,starts,ends)
    SELECT ?,?,?,?,?,?,? WHERE (SELECT count(*) FROM special_missions WHERE ends>? AND starts<?)<3 RETURNING id`,
    me(c), item.title, item.description, item.metric, item.target, item.starts, item.ends, item.starts, item.ends).first();
  if (!result) fail(409, "O período já tem três missões especiais");
  return c.json(result, 201);
});
