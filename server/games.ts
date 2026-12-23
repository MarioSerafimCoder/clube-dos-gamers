import { z } from "zod";
import { game, id, note, short, progressStatus } from "../shared/contracts";
import { admin, before, body, fail, list, me, one, router, run, stmt } from "./core";
import { nominationStatus, openMonthlyPoll, previouslyChosen, removeMonthlyEntry, saveMonthlyEntry } from "./nominations";
export const games = router();
games.get("/games", (c) =>
  list(
    c,
    "SELECT * FROM games WHERE id<? ORDER BY id DESC LIMIT 30",
    before(c),
  ),
);
games.get("/game-options", async (c) => {
  const { results } = await stmt(c, "SELECT * FROM games WHERE id<? ORDER BY id DESC LIMIT 31", before(c)).all<{ id: number }>();
  const items = results.slice(0, 30);
  return c.json({ items, next: results.length > 30 ? items.at(-1)?.id ?? null : null });
});
games.get("/games/:id", async (c) => {
  const gameId = id.parse(Number(c.req.param("id")));
  const [row, nomination] = await Promise.all([stmt(c, `SELECT g.*,s.external_id externalId,coalesce(p.favorite,0) favorite,coalesce(p.wishlist,0) wishlist FROM games g
    LEFT JOIN personal_games p ON p.provider='club' AND p.external_id=g.id AND p.member=?
    LEFT JOIN game_sources s ON s.game=g.id WHERE g.id=?`, me(c), gameId).first(), nominationStatus(c, { local: gameId })]);
  if (!row) fail(404, "Jogo ausente");
  return c.json({ ...row, nomination });
});
games.patch("/games/:id/preferences", async (c) => {
  const gameId = id.parse(Number(c.req.param("id")));
  const patch = await body(c, z.strictObject({ favorite: z.boolean().optional(), wishlist: z.boolean().optional() })
    .refine(({ favorite, wishlist }) => favorite !== undefined || wishlist !== undefined));
  const row = await stmt(c, `INSERT INTO personal_games(member,provider,external_id,favorite,wishlist)
    SELECT ?1,'club',g.id,coalesce(?3,0),coalesce(?4,0) FROM games g
    WHERE g.id=?2 AND NOT EXISTS(SELECT 1 FROM game_sources WHERE game=g.id AND provider='igdb')
    ON CONFLICT(member,provider,external_id) DO UPDATE SET
    favorite=coalesce(?3,personal_games.favorite),wishlist=coalesce(?4,personal_games.wishlist),updated=unixepoch()
    RETURNING favorite,wishlist`, me(c), gameId, patch.favorite === undefined ? null : +patch.favorite,
    patch.wishlist === undefined ? null : +patch.wishlist).first();
  if (!row) fail(404, "Jogo manual indisponível");
  return c.json(row);
});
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
    `UPDATE games SET title=?,platform=?,genre=?,year=?,details=json_patch(details,?)
      WHERE id=? RETURNING id`,
    g.title,
    g.platform,
    g.genre,
    g.year,
    JSON.stringify(g.details),
    c.req.param("id"),
  );
});
const archive = `SELECT c.id,c.month,c.phase,c.closed_at,(SELECT id FROM meetings WHERE cycle=c.id AND phase<>'cancelled') meeting,g.id game,g.title,g.platform,g.year,g.genre,g.details,
 (SELECT avg(score) FROM ratings WHERE cycle=c.id) rating,
 (SELECT count(*) FROM official_cycle_participation WHERE cycle=c.id AND status IN ('playing','tried','finished')) participants,
 (SELECT count(*) FROM members WHERE status='active') activeMembers,
 (SELECT json_group_object(status,total) FROM (
   SELECT status,count(*) total FROM official_cycle_participation WHERE cycle=c.id GROUP BY status
 )) participation FROM cycles c JOIN games g ON g.id=c.game`;
