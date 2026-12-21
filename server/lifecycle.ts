import { z } from "zod";
import { id, note } from "../shared/contracts";
import { admin, body, fail, me, router, stmt } from "./core";

export const lifecycle = router();
const audit = `INSERT INTO club_admin_audit(actor,action,subject,detail)
  SELECT ?,?,?,? WHERE changes()=1`;
const reason = note.trim().min(1);

lifecycle.put("/admin/meetings/:id/phase", async (c) => {
  admin(c);
  const meeting = id.parse(Number(c.req.param("id")));
  const { phase, reason: detail } = await body(c, z.strictObject({
    phase: z.enum(["in_progress","completed","postponed","cancelled"]), reason,
  }));
  const [updated] = await c.env.DB.batch([
    stmt(c, `UPDATE meetings SET phase=?2,closed_at=CASE WHEN ?2='completed' THEN unixepoch() END
      WHERE id=?1 AND CASE ?2
        WHEN 'in_progress' THEN phase='scheduled' AND starts<=unixepoch()
          AND (cycle IS NULL OR EXISTS(SELECT 1 FROM cycles WHERE id=meetings.cycle AND phase IN ('playing','awaiting_meeting')))
        WHEN 'completed' THEN phase='in_progress' AND (cycle IS NULL OR EXISTS(SELECT 1 FROM score_sessions WHERE meeting=?1))
        WHEN 'postponed' THEN phase='scheduled' AND NOT EXISTS(SELECT 1 FROM verified_attendance WHERE meeting=?1)
        WHEN 'cancelled' THEN NOT EXISTS(SELECT 1 FROM score_sessions WHERE meeting=?1 AND published IS NOT NULL) AND phase IN ('scheduled','in_progress','postponed','planning')
      END RETURNING id,phase,closed_at`, meeting, phase),
    stmt(c, audit, me(c), "meeting.phase", String(meeting), JSON.stringify({ phase, reason: detail })),
  ]);
  if (!updated.results.length) fail(409, "Transição indisponível para este encontro.");
  return c.json(updated.results[0]);
});

lifecycle.put("/admin/cycles/:id/phase", async (c) => {
  admin(c);
  const cycle = id.parse(Number(c.req.param("id")));
  const { phase, reason: detail } = await body(c, z.strictObject({
    phase: z.enum(["awaiting_meeting","awaiting_close","closed"]), reason,
  }));
  if (phase === "awaiting_close") fail(409, "Revele o Final Score no encontro.");
  const previous = phase === "closed" ? "awaiting_close" : "playing";
  const [updated] = await c.env.DB.batch([
    stmt(c, `UPDATE cycles SET phase=?2,closed_at=CASE WHEN ?2='closed' THEN unixepoch() END
      WHERE id=?1 AND phase=?3 RETURNING id,phase,closed_at`, cycle, phase, previous),
    stmt(c, audit, me(c), "cycle.phase", String(cycle), JSON.stringify({ phase, reason: detail })),
  ]);
  if (!updated.results.length) fail(409, "Conclua a etapa anterior do ciclo.");
  return c.json(updated.results[0]);
});

lifecycle.get("/admin/meetings/:id/summary", async (c) => {
  admin(c);
  const meeting = id.parse(Number(c.req.param("id")));
  const summary = await stmt(c, `SELECT
    (SELECT count(*) FROM verified_attendance WHERE meeting=m.id) present,
    (SELECT count(*) FROM meeting_roster r WHERE r.meeting=m.id AND NOT EXISTS(
      SELECT 1 FROM verified_attendance v WHERE v.meeting=r.meeting AND v.member=r.member)) absent,
    (SELECT count(*) FROM contributions WHERE meeting=m.id AND validator IS NOT NULL) contributions,
    CASE WHEN s.published IS NOT NULL THEN json_array_length(s.ballots)
      ELSE (SELECT count(*) FROM score_players WHERE meeting=m.id AND state='done') END done,
    CASE WHEN s.published IS NOT NULL THEN 0
      ELSE (SELECT count(*) FROM score_players WHERE meeting=m.id AND state IN ('waiting','draft')) END pending,
    s.published IS NOT NULL published
    FROM meetings m LEFT JOIN score_sessions s ON s.meeting=m.id WHERE m.id=? AND m.phase='in_progress'`, meeting).first();
  if (!summary) fail(409, "Encontro indisponível para encerramento.");
  return c.json(summary);
});

