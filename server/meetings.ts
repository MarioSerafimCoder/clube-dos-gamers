import { readLobbyQuota } from "./lobby-quota";
import { z } from "zod";
import { meeting, attendanceStatus, short, id } from "../shared/contracts";
import type { MeetingSync } from "../shared/meeting-sync";
import { admin, before, body, fail, list, lobbySyncVerified, me, one, router, run, stmt } from "./core";
export const meetings = router();
const syncColumns = `m.phase,m.attendance_revision attendance,c.phase cyclePhase,
  s.revision scoreRevision,s.published scorePublished,
  CASE
    WHEN m.phase='in_progress' AND s.meeting IS NOT NULL AND s.published IS NULL THEN 'live'
    WHEN m.phase='completed' AND
      (c.phase='awaiting_close' OR (s.meeting IS NOT NULL AND s.published IS NULL
        AND m.closed_at>unixepoch()-86400-1800)) THEN 'closed-in-person'
    WHEN m.phase='in_progress' OR (m.phase='scheduled' AND
      unixepoch() BETWEEN m.starts-1800 AND m.starts+14400) THEN 'waiting'
  END poll,
  CASE WHEN m.phase='scheduled' AND m.starts>unixepoch()+1800 THEN m.starts-1800-unixepoch() END startIn`;
const syncTables = `FROM meetings m LEFT JOIN cycles c ON c.id=m.cycle
  LEFT JOIN score_sessions s ON s.meeting=m.id WHERE m.id=?`;

