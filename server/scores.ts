import { z } from "zod";
import { id, note } from "../shared/contracts";
import { admin, body, fail, list, me, router, stmt } from "./core";

export const scores = router();
const member = z.string().min(1).max(80);
const revision = id;
const comment = z.string().trim().max(1000).optional();
const marks = z.array(z.number().int().min(0).max(10).nullable()).length(5);
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("start"), order: z.array(member) }),
  z.strictObject({ action: z.literal("next"), revision, member }),
  z.strictObject({ action: z.literal("start_turn"), revision }),
  z.strictObject({ action: z.literal("block_turn"), revision, reason: note.trim().min(1) }),
  z.strictObject({ action: z.literal("release_turn"), revision, reason: note.trim().min(1) }),
  z.strictObject({ action: z.literal("interrupt_turn"), revision, reason: note.trim().min(1) }),
  z.strictObject({ action: z.literal("reveal"), revision }),
  z.strictObject({ action: z.literal("draft"), revision, marks, comment }),
  z.strictObject({ action: z.literal("done"), revision, marks, comment }),
  z.strictObject({ action: z.literal("waive"), revision, confirmed: z.literal(true) }),
]);

scores.get("/credential/qr", async (c) => {
  const row = await stmt(c, `SELECT mc.qr FROM member_credentials mc JOIN members m ON m.id=mc.member
    WHERE mc.member=? AND m.status='active' AND mc.qr IS NOT NULL`, me(c)).first();
  if (!row) fail(409, "Credencial indisponível.");
  return c.json(row);
});
scores.post("/admin/credential", async (c) => {
  admin(c);
  const { qr, meeting } = await body(c, z.strictObject({ qr: z.string().uuid(), meeting: id }));
  const row = await stmt(c, `SELECT u.name,mc.number,p.id member FROM member_credentials mc
    JOIN members p ON p.id=mc.member AND p.status='active' JOIN user u ON u.id=p.id
    JOIN meeting_roster r ON r.member=p.id JOIN meetings m ON m.id=r.meeting
    WHERE mc.qr=? AND m.id=? AND m.phase='in_progress' AND mc.joined<=m.starts
      AND NOT EXISTS(SELECT 1 FROM verified_attendance WHERE meeting=m.id AND member=p.id)`,
    qr, meeting).first();
  if (!row) fail(409, "Confira o encontro, a credencial e a lista de presenças.");
  return c.json(row);
});
scores.post("/admin/credentials/export", async (c) => {
  admin(c);
  await body(c, z.strictObject({}));
  const targets = `FROM members m JOIN user u ON u.id=m.id JOIN member_credentials mc ON mc.member=m.id
    WHERE m.status='active' AND mc.qr IS NOT NULL
      AND EXISTS (SELECT 1 FROM member_authority actor WHERE actor.id=?1 AND actor.role='admin')`;
  const [cards] = await c.env.DB.batch([
    stmt(c, `SELECT u.name,mc.number,mc.joined,mc.qr ${targets} ORDER BY mc.number`, me(c)),
    stmt(c, `INSERT INTO club_admin_audit(actor,action,subject,detail)
      SELECT ?1,'member.qr.export',m.id,json_object('number',mc.number) ${targets}`, me(c)),
  ]);
  if (!cards.results.length) fail(404, "Nenhum integrante ativo para exportar.");
  return c.json({ cards: cards.results });
});

scores.put("/admin/contributions/:id/validate", async (c) => {
  admin(c);
  const row = await stmt(
    c,
    `UPDATE contributions SET validator=coalesce(validator,?)
    WHERE id=? AND EXISTS(SELECT 1 FROM verified_attendance v JOIN meetings m ON m.id=v.meeting
      JOIN members p ON p.id=v.member AND p.status='active'
      WHERE v.meeting=contributions.meeting AND v.member=contributions.member AND m.phase='in_progress')
    RETURNING id`,
    me(c),
    id.parse(Number(c.req.param("id"))),
  ).first();
  if (!row) fail(409, "Valide a presença durante o encontro.");
  return c.json(row);
});

