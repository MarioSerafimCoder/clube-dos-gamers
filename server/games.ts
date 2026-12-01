import { z } from "zod";
import { game, id, note, short, progressStatus } from "../shared/contracts";
import { admin, before, body, fail, list, me, one, router, run, stmt } from "./core";
export const games = router();
games.get("/games", (c) =>
  list(
    c,
    "SELECT * FROM games WHERE id<? ORDER BY id DESC LIMIT 30",
    before(c),
  ),
);
games.get("/games/:id", (c) =>
  one(c, `SELECT g.*,s.external_id externalId FROM games g
    LEFT JOIN game_sources s ON s.game=g.id WHERE g.id=?`, c.req.param("id")),
);
games.post("/games", async (c) => {
  admin(c);
  const g = await body(c, game);
  return run(
    c,
    "INSERT INTO games(title,platform,genre,year,details) VALUES(?,?,?,?,?)",
    g.title,
    g.platform,
    g.genre,
    g.year,
    JSON.stringify(g.details),
  );
});
games.put("/games/:id", async (c) => {
  admin(c);
  const g = await body(c, game);
  return one(
    c,
    "UPDATE games SET title=?,platform=?,genre=?,year=?,details=? WHERE id=? RETURNING id",
    g.title,
    g.platform,
    g.genre,
    g.year,
    JSON.stringify(g.details),
    c.req.param("id"),
  );
});
const archive = `SELECT c.id,c.month,g.id game,g.title,g.platform,g.year,g.genre,g.details,
 (SELECT avg(score) FROM ratings WHERE cycle=c.id) rating,
 (SELECT count(*) FROM cycle_participation WHERE cycle=c.id AND status IN ('playing','tried','finished')) participants,
 (SELECT count(*) FROM members WHERE status='active') activeMembers,
 (SELECT json_group_object(status,total) FROM (
   SELECT status,count(*) total FROM cycle_participation WHERE cycle=c.id GROUP BY status
 )) participation FROM cycles c JOIN games g ON g.id=c.game`;
games.get("/archive", (c) => {
  const filters = ["c.id<?"];
  const args: unknown[] = [before(c)];
  for (const key of ["platform", "genre", "year"]) {
    const value = c.req.query(key);
    if (value) {
      filters.push("g." + key + "=?");
      args.push(value);
    }
  }
  return list(
    c,
    archive +
      " WHERE " +
      filters.join(" AND ") +
      " ORDER BY c.id DESC LIMIT 30",
    ...args,
  );
});
games.get("/cycles/current", (c) =>
  one(c, archive + " WHERE c.month<=strftime('%Y-%m','now','-3 hours') ORDER BY c.month DESC LIMIT 1"),
);
games.get("/cycles/:id", (c) =>
  one(c, archive + " WHERE c.id=?", c.req.param("id")),
);
games.post("/cycles", async (c) => {
  admin(c);
  const p = await body(
    c,
    z.object({ game: id, month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }),
  );
  return run(c, "INSERT INTO cycles(game,month) VALUES(?,?)", p.game, p.month);
});
games.get("/cycles/:id/participants", (c) =>
  list(
    c,
    "SELECT member,status,score FROM cycle_participation WHERE cycle=? ORDER BY member",
    c.req.param("id"),
  ),
);
games.put("/cycles/:id/progress", async (c) =>
  run(
    c,
    "INSERT INTO progress VALUES(?,?,?) ON CONFLICT(cycle,member) DO UPDATE SET status=excluded.status",
    c.req.param("id"),
    me(c),
    (await body(c, z.object({ status: progressStatus }))).status,
  ),
);
games.put("/cycles/:id/rating", async (c) =>
  run(
    c,
    "INSERT INTO ratings VALUES(?,?,?) ON CONFLICT(cycle,member) DO UPDATE SET score=excluded.score",
    c.req.param("id"),
    me(c),
    (await body(c, z.object({ score: z.number().int().min(1).max(5) }))).score,
  ),
);
games.get("/polls", (c) =>
  list(
    c,
    "SELECT * FROM polls WHERE id<? ORDER BY id DESC LIMIT 30",
    before(c),
  ),
);
games.post("/polls", async (c) => {
  admin(c);
  const p = await body(
    c,
    z
      .object({ title: short, opens: id, closes: id })
      .refine((v) => v.closes > v.opens),
  );
  return run(
    c,
    "INSERT INTO polls(title,opens,closes) VALUES(?,?,?)",
    p.title,
    p.opens,
    p.closes,
  );
});
games.get("/nominations", (c) =>
  list(
    c,
    "SELECT * FROM nominations WHERE id<? ORDER BY id DESC LIMIT 30",
    before(c),
  ),
);
games.post("/polls/:id/nominations", async (c) => {
  const p = await body(c, z.object({ game: id, reason: note.min(1) }));
  return one(
    c,
    "INSERT INTO nominations(poll,game,member,reason) SELECT id,?,?,? FROM polls WHERE id=? AND closes>unixepoch() RETURNING id",
    p.game,
    me(c),
    p.reason,
    c.req.param("id"),
  );
});
games.put("/polls/:id/vote", async (c) => {
  const p = await body(c, z.object({ nomination: id }));
  return one(
    c,
    "INSERT INTO votes SELECT p.id,?,n.id FROM polls p JOIN nominations n ON n.poll=p.id AND n.id=? WHERE p.id=? AND unixepoch()>=p.opens AND unixepoch()<p.closes ON CONFLICT(poll,member) DO UPDATE SET nomination=excluded.nomination RETURNING nomination",
    me(c),
    p.nomination,
    c.req.param("id"),
  );
});
const scores =
  "SELECT n.*,count(v.member) total FROM nominations n LEFT JOIN votes v ON v.poll=n.poll AND v.nomination=n.id WHERE n.poll=? GROUP BY n.id";
games.get("/polls/:id/results", (c) =>
  list(c, scores + " ORDER BY total DESC,n.id", c.req.param("id")),
);
games.get("/polls/:id", async (c) => {
  const id = c.req.param("id");
  const [polls, nominations] = await c.env.DB.batch<Record<string, unknown>>([
    stmt(c, `SELECT p.*, v.nomination myVote, CASE
      WHEN unixepoch()<p.opens THEN 'upcoming'
      WHEN unixepoch()<p.closes THEN 'open'
      ELSE 'closed' END status
      FROM polls p LEFT JOIN votes v ON v.poll=p.id AND v.member=? WHERE p.id=?`, me(c), id),
    stmt(c, scores + " ORDER BY total DESC,n.id", id),
  ]);
  const poll = polls.results[0];
  if (!poll) fail(404, "Votação ausente");
  const options = nominations.results;
  const leaders = options.filter((n) => Number(n.total) > 0 && n.total === options[0]?.total);
  return c.json({
    ...poll,
    options,
    totalVotes: options.reduce((sum, n) => sum + Number(n.total), 0),
    tied: leaders.length > 1,
  });
});
games.put("/polls/:id/winner", async (c) => {
  admin(c);
  const p = await body(c, z.object({ game: id }));
  const poll = c.req.param("id");
  return one(
    c,
    `WITH totals AS (${scores}) UPDATE polls SET winner=? WHERE id=? AND closes<=unixepoch() AND (winner IS NULL OR winner=?) AND EXISTS(SELECT 1 FROM totals WHERE game=? AND total>0 AND total=(SELECT max(total) FROM totals)) RETURNING winner`,
    poll,
    p.game,
    poll,
    p.game,
    p.game,
  );
});