const viewerCycle = archive.replace("FROM cycles c", `,
  (SELECT status FROM progress WHERE cycle=c.id AND member=?) myProgress,
  (SELECT score FROM ratings WHERE cycle=c.id AND member=?) myRating FROM cycles c`);
const latestCycle = "SELECT id FROM cycles WHERE month<=strftime('%Y-%m','now','-3 hours') ORDER BY month DESC LIMIT 1";
const currentCycle = viewerCycle + ` WHERE c.id=(${latestCycle})`;
const openCyclesSql = `SELECT c.id,c.month,c.phase,g.title,(SELECT id FROM meetings WHERE cycle=c.id AND phase<>'cancelled') meeting
  FROM cycles c JOIN games g ON g.id=c.game WHERE c.closed_at IS NULL ORDER BY c.month DESC`;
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
  one(c, currentCycle, me(c), me(c)),
);
games.get("/cycles/open", (c) => list(c, openCyclesSql));
games.get("/cycles/:id", (c) =>
  one(c, viewerCycle + " WHERE c.id=?", me(c), me(c), c.req.param("id")),
);
games.post("/cycles", async (c) => {
  admin(c);
  const p = await body(
    c,
    z.object({ game: id, month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }),
  );
  const row = await stmt(c, `INSERT INTO cycles(game,month)
    SELECT g.id,?2 FROM draw_games g WHERE g.id=?1 AND g.eligible=1 AND NOT ${previouslyChosen("g")}
    AND (EXISTS(SELECT 1 FROM polls WHERE month=?2 AND draw_state='needs_admin')
      OR (?2<strftime('%Y-%m','now','-3 hours') AND NOT EXISTS(SELECT 1 FROM polls WHERE month=?2)))
    ON CONFLICT(month) DO NOTHING RETURNING id`, p.game, p.month).first();
  if (!row) fail(409, "Jogo inelegível ou mês com ciclo/sorteio registrado.");
  return c.json(row);
});
games.get("/cycles/:id/participants", (c) =>
  list(
    c,
    "SELECT member,status,score FROM official_cycle_participation WHERE cycle=? ORDER BY member",
    c.req.param("id"),
  ),
);
games.get("/club/month", async (c) => {
  const [cycle, poll, meeting, draw, openCycles] = await c.env.DB.batch<Record<string, unknown>>([
    stmt(c, currentCycle, me(c), me(c)),
    stmt(c, `SELECT p.*,count(n.id) nominations,count(DISTINCT n.member) nominatingMembers,
      coalesce(sum(n.member=?),0) myNominations
      FROM polls p LEFT JOIN monthly_entries n ON n.poll=p.id
        AND EXISTS(SELECT 1 FROM members m WHERE m.id=n.member AND m.status='active')
      WHERE p.id=(${openMonthlyPoll}) GROUP BY p.id`, me(c)),
    stmt(c, `SELECT m.*,
      (SELECT count(*) FROM slots s WHERE s.meeting=m.id) slotCount,
      (SELECT count(*) FROM availability a JOIN slots s ON s.id=a.slot WHERE s.meeting=m.id) availabilityCount,
      EXISTS(SELECT 1 FROM slots s JOIN availability a ON a.slot=s.id WHERE s.meeting=m.id AND a.member=?) myAvailability,
      (SELECT count(*) FROM attendance a JOIN members p ON p.id=a.member AND p.status='active' WHERE a.meeting=m.id AND a.status='yes') intentions,
      (SELECT count(*) FROM verified_attendance v JOIN members p ON p.id=v.member AND p.status='active' WHERE v.meeting=m.id) checkedIn,
      (SELECT status FROM attendance WHERE meeting=m.id AND member=?) myAttendance
      FROM meetings m WHERE m.phase NOT IN ('cancelled','postponed') AND (m.phase='in_progress' OR (m.cycle=(${latestCycle})) OR (m.cycle IS NULL AND ((m.planning=1 AND m.planning_month=strftime('%Y-%m','now','-3 hours'))
        OR (m.planning=0 AND m.starts>=unixepoch('now','-3 hours','start of month','+3 hours')
          AND m.starts<unixepoch('now','-3 hours','start of month','+1 month','+3 hours')))))
      ORDER BY m.phase<>'in_progress', m.cycle IS NULL, CASE WHEN m.phase='scheduled' THEN 0 WHEN m.planning=1 THEN 1 ELSE 2 END,
        CASE WHEN m.starts<unixepoch() THEN -m.starts ELSE m.starts END,m.id LIMIT 1`, me(c), me(c)),
    stmt(c, `SELECT p.*,g.title winnerTitle, contingency.title contingencyTitle
      FROM polls p LEFT JOIN games g ON g.id=p.winner
      LEFT JOIN cycles c ON c.month=p.month AND p.draw_state='needs_admin'
      LEFT JOIN games contingency ON contingency.id=c.game
      WHERE p.month IS NOT NULL AND p.closes<=unixepoch() ORDER BY p.month DESC LIMIT 1`),
    stmt(c, openCyclesSql),
  ]);
  return c.json({ cycle: cycle.results[0] ?? null, poll: poll.results[0] ?? null,
    meeting: meeting.results[0] ?? null, draw: draw.results[0] ?? null, openCycles: openCycles.results });
});
games.put("/cycles/:id/progress", async (c) =>
  one(
    c,
    `INSERT INTO progress SELECT id,?2,?3 FROM cycles WHERE id=?1 AND closed_at IS NULL
      AND NOT EXISTS(SELECT 1 FROM meetings m JOIN score_sessions s ON s.meeting=m.id
        WHERE m.cycle=?1 AND m.phase IN ('in_progress','completed')
        AND (m.phase='completed' OR s.published IS NOT NULL OR
          (?3 IN ('skip','new') AND EXISTS(SELECT 1 FROM score_players WHERE meeting=m.id AND member=?2))))
      ON CONFLICT(cycle,member) DO UPDATE SET status=excluded.status RETURNING status`,
    c.req.param("id"),
    me(c),
    (await body(c, z.object({ status: progressStatus }))).status,
  ),
);
games.put("/cycles/:id/rating", async (c) =>
  one(
    c,
    "INSERT INTO ratings SELECT id,?2,?3 FROM cycles WHERE id=?1 AND closed_at IS NULL ON CONFLICT(cycle,member) DO UPDATE SET score=excluded.score RETURNING score",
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
async function isMonthly(c: Parameters<typeof me>[0], poll: string) {
  return Boolean(await stmt(c, "SELECT 1 FROM polls WHERE id=? AND month IS NOT NULL", poll).first());
}
games.post("/polls/:id/nominations", async (c) => {
  const p = await body(c, z.object({ game: id, reason: note.optional().default("") }));
  const poll = c.req.param("id"), member = me(c);
  if (await isMonthly(c, poll)) return saveMonthlyEntry(c, poll, p.game, p.reason);
  const available = await stmt(c, `SELECT p.opens<=unixepoch() AND p.closes>unixepoch() open,
      (SELECT count(*) FROM nominations WHERE poll=p.id AND member=?) mine,
      EXISTS(SELECT 1 FROM nominations WHERE poll=p.id AND game=?) sameGame,
      EXISTS(SELECT 1 FROM games WHERE id=?) validGame
    FROM polls p WHERE p.id=?`, member, p.game, p.game, poll).first<{
      open: number; mine: number; sameGame: number; validGame: number;
    }>();
  if (!available || !available.validGame) fail(404, "Jogo ausente");
  if (available.sameGame) {
    const owner = await stmt(c, "SELECT member FROM nominations WHERE poll=? AND game=?", poll, p.game).first<{ member: string }>();
    if (owner?.member !== member) fail(409, "Este jogo já foi indicado por outro integrante para o próximo sorteio. Escolha outro jogo.");
    fail(409, "Você já indicou este jogo para o próximo sorteio.");
  }
  if (!available.open) fail(409, "As indicações deste ciclo estão encerradas.");
  if (available.mine >= 3) fail(409, "Você já utilizou suas três indicações neste ciclo.");
  const result = await stmt(c, `INSERT INTO nominations(poll,game,member,reason)
    SELECT p.id,?,?,? FROM polls p WHERE p.id=? AND p.opens<=unixepoch() AND p.closes>unixepoch()
      AND (SELECT count(*) FROM nominations WHERE poll=p.id AND member=?)<3
      AND NOT EXISTS(SELECT 1 FROM nominations WHERE poll=p.id AND game=?)
    ON CONFLICT(poll,game) DO NOTHING RETURNING id`, p.game, member, p.reason, poll, member, p.game).first();
  if (!result) {
    const owner = await stmt(c, "SELECT member FROM nominations WHERE poll=? AND game=?", poll, p.game).first<{ member: string }>();
    if (owner && owner.member !== member) fail(409, "Este jogo já foi indicado por outro integrante para o próximo sorteio. Escolha outro jogo.");
    fail(409, "A indicação mudou ao mesmo tempo. Atualize e tente novamente.");
  }
  return c.json(result);
});
games.delete("/polls/:id/nominations/:nomination", async (c) => {
  if (await isMonthly(c, c.req.param("id"))) return removeMonthlyEntry(c, c.req.param("id"), c.req.param("nomination"));
  const result = await stmt(c, `DELETE FROM nominations WHERE id=? AND poll=? AND member=?
    AND EXISTS(SELECT 1 FROM polls WHERE id=? AND closes>unixepoch()) RETURNING id`,
    c.req.param("nomination"), c.req.param("id"), me(c), c.req.param("id")).first();
  if (!result) fail(409, "A indicação não pode mais ser removida.");
  return c.json(result);
});
games.put("/polls/:id/nominations/:nomination", async (c) => {
  const p = await body(c, z.object({ game: id }));
  const poll = c.req.param("id"), nomination = c.req.param("nomination"), member = me(c);
  if (await isMonthly(c, poll)) return saveMonthlyEntry(c, poll, p.game, "", id.parse(Number(nomination)));
  const existing = await stmt(c, "SELECT id FROM nominations WHERE id=? AND poll=? AND member=?", nomination, poll, member).first();
  if (!existing) fail(404, "Indicação ausente");
  const result = await stmt(c, `UPDATE nominations SET game=?,reason=''
    WHERE id=? AND poll=? AND member=? AND EXISTS(SELECT 1 FROM games WHERE id=?)
      AND EXISTS(SELECT 1 FROM polls WHERE id=? AND opens<=unixepoch() AND closes>unixepoch())
      AND NOT EXISTS(SELECT 1 FROM nominations n WHERE n.poll=? AND n.game=? AND n.id<>?)
    RETURNING id`, p.game, nomination, poll, member, p.game, poll, poll, p.game, nomination).first();
  if (!result) {
    const owner = await stmt(c, "SELECT member FROM nominations WHERE poll=? AND game=?", poll, p.game).first<{ member: string }>();
    if (owner && owner.member !== member) fail(409, "Este jogo já foi indicado por outro integrante para o próximo sorteio. Escolha outro jogo.");
    fail(409, "A indicação não pode mais ser substituída.");
  }
  return c.json(result);
});
games.put("/polls/:id/vote", async (c) => {
  if (await isMonthly(c, c.req.param("id"))) fail(409, "O jogo do mês é definido por sorteio.");
  const p = await body(c, z.object({ nomination: id }));
  return one(
    c,
    "INSERT INTO votes SELECT p.id,?,n.id FROM polls p JOIN nominations n ON n.poll=p.id AND n.id=? WHERE p.id=? AND p.month IS NULL AND unixepoch()>=p.opens AND unixepoch()<p.closes ON CONFLICT(poll,member) DO UPDATE SET nomination=excluded.nomination RETURNING nomination",
    me(c),
    p.nomination,
    c.req.param("id"),
  );
});
const pollScores = (selector: string) =>
  `SELECT n.*,count(v.member) total,g.title,g.platform,g.year,g.details,
    s.external_id externalId,m.nickname memberNickname,u.name memberName
    FROM nominations n JOIN games g ON g.id=n.game
    JOIN members m ON m.id=n.member JOIN user u ON u.id=m.id
    LEFT JOIN game_sources s ON s.game=g.id AND s.provider='igdb'
    LEFT JOIN votes v ON v.poll=n.poll AND v.nomination=n.id WHERE n.poll=${selector} GROUP BY n.id`;
const scores = pollScores("?");
games.get("/polls/:id/results", async (c) => {
  const poll = c.req.param("id");
  if (await isMonthly(c, poll)) return list(c, monthlyOptions("?") + " ORDER BY n.id", poll);
  return list(c, scores + " ORDER BY total DESC,n.id", poll);
});
const monthlyOptions = (selector: string) => `SELECT n.*,g.title,g.platform,g.year,g.details,
  s.external_id externalId,m.nickname memberNickname,u.name memberName
  FROM monthly_entries n JOIN games g ON g.id=n.game JOIN members m ON m.id=n.member
  JOIN user u ON u.id=n.member LEFT JOIN game_sources s ON s.game=g.id AND s.provider='igdb'
  WHERE n.poll=${selector}`;
async function pollDetails(c: Parameters<typeof me>[0], id: string | null) {
  const selector = id === null ? `(${openMonthlyPoll})` : "?";
  const args = id === null ? [] : [id];
  const monthly = id === null || await isMonthly(c, id);
  const [polls, nominations] = await c.env.DB.batch<Record<string, unknown>>([
    stmt(c, `SELECT p.*, ${monthly ? "NULL" : "v.nomination"} myVote, CASE
      WHEN unixepoch()<p.opens THEN 'upcoming'
      WHEN unixepoch()<p.closes THEN 'open'
      ELSE 'closed' END status,${monthly ? `(SELECT game FROM cycles WHERE month=p.month AND p.draw_state='needs_admin')` : "NULL"} contingencyGame
      FROM polls p ${monthly ? "" : "LEFT JOIN votes v ON v.poll=p.id AND v.member=?"} WHERE p.id=${selector}`, ...(monthly ? [] : [me(c)]), ...args),
    stmt(c, monthly ? monthlyOptions(selector) + " ORDER BY n.id" : pollScores(selector) + " ORDER BY total DESC,n.id", ...args),
  ]);
  const poll = polls.results[0];
  if (!poll) {
    if (id === null) return c.json(null);
    fail(404, "Votação ausente");
  }
  const options = nominations.results;
  if (monthly) return c.json({ ...poll, options });
  const leaders = options.filter((n) => Number(n.total) > 0 && n.total === options[0]?.total);
  return c.json({
    ...poll,
    options,
    totalVotes: options.reduce((sum, n) => sum + Number(n.total), 0),
    tied: leaders.length > 1,
  });
}
games.get("/polls/monthly", (c) => pollDetails(c, null));
games.get("/polls/:id", (c) => pollDetails(c, c.req.param("id")));
games.put("/polls/:id/winner", async (c) => {
  admin(c);
  const p = await body(c, z.object({ game: id }));
  const poll = c.req.param("id");
  const election = await stmt(c, "SELECT month,draw_state,drawn_at,closes FROM polls WHERE id=?", poll)
    .first<{ month: string | null; draw_state: string | null; drawn_at: number | null; closes: number }>();
  if (!election) fail(404, "Votação ausente");
  if (election.closes > Date.now() / 1000) fail(409, "A votação ainda está aberta.");
  if (election.month) fail(409, "O resultado mensal é registrado pelo sorteio.");
  return one(
    c,
    `WITH totals AS (${scores}) UPDATE polls SET winner=? WHERE id=? AND (winner IS NULL OR winner=?)
      AND EXISTS(SELECT 1 FROM totals WHERE game=? AND total>0 AND total=(SELECT max(total) FROM totals)) RETURNING winner`,
    poll, p.game, poll, p.game, p.game,
  );
});