scores.put("/admin/meetings/:id/revoke", async (c) => {
  admin(c);
  const input = await body(c, z.strictObject({ member, reason: note.trim().min(1) }));
  const key = id.parse(Number(c.req.param("id")));
  const [, removed] = await c.env.DB.batch([
    stmt(
      c,
      `INSERT INTO club_admin_audit(actor,action,subject,detail)
      SELECT ?3,'meeting.revoke',CAST(m.id AS TEXT),json_object(
        'member',?2,'reason',?4,'publishedBallot',EXISTS(
          SELECT 1 FROM score_sessions s,json_each(s.ballots) b
          WHERE s.meeting=?1 AND json_extract(b.value,'$.member')=?2))
      FROM verified_attendance v JOIN meetings m ON m.id=v.meeting
      WHERE v.meeting=?1 AND v.member=?2 AND m.phase='in_progress' RETURNING id`,
      key, input.member, me(c), input.reason,
    ),
    stmt(c, `DELETE FROM verified_attendance WHERE meeting=?1 AND member=?2 AND changes()=1
      RETURNING member`, key, input.member),
  ]);
  if (!removed.results.length) fail(409, "Presença indisponível.");
  return c.json({ removed: true });
});

const expired = "m.phase='completed' AND m.closed_at<=unixepoch()-86400";
// Capture original integer marks, feed post, cycle status and awards in one SQLite statement.
const publish = `UPDATE score_sessions AS s SET published=unixepoch(),revision=revision+1,turn=NULL,
  ballots=(SELECT json_group_array(json_object('member',p.member,'name',p.name,'marks',json(p.marks),'comment',coalesce((SELECT e.comment FROM score_entries e WHERE e.meeting=p.meeting AND e.member=p.member),'')))
    FROM score_players p WHERE p.meeting=s.meeting AND p.state='done'),
  score=(SELECT avg(j.value) FROM score_players p,json_each(p.marks) j WHERE p.meeting=s.meeting AND p.state='done')
  WHERE s.published IS NULL AND EXISTS(SELECT 1 FROM meetings m WHERE m.id=s.meeting AND (`;
const due = publish + expired + "))";
export const expireScores = (db: D1Database) => db.prepare(due).run();

const summary = `SELECT m.id meeting,m.cycle,c.month,c.game,g.title,json_extract(g.details,'$.cover') cover,
  s.published,s.score,json_array_length(s.ballots) count
  FROM score_sessions s JOIN meetings m ON m.id=s.meeting JOIN cycles c ON c.id=m.cycle JOIN games g ON g.id=c.game`;
scores.get("/official/:provider/:id", (c) => {
  const key = id.parse(Number(c.req.param("id")));
  const provider = z.enum(["club", "igdb"]).parse(c.req.param("provider"));
  return list(
    c,
    summary +
      " WHERE s.published IS NOT NULL AND c.game=" +
      (provider === "club" ? "?" : "(SELECT game FROM game_sources WHERE provider='igdb' AND external_id=?)") +
      " ORDER BY c.month DESC",
    key,
  );
});
scores.get("/hall", (c) =>
  list(
    c,
    `SELECT *,rank() OVER(ORDER BY score DESC) position FROM (${summary}
  WHERE s.published IS NOT NULL AND s.score IS NOT NULL) ORDER BY score DESC,month DESC`,
  ),
);

type Ballot = { member: string; name: string; marks: number[]; comment?: string };
function result(row: { ballots: string; score: number | null; published: number }) {
  const ballots: Ballot[] = JSON.parse(row.ballots);
  const count = ballots.length;
  return {
    ...row,
    count,
    ballots: ballots.map((b) => ({ ...b, score: b.marks.reduce((a, n) => a + n, 0) / 5 })),
    categories: count
      ? Array.from({ length: 5 }, (_, i) => ballots.reduce((sum, b) => sum + b.marks[i], 0) / count)
      : [],
  };
}
scores.get("/verdicts/:id", async (c) => {
  const key = id.parse(Number(c.req.param("id")));
  const row = await stmt(
    c,
    summary.replace("SELECT ", "SELECT s.ballots, ") + " WHERE m.id=? AND s.published IS NOT NULL",
    key,
  ).first<Parameters<typeof result>[0]>();
  return c.json(row ? result(row) : null);
});

