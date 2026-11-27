import { z } from "zod";
import { meeting, attendanceStatus, short } from "../shared/contracts";
import { admin, before, body, list, me, one, router, run, stmt } from "./core";
export const meetings = router();
meetings.get("/meetings", (c) =>
  list(
    c,
    "SELECT * FROM meetings WHERE id<? ORDER BY id DESC LIMIT 30",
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
    stmt(c, "SELECT member,status FROM attendance WHERE meeting=?", key),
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
meetings.put("/meetings/:id/attendance", async (c) =>
  run(
    c,
    "INSERT INTO attendance VALUES(?,?,?) ON CONFLICT(meeting,member) DO UPDATE SET status=excluded.status",
    c.req.param("id"),
    me(c),
    (await body(c, z.object({ status: attendanceStatus }))).status,
  ),
);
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
  return one(
    c,
    "UPDATE meetings SET title=?,starts=?,location=?,address=?,maps=?,description=? WHERE id=? RETURNING id",
    p.title,
    p.starts,
    p.location,
    p.address,
    p.maps ?? null,
    p.description,
    c.req.param("id"),
  );
});