meetings.get("/meetings/:id/sync", async (c) => {
  const key = id.parse(Number(c.req.param("id")));
  const row = await stmt(c, "SELECT " + syncColumns + " " + syncTables, key).first<MeetingSync>();
  if (!row) fail(404, "Encontro ausente.");
  return c.json(row);
});
meetings.get("/meetings", (c) =>
  list(
    c,
    `SELECT m.*,
      (SELECT count(*) FROM slots s WHERE s.meeting=m.id) slotCount,
      (SELECT count(*) FROM availability a JOIN slots s ON s.id=a.slot WHERE s.meeting=m.id) availabilityCount
      FROM meetings m WHERE m.id<? ORDER BY m.id DESC LIMIT 30`,
    before(c),
  ),
);
meetings.get("/meetings/:id", async (c) => {
  const key = c.req.param("id");
  const results = await c.env.DB.batch<Record<string, unknown>>([
    stmt(c, "SELECT m.*," + syncColumns.replace("m.phase,", "") + " " + syncTables, key),
    stmt(
      c,
      "SELECT s.id,s.starts,a.member FROM slots s LEFT JOIN availability a ON a.slot=s.id WHERE s.meeting=? ORDER BY starts",
      key,
    ),
    stmt(c, `SELECT a.member,a.status,v.mode,v.member IS NOT NULL verified
      FROM attendance a LEFT JOIN verified_attendance v USING(meeting,member) WHERE a.meeting=?1
      UNION ALL SELECT v.member,NULL,v.mode,1 FROM verified_attendance v WHERE v.meeting=?1
        AND NOT EXISTS(SELECT 1 FROM attendance a WHERE a.meeting=v.meeting AND a.member=v.member)`, key),
    stmt(
      c,
      "SELECT id,member,item,validator IS NOT NULL validated FROM contributions WHERE meeting=? ORDER BY id",
      key,
    ),
  ]);
  if (!results[0].results.length)
    return c.json({ error: "Encontro ausente" }, 404);
  const { attendance, cyclePhase, poll, startIn, attendance_revision: _revision, ...meeting } = results[0].results[0];
  const enabled = c.env.READ_LIMITER && ((await readLobbyQuota(c.env)) ?? lobbySyncVerified(c.env));
  return c.json({
    ...meeting,
    sync: { phase: meeting.phase, attendance, cyclePhase, scoreRevision: meeting.scoreRevision,
      scorePublished: meeting.scorePublished, poll: enabled ? poll : null, startIn: enabled ? startIn : null },
    slots: results[1].results,
    attendance: results[2].results,
    contributions: results[3].results,
  });
});
meetings.post("/meetings", async (c) => {
  admin(c);
  const p = await body(c, meeting.extend({ cycle: id.optional() }));
  const results = await c.env.DB.batch([
    stmt(
      c,
      `INSERT INTO meetings(title,starts,location,address,maps,description,cycle,phase)
        SELECT ?1,?2,?3,?4,?5,?6,?7,'scheduled' WHERE ?7 IS NULL OR EXISTS(
          SELECT 1 FROM cycles WHERE id=?7 AND phase IN ('playing','awaiting_meeting'))
        ON CONFLICT DO NOTHING RETURNING id`,
      p.title,
      p.starts,
      p.location,
      p.address,
      p.maps ?? null,
      p.description,
      p.cycle ?? null,
    ),
    stmt(
      c,
      "INSERT INTO slots(meeting,starts) SELECT (SELECT max(id) FROM meetings),value FROM json_each(?) WHERE changes()=1",
      JSON.stringify([...new Set(p.slots)]),
    ),
  ]);
  if (!results[0].results.length) fail(409, "Ciclo ou planejamento indisponível.");
  return c.json(results[0].results[0], 201);
});
meetings.post("/meetings/planning", async (c) => {
  admin(c);
  const p = await body(c, z.object({
    title: short,
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    cycle: id.optional(),
    slots: z.array(id).min(1).max(12),
  }).refine((v) => new Set(v.slots).size === v.slots.length, "Horários duplicados"));
  const monthOf = (seconds: number) => new Date(seconds * 1000)
    .toLocaleDateString("en-CA", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit" });
  if (p.slots.some((slot) => slot <= Date.now() / 1000 || monthOf(slot) !== p.month))
    fail(400, "Escolha opções futuras dentro do mês planejado.");
  const results = await c.env.DB.batch([
    stmt(c, `INSERT INTO meetings(title,starts,location,address,maps,description,planning,planning_month,cycle,phase)
      SELECT ?1,0,'','',NULL,'',1,?2,?3,'planning' WHERE ?3 IS NULL OR EXISTS(
        SELECT 1 FROM cycles WHERE id=?3 AND phase IN ('playing','awaiting_meeting'))
      ON CONFLICT DO NOTHING RETURNING id`, p.title, p.month, p.cycle ?? null),
    stmt(c, `INSERT INTO slots(meeting,starts)
      SELECT (SELECT max(id) FROM meetings),value FROM json_each(?) WHERE changes()=1`, JSON.stringify(p.slots)),
  ]);
  if (!results[0].results.length) fail(409, "Ciclo ou planejamento indisponível.");
  return c.json(results[0].results[0], 201);
});
meetings.put("/meetings/:id/attendance", async (c) =>
  one(c,
    `INSERT INTO attendance(meeting,member,status)
      SELECT id,?,? FROM meetings WHERE id=? AND planning=0 AND phase IN ('scheduled','in_progress')
      ON CONFLICT(meeting,member) DO UPDATE SET status=excluded.status RETURNING status`,
    me(c), (await body(c, z.object({ status: attendanceStatus }))).status, c.req.param("id")),
);
meetings.put("/meetings/:id/attended", async (c) => {
  admin(c);
  const meetingId = id.parse(Number(c.req.param("id")));
  const input = await body(c, z.union([
    z.strictObject({member:z.string().min(1).max(80), mode:z.enum(["player","listener"]).optional()}),
    z.strictObject({qr:z.string().uuid()}),
  ]));
  const scan = "qr" in input;
  const [verified] = await c.env.DB.batch<Record<string,unknown>>([
    stmt(c, `INSERT INTO verified_attendance(meeting,member,mode)
      SELECT m.id,p.id,CASE WHEN EXISTS(SELECT 1 FROM official_cycle_participation
        WHERE cycle=m.cycle AND member=p.id) THEN 'player' ELSE 'listener' END
      FROM meetings m JOIN meeting_roster r ON r.meeting=m.id
      JOIN members p ON p.id=r.member AND p.status='active'
      JOIN member_credentials mc ON mc.member=p.id AND mc.joined<=m.starts
      WHERE m.id=?1 AND m.phase='in_progress' AND ${scan ? "mc.qr" : "p.id"}=?2
      ON CONFLICT(meeting,member) DO UPDATE SET mode=verified_attendance.mode RETURNING member,mode`,
      meetingId, scan ? input.qr : input.member),
  ]);
  if (!verified.results.length) fail(409, "Credencial inválida ou encontro indisponível.");
  return c.json({ verified: true, ...verified.results[0] });
});
meetings.put("/slots/:id/availability", async (c) => {
  const slot = c.req.param("id");
  const [, window] = await c.env.DB.batch([
    stmt(c, `INSERT INTO availability(slot,member)
      SELECT s.id,?2 FROM slots s JOIN meetings m ON m.id=s.meeting
      WHERE s.id=?1 AND m.phase IN ('planning','scheduled','in_progress') ON CONFLICT DO NOTHING`, slot, me(c)),
    stmt(c, "SELECT s.id FROM slots s JOIN meetings m ON m.id=s.meeting WHERE s.id=? AND m.phase IN ('planning','scheduled','in_progress')", slot),
  ]);
  if (!window.results.length) fail(409, "Disponibilidade encerrada");
  return c.json({ ok: true });
});
meetings.delete("/slots/:id/availability", async (c) => {
  const slot = c.req.param("id");
  const eligible = "SELECT s.id FROM slots s JOIN meetings m ON m.id=s.meeting WHERE s.id=? AND m.phase IN ('planning','scheduled','in_progress')";
  const [, window] = await c.env.DB.batch([
    stmt(c, "DELETE FROM availability WHERE member=? AND slot IN (" + eligible + ")", me(c), slot),
    stmt(c, eligible, slot),
  ]);
  if (!window.results.length) fail(409, "Disponibilidade encerrada");
  return c.json({ ok: true });
});
meetings.post("/meetings/:id/contributions", async (c) => {
  const { item } = await body(c, z.object({ item: short }));
  const row = await stmt(c, `INSERT INTO contributions(meeting,member,item)
    SELECT id,?2,?3 FROM meetings WHERE id=?1 AND phase IN ('scheduled','in_progress') RETURNING id`,
    c.req.param("id"), me(c), item).first();
  if (!row) fail(409, "Contribuições encerradas ou encontro indisponível");
  return c.json(row);
});
meetings.delete("/contributions/:id", async (c) => {
  const key = c.req.param("id");
  const owner = me(c), role = c.get("member").role;
  const [deleted, existing] = await c.env.DB.batch([
    stmt(c, `DELETE FROM contributions WHERE id=?1 AND validator IS NULL AND (member=?2 OR ?3='admin')
      AND EXISTS(SELECT 1 FROM meetings WHERE id=contributions.meeting AND phase IN ('scheduled','in_progress')) RETURNING id`, key, owner, role),
    stmt(c, "SELECT 1 FROM contributions WHERE id=? AND (member=? OR ?='admin')", key, owner, role),
  ]);
  if (!deleted.results.length) {
    if (existing.results.length) fail(409, "Contribuição validada ou encerrada");
    fail(404, "Contribuição indisponível");
  }
  return c.json(deleted.results[0]);
});
meetings.patch("/meetings/:id", async (c) => {
  admin(c);
  const p = await body(c, meeting.omit({ slots: true }).extend({ cycle: id.optional() }));
  const key = c.req.param("id");
  const [updated] = await c.env.DB.batch([
    stmt(c, `UPDATE OR IGNORE meetings SET title=?1,starts=?2,location=?3,address=?4,maps=?5,description=?6,
      planning=0,planning_month=NULL,cycle=coalesce(?8,cycle),phase='scheduled'
      WHERE id=?7 AND phase IN ('historical','scheduled','planning','postponed')
      AND (cycle IS NULL OR ?8 IS NULL OR cycle=?8)
      AND (coalesce(?8,cycle) IS NULL OR EXISTS(SELECT 1 FROM cycles WHERE id=coalesce(?8,meetings.cycle)
        AND phase IN ('playing','awaiting_meeting')))
      AND NOT EXISTS(SELECT 1 FROM verified_attendance WHERE meeting=?7)
      AND (phase NOT IN ('historical','postponed') OR ?2>unixepoch())
      RETURNING id`, p.title, p.starts, p.location, p.address, p.maps ?? null, p.description, key, p.cycle ?? null),
    stmt(c, `INSERT INTO notices(member,kind,ref,message)
      SELECT id,'meetings',?,'O encontro foi confirmado ou teve seus detalhes alterados.'
      FROM members WHERE status='active' AND changes()=1 AND NOT EXISTS(
        SELECT 1 FROM notices WHERE member=members.id AND kind='meetings' AND ref=? AND created>=unixepoch()-600
      )`, key, key),
  ]);
  if (!updated.results.length) fail(409, "Esta data ou vínculo de ciclo não pode ser alterado.");
  return c.json(updated.results[0]);
});
