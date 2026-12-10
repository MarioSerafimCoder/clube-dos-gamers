import { z } from "zod";
import { meeting, attendanceStatus, short, id } from "../shared/contracts";
import { admin, before, body, fail, list, me, one, router, run, stmt } from "./core";
export const meetings = router();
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
    stmt(c, "SELECT * FROM meetings WHERE id=?", key),
    stmt(
      c,
      "SELECT s.id,s.starts,a.member FROM slots s LEFT JOIN availability a ON a.slot=s.id WHERE s.meeting=? ORDER BY starts",
      key,
    ),
    stmt(c, `SELECT a.member,a.status,EXISTS(SELECT 1 FROM verified_attendance v WHERE v.meeting=a.meeting AND v.member=a.member) verified
      FROM attendance a WHERE a.meeting=?`, key),
    stmt(
      c,
      "SELECT id,member,item FROM contributions WHERE meeting=? ORDER BY id",
      key,
    ),
  ]);
  if (!results[0].results.length)
    return c.json({ error: "Encontro ausente" }, 404);
  return c.json({
    ...results[0].results[0],
    slots: results[1].results,
    attendance: results[2].results,
    contributions: results[3].results,
  });
});
meetings.post("/meetings", async (c) => {
  admin(c);
  const p = await body(c, meeting);
  const results = await c.env.DB.batch([
    stmt(
      c,
      "INSERT INTO meetings(title,starts,location,address,maps,description) VALUES(?,?,?,?,?,?) RETURNING id",
      p.title,
      p.starts,
      p.location,
      p.address,
      p.maps ?? null,
      p.description,
    ),
    stmt(
      c,
      "INSERT INTO slots(meeting,starts) SELECT (SELECT max(id) FROM meetings),value FROM json_each(?)",
      JSON.stringify([...new Set(p.slots)]),
    ),
  ]);
  return c.json(results[0].results[0], 201);
});
meetings.post("/meetings/planning", async (c) => {
  admin(c);
  const p = await body(c, z.object({
    title: short,
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    slots: z.array(id).min(1).max(12),
  }).refine((v) => new Set(v.slots).size === v.slots.length, "Horários duplicados"));
  const monthOf = (seconds: number) => new Date(seconds * 1000)
    .toLocaleDateString("en-CA", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit" });
  if (p.slots.some((slot) => slot <= Date.now() / 1000 || monthOf(slot) !== p.month))
    fail(400, "Escolha opções futuras dentro do mês planejado.");
  const results = await c.env.DB.batch([
    stmt(c, `INSERT INTO meetings(title,starts,location,address,maps,description,planning,planning_month)
      VALUES(?,0,'','',NULL,'',1,?) RETURNING id`, p.title, p.month),
    stmt(c, `INSERT INTO slots(meeting,starts)
      SELECT (SELECT max(id) FROM meetings),value FROM json_each(?)`, JSON.stringify(p.slots)),
  ]);
  return c.json(results[0].results[0], 201);
});
meetings.put("/meetings/:id/attendance", async (c) =>
  one(c,
    `INSERT INTO attendance(meeting,member,status)
      SELECT id,?,? FROM meetings WHERE id=? AND planning=0
      ON CONFLICT(meeting,member) DO UPDATE SET status=excluded.status RETURNING status`,
    me(c), (await body(c, z.object({ status: attendanceStatus }))).status, c.req.param("id")),
);
meetings.put("/meetings/:id/attended", async (c) => {
  admin(c);
  const meetingId = id.parse(Number(c.req.param("id")));
  const { member } = await body(c, z.strictObject({ member: z.string().min(1).max(80) }));
  const [, verified] = await c.env.DB.batch([
    stmt(c, `INSERT INTO verified_attendance(meeting,member)
      SELECT m.id,a.member FROM meetings m JOIN attendance a ON a.meeting=m.id JOIN members p ON p.id=a.member
      WHERE m.id=?1 AND a.member=?2 AND a.status='yes' AND m.planning=0 AND m.starts<=unixepoch() AND p.status='active'
      ON CONFLICT(meeting,member) DO NOTHING`, meetingId, member),
    stmt(c, "SELECT 1 AS verified FROM verified_attendance WHERE meeting=? AND member=?", meetingId, member),
  ]);
  if (!verified.results.length) fail(409, "O encontro precisa ter começado e a presença precisa estar confirmada");
  return c.json({ verified: true });
});
meetings.put("/slots/:id/availability", (c) =>
  run(
    c,
    "INSERT INTO availability VALUES(?,?) ON CONFLICT DO NOTHING",
    c.req.param("id"),
    me(c),
  ),
);
meetings.delete("/slots/:id/availability", (c) =>
  run(
    c,
    "DELETE FROM availability WHERE slot=? AND member=?",
    c.req.param("id"),
    me(c),
  ),
);
meetings.post("/meetings/:id/contributions", async (c) =>
  run(
    c,
    "INSERT INTO contributions(meeting,member,item) VALUES(?,?,?)",
    c.req.param("id"),
    me(c),
    (await body(c, z.object({ item: short }))).item,
  ),
);
meetings.delete("/contributions/:id", (c) =>
  one(
    c,
    "DELETE FROM contributions WHERE id=? AND (member=? OR ?='admin') RETURNING id",
    c.req.param("id"),
    me(c),
    c.get("member").role,
  ),
);
meetings.patch("/meetings/:id", async (c) => {
  admin(c);
  const p = await body(c, meeting.omit({ slots: true }));
  const id = c.req.param("id");
  const [updated] = await c.env.DB.batch([
    stmt(c, `UPDATE meetings SET title=?,starts=?,location=?,address=?,maps=?,description=?,planning=0,planning_month=NULL
      WHERE id=? RETURNING id`, p.title, p.starts, p.location, p.address, p.maps ?? null, p.description, id),
    stmt(c, `INSERT INTO notices(member,kind,ref,message)
      SELECT id,'meetings',?,'O encontro foi confirmado ou teve seus detalhes alterados.'
      FROM members WHERE status='active' AND NOT EXISTS(
        SELECT 1 FROM notices WHERE member=members.id AND kind='meetings' AND ref=? AND created>=unixepoch()-600
      )`, id, id),
  ]);
  if (!updated.results.length) return c.json({ error: "Registro ausente" }, 404);
  return c.json(updated.results[0]);
});