lifecycle.get("/admin/meetings/:id/absences", async (c) => {
  admin(c);
  const meeting = id.parse(Number(c.req.param("id")));
  const result = await stmt(c, `SELECT r.member,u.name,r.result,
      (SELECT count(*) FROM meeting_roster h JOIN meetings m ON m.id=h.meeting
        WHERE h.member=r.member AND h.result IN ('absent','excused') AND m.phase='completed') total
    FROM meeting_roster r JOIN meetings m ON m.id=r.meeting JOIN user u ON u.id=r.member
    WHERE r.meeting=? AND m.phase='completed' ORDER BY u.name`, meeting).all();
  return c.json(result.results);
});

lifecycle.get("/admin/absences", async (c) => {
  admin(c);
  const result = await stmt(c, `SELECT r.member, count(*) total, count(*)>=3 review FROM meeting_roster r
    JOIN meetings m ON m.id=r.meeting AND m.phase='completed'
    WHERE r.result IN ('absent','excused') GROUP BY r.member`).all();
  return c.json(result.results);
});

lifecycle.put("/admin/meetings/:id/absences/:member", async (c) => {
  admin(c);
  const meeting = id.parse(Number(c.req.param("id")));
  const member = c.req.param("member");
  const { result, reason: detail } = await body(c, z.strictObject({
    result: z.enum(["present","absent","excused","excluded"]), reason,
  }));
  const [logged, updated] = await c.env.DB.batch([
    stmt(c, `INSERT INTO club_admin_audit(actor,action,subject,detail)
      SELECT ?3,'meeting.attendance_correction',CAST(m.id AS TEXT),
        json_object('member',?2,'from',r.result,'to',?4,'reason',?5,'publishedBallot',EXISTS(
          SELECT 1 FROM score_sessions s,json_each(s.ballots) b
          WHERE s.meeting=m.id AND json_extract(b.value,'$.member')=?2))
      FROM meeting_roster r JOIN meetings m ON m.id=r.meeting
      WHERE r.meeting=?1 AND r.member=?2 AND m.phase='completed' AND r.result<>?4
        AND ((r.result<>'present' AND ?4<>'present') OR NOT EXISTS(SELECT 1 FROM score_sessions WHERE meeting=m.id AND published IS NULL)) RETURNING id`,
    meeting, member, me(c), result, detail),
    stmt(c, `UPDATE meeting_roster SET result=?3 WHERE meeting=?1 AND member=?2 AND changes()=1 RETURNING result`, meeting, member, result),
    stmt(c, `INSERT INTO verified_attendance(meeting,member,mode)
      SELECT ?1,?2,CASE WHEN EXISTS(SELECT 1 FROM score_sessions s,json_each(s.ballots) b
        WHERE s.meeting=?1 AND json_extract(b.value,'$.member')=?2) THEN 'player' ELSE 'listener' END
      WHERE changes()=1 AND ?3='present'
      ON CONFLICT(meeting,member) DO NOTHING`, meeting, member, result),
    stmt(c, `DELETE FROM verified_attendance WHERE meeting=?1 AND member=?2 AND ?3<>'present'
      AND EXISTS(SELECT 1 FROM meeting_roster r JOIN meetings m ON m.id=r.meeting
        WHERE r.meeting=?1 AND r.member=?2 AND r.result=?3 AND m.phase='completed')`, meeting, member, result),
  ]);
  if (!logged.results.length) {
    const same = await stmt(c, `SELECT 1 FROM meeting_roster r JOIN meetings m ON m.id=r.meeting
      WHERE r.meeting=? AND r.member=? AND r.result=? AND m.phase='completed'`, meeting, member, result).first();
    if (!same) fail(409, "Integrante indisponível para correção neste encontro.");
  }
  return c.json(updated.results[0] ?? { result });
});