scores.get("/meetings/:id/lobby", async (c) => {
  const key = id.parse(Number(c.req.param("id")));
  const [header, people] = await c.env.DB.batch<Record<string, unknown>>([
    stmt(
      c,
      `SELECT m.phase,m.closed_at,m.cycle,c.phase cyclePhase,c.month,g.title,json_extract(g.details,'$.cover') cover,
      s.revision,s.turn,s.started_turn startedTurn,s.turn_blocked turnBlocked,s.published,s.score,s.ballots FROM meetings m
      LEFT JOIN cycles c ON c.id=m.cycle LEFT JOIN games g ON g.id=c.game LEFT JOIN score_sessions s ON s.meeting=m.id
      WHERE m.id=?1 AND m.phase IN ('in_progress','completed') AND (?2='admin' OR
        EXISTS(SELECT 1 FROM verified_attendance WHERE meeting=?1 AND member=?3))`,
      key,
      c.get("member").role,
      me(c),
    ),
    stmt(
      c,
      `SELECT v.member,u.name,
      CASE WHEN s.published IS NOT NULL THEN v.mode='player' ELSE p.member IS NOT NULL END player,
      CASE WHEN s.published IS NOT NULL THEN e.state ELSE p.state END state,
      CASE WHEN v.member=?2 THEN p.marks END marks,
      CASE WHEN v.member=?2 THEN e.comment END comment
      FROM verified_attendance v JOIN user u ON u.id=v.member JOIN members a ON a.id=v.member
      LEFT JOIN score_players p ON p.meeting=v.meeting AND p.member=v.member
      LEFT JOIN score_entries e ON e.meeting=v.meeting AND e.member=v.member
      LEFT JOIN score_sessions s ON s.meeting=v.meeting LEFT JOIN json_each(s.lineup) j ON j.value=v.member
      WHERE v.meeting=?1 AND (s.published IS NOT NULL OR a.status='active')
      AND (?3='admin' OR EXISTS(SELECT 1 FROM verified_attendance WHERE meeting=?1 AND member=?2))
      ORDER BY j.key IS NULL,j.key,v.verified_at,v.member`,
      key,
      me(c),
      c.get("member").role,
    ),
  ]);
  if (!header.results.length) fail(403, "Sala indisponível.");
  const { ballots, score, published, ...info } = header.results[0];
  return c.json({
    ...info,
    people: people.results,
    result: published
      ? result({ ballots: String(ballots), score: score as number | null, published: Number(published) })
      : null,
  });
});

scores.put("/meetings/:id/lobby", async (c) => {
  const key = id.parse(Number(c.req.param("id")));
  const input = await body(c, command);
  const conflict = () => fail(409, "Etapa indisponível. Atualize o Player Lobby.");
  if (input.action === "start") {
    admin(c);
    if (new Set(input.order).size !== input.order.length) conflict();
    const row = await stmt(
      c,
      `INSERT INTO score_sessions(meeting,host,lineup,turn)
      SELECT m.id,?2,?3,json_extract(?3,'$[0]') FROM meetings m JOIN cycles c ON c.id=m.cycle
      WHERE m.id=?1 AND ((m.phase='in_progress' AND c.phase='meeting') OR (m.phase='completed' AND c.phase='verdict'))
      AND (SELECT count(*) FROM score_players WHERE meeting=?1)=json_array_length(?3)
      AND NOT EXISTS(SELECT 1 FROM json_each(?3) j WHERE NOT EXISTS(
        SELECT 1 FROM score_players WHERE meeting=?1 AND member=j.value))
      ON CONFLICT DO NOTHING RETURNING revision`,
      key,
      me(c),
      JSON.stringify(input.order),
    ).first();
    if (!row) conflict();
  } else if (input.action === "reveal") {
    admin(c);
    const row = await stmt(
      c,
      publish +
        `${expired} OR (m.phase IN ('in_progress','completed') AND s.revision=?2
      AND NOT EXISTS(SELECT 1 FROM score_players WHERE meeting=?1 AND state IN ('waiting','draft')))))
      AND s.meeting=?1 RETURNING published`,
      key,
      input.revision,
    ).first();
    if (
      !row &&
      !(await stmt(
        c,
        "SELECT published FROM score_sessions WHERE meeting=? AND published IS NOT NULL",
        key,
      ).first())
    )
      conflict();
  } else if (input.action === "block_turn" || input.action === "release_turn" || input.action === "interrupt_turn") {
    admin(c);
    const interrupt = input.action === "interrupt_turn";
    const block = input.action === "block_turn";
    const [audited, changed] = await c.env.DB.batch([
      stmt(c, `INSERT INTO club_admin_audit(actor,action,subject,detail)
        SELECT ?3,?4,CAST(s.meeting AS TEXT),json_object('member',s.turn,'reason',?5)
        FROM score_sessions s JOIN meetings m ON m.id=s.meeting
        JOIN score_players p ON p.meeting=s.meeting AND p.member=s.turn
        WHERE s.meeting=?1 AND s.revision=?2 AND s.published IS NULL AND m.phase='in_progress'
        AND p.state IN ('waiting','draft') AND (?6=1 OR s.turn_blocked<>?7) RETURNING id`,
        key, input.revision, me(c), "score." + input.action, input.reason, Number(interrupt), Number(block)),
      stmt(c, `UPDATE score_sessions SET revision=revision+1,
        turn_blocked=?3,
        started_turn=CASE WHEN ?4=1 THEN NULL ELSE started_turn END,
        lineup=CASE WHEN ?4=1 THEN json_insert(
          (SELECT json_group_array(value) FROM (SELECT value FROM json_each(lineup)
          WHERE value<>turn ORDER BY key)), '$[#]', turn) ELSE lineup END,
        turn=CASE WHEN ?4=1 THEN coalesce(
          (SELECT p.member FROM score_players p LEFT JOIN json_each(lineup) j ON j.value=p.member
            WHERE p.meeting=?1 AND p.member<>turn AND p.state IN ('waiting','draft')
            ORDER BY j.key IS NULL,j.key,(SELECT verified_at FROM verified_attendance WHERE meeting=p.meeting AND member=p.member),p.member LIMIT 1), turn) ELSE turn END
        WHERE meeting=?1 AND revision=?2 AND changes()=1 RETURNING revision`,
        key, input.revision, Number(block), Number(interrupt)),
    ]);
    if (!audited.results.length || !changed.results.length) conflict();
  } else if (input.action === "start_turn") {
    const row = await stmt(c, `UPDATE score_sessions SET turn=?3,started_turn=?3,revision=revision+1
      WHERE meeting=?1 AND revision=?2 AND published IS NULL AND turn_blocked=0
      AND ((turn=?3 AND started_turn IS NULL) OR (
        NOT EXISTS(SELECT 1 FROM score_players p WHERE p.meeting=?1 AND p.member=turn AND p.state IN ('waiting','draft'))
        AND ?3=(SELECT p.member FROM score_players p LEFT JOIN json_each(lineup) j ON j.value=p.member
          WHERE p.meeting=?1 AND p.state IN ('waiting','draft') ORDER BY j.key IS NULL,j.key,(SELECT verified_at FROM verified_attendance WHERE meeting=p.meeting AND member=p.member),p.member LIMIT 1)))
      AND EXISTS(SELECT 1 FROM meetings m JOIN score_players p ON p.meeting=m.id
        WHERE m.id=?1 AND m.phase='in_progress' AND p.member=?3 AND p.state IN ('waiting','draft'))
      RETURNING revision`, key, input.revision, me(c)).first();
    if (!row) conflict();
  } else if (input.action === "next") {
    admin(c);
    const row = await stmt(
      c,
      `UPDATE score_sessions SET revision=revision+1,turn=?3
      WHERE meeting=?1 AND revision=?2 AND published IS NULL
      AND EXISTS(SELECT 1 FROM meetings WHERE id=?1 AND phase='in_progress')
      AND NOT EXISTS(SELECT 1 FROM score_players WHERE meeting=?1 AND member=score_sessions.turn AND state IN ('waiting','draft'))
      AND ?3=(SELECT p.member FROM score_players p LEFT JOIN json_each(lineup) j ON j.value=p.member
        WHERE p.meeting=?1 AND p.state IN ('waiting','draft')
        ORDER BY j.key IS NULL,j.key,(SELECT verified_at FROM verified_attendance WHERE meeting=p.meeting AND member=p.member),p.member LIMIT 1)
      RETURNING revision`,
      key,
      input.revision,
      input.member,
    ).first();
    if (!row) conflict();
  } else {
    if (input.action === "done" && input.marks.includes(null)) fail(400, "Preencha as cinco notas.");
    const state = input.action === "waive" ? "waived" : input.action;
    const values = input.action === "waive" ? Array(5).fill(null) : input.marks;
    const [changed] = await c.env.DB.batch([
      stmt(
        c,
        `UPDATE score_sessions SET revision=revision+1 WHERE meeting=?1 AND revision=?2 AND published IS NULL
        AND EXISTS(SELECT 1 FROM meetings m JOIN score_players p ON p.meeting=m.id
          WHERE m.id=?1 AND p.member=?3 AND p.state<>'waived'
          AND (p.state<>'done' OR ?4='done')
          AND ((m.phase='in_progress' AND ((turn=?3 AND started_turn=?3 AND turn_blocked=0) OR p.state='done'))
            OR (m.phase='completed' AND m.closed_at>unixepoch()-86400))) RETURNING revision`,
        key,
        input.revision,
        me(c),
        state,
      ),
      stmt(
        c,
        `INSERT INTO score_entries(meeting,member,state,marks,comment) SELECT ?,?,?,?,coalesce(?,'') WHERE changes()=1
        ON CONFLICT(meeting,member) DO UPDATE SET state=excluded.state,marks=excluded.marks,comment=coalesce(?,score_entries.comment)`,
        key,
        me(c),
        state,
        JSON.stringify(values),
        input.action === "waive" ? "" : input.comment ?? null,
        input.action === "waive" ? "" : input.comment ?? null,
      ),
    ]);
    if (!changed.results.length) conflict();
  }
  return c.json({ ok: true });
});
