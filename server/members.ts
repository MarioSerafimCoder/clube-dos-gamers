import { z } from "zod";
import { id, note, profile } from "../shared/contracts";
import {
  admin,
  before,
  body,
  fail,
  list,
  me,
  one,
  router,
  run,
  stmt,
} from "./core";
export const members = router();
members.get("/members", (c) =>
  list(c, "SELECT m.id,u.name,m.nickname,m.avatar FROM members m JOIN user u USING(id) WHERE m.status='active' ORDER BY u.name"),
);
members.get("/members/:id", (c) =>
  one(c, 'SELECT m.id,u.name,m.nickname,m.avatar,m.cover,' +
    "CASE WHEN m.id=?1 THEN m.profile ELSE json_remove(m.profile,'$.birthday') END profile," +
    "substr(json_extract(m.profile,'$.birthday'),6,5) birthdayMonthDay " +
    "FROM members m JOIN user u USING(id) WHERE m.status='active' AND m.id=?2",
    me(c), c.req.param("id")),
);
members.get("/members/:id/history", (c) =>
  list(
    c,
    `SELECT c.id cycle,p.status,c.month,g.title,json_extract(g.details,'$.cover') cover,r.score rating
      FROM official_cycle_participation p JOIN cycles c ON c.id=p.cycle JOIN games g ON g.id=c.game
      LEFT JOIN ratings r ON r.cycle=c.id AND r.member=p.member
      WHERE p.member=? ORDER BY c.month DESC LIMIT 50`,
    c.req.param("id"),
  ),
);
members.put("/profile", async (c) => {
  const { name, nickname, avatar, cover, ...details } = await body(c, profile);
  const owned = "SELECT id FROM images WHERE owner=? AND post IS NULL AND NOT EXISTS(SELECT 1 FROM journal_images WHERE image=images.id)";
  const result = await c.env.DB.batch([
    stmt(
      c,
      `UPDATE members SET nickname=?,profile=?,avatar=?,cover=? WHERE id=? AND (? IS NULL OR ? IN (${owned})) AND (? IS NULL OR ? IN (${owned})) RETURNING id`,
      nickname,
      JSON.stringify(details),
      avatar ?? null,
      cover ?? null,
      me(c),
      avatar ?? null,
      avatar ?? null,
      me(c),
      cover ?? null,
      cover ?? null,
      me(c),
    ),
    stmt(c, "UPDATE user SET name=?1 WHERE id=?2 AND name IS NOT ?1 AND changes()=1", name, me(c)),
  ]);
  if (!result[0].results.length) fail(409, "Imagem indisponível");
  return c.json({ id: me(c) });
});
members.put("/profile/character", (c) => c.json({ error: "O editor de personagens foi descontinuado" }, 410));
members.get("/notifications", (c) =>
  list(
    c,
    "SELECT * FROM notices WHERE member=? AND id<? AND kind NOT IN ('mission','challenge') ORDER BY id DESC LIMIT 30",
    me(c),
    before(c),
  ),
);
members.put("/notifications/:id/read", (c) =>
  one(
    c,
    "UPDATE notices SET seen=1 WHERE member=? AND id=? RETURNING id",
    me(c),
    c.req.param("id"),
  ),
);
members.put("/notifications/read-all", (c) =>
  run(
    c,
    "UPDATE notices SET seen=1 WHERE member=? AND seen=0",
    me(c),
  ),
);
members.put("/notifications/read-through", async (c) => {
  const { through } = await body(c, z.strictObject({ through: id }));
  return run(
    c,
    "UPDATE notices SET seen=1 WHERE member=? AND seen=0 AND id<=? AND kind NOT IN ('mission','challenge')",
    me(c),
    through,
  );
});
members.use("/admin/*", async (c, next) => {
  admin(c);
  await next();
});
members.get("/admin/members", (c) =>
  list(
    c,
    "SELECT a.id,u.name,u.email,a.status,a.role FROM member_authority a JOIN user u USING(id) ORDER BY u.name",
  ),
);
members.put("/admin/members/:id", async (c) => {
  const { status } = await body(
    c,
    z.strictObject({ status: z.enum(["active", "blocked"]) }),
  );
  const target = c.req.param("id");
  const canChange = `NOT EXISTS(SELECT 1 FROM club_owner WHERE member=m.id)
    AND (m.role='member' OR EXISTS(SELECT 1 FROM club_owner WHERE member=?1))
    AND EXISTS(SELECT 1 FROM member_authority WHERE id=?1 AND role='admin')`;
  const seed = status === "active" ? [
    stmt(c, `INSERT INTO credential_seed(member,value)
      SELECT m.id,?2 FROM members m
      WHERE m.id=?3 AND m.status<>'active' AND ${canChange}
        AND NOT EXISTS(SELECT 1 FROM member_credentials WHERE member=m.id AND qr IS NOT NULL)`,
    me(c), crypto.randomUUID(), target),
  ] : [];
  const result = await c.env.DB.batch([
    ...seed,
    stmt(c, `INSERT INTO club_admin_audit(actor,action,subject,detail)
      SELECT ?1,'member.status',m.id,json_object('from',m.status,'to',?2)
      FROM members m WHERE m.id=?3 AND m.status<>?2 AND ${canChange}`, me(c), status, target),
    stmt(c, "UPDATE members SET status=? WHERE id=? AND changes()=1 RETURNING id", status, target),
    stmt(
      c,
      `DELETE FROM session WHERE userId=?3 AND EXISTS(SELECT 1 FROM members m
        WHERE m.id=?3 AND m.status=?2 AND m.status='blocked' AND ${canChange})`,
      me(c),
      status,
      target,
    ),
  ]);
  if (!result[seed.length + 1].results.length && !await stmt(c, `SELECT 1 FROM members m
    WHERE m.id=?3 AND m.status=?2 AND ${canChange}`, me(c), status, target).first())
    fail(404, "Integrante indisponível");
  return c.json({ id: target, status });
});
members.post("/admin/notices", async (c) =>
  run(
    c,
    "INSERT INTO notices(member,kind,ref,message) SELECT id,'admin','',? FROM members WHERE status='active'",
    (await body(c, z.object({ message: note.min(1) }))).message,
  ),
);
members.get("/settings", (c) => list(c, "SELECT * FROM settings WHERE key NOT IN ('lobby_quota_proof','recovery_email_budget')"));
members.put("/admin/settings", async (c) =>
  run(
    c,
    "INSERT INTO settings VALUES('welcome',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    (await body(c, z.object({ welcome: note }))).welcome,
  ),
);
members.get("/members/:id/meetings", (c) =>
  list(
    c,
    `SELECT h.meeting,a.status,m.title,m.starts,m.cycle,v.mode,v.member IS NOT NULL verified,
      s.published,s.score officialScore,
      (SELECT avg(j.value) FROM json_each(s.ballots) b,json_each(b.value,'$.marks') j
        WHERE json_extract(b.value,'$.member')=?1) individualScore
      FROM (SELECT meeting FROM attendance WHERE member=?1 AND meeting<?2
        UNION SELECT meeting FROM verified_attendance WHERE member=?1 AND meeting<?2) h
      JOIN meetings m ON m.id=h.meeting
      LEFT JOIN attendance a ON a.meeting=h.meeting AND a.member=?1
      LEFT JOIN verified_attendance v ON v.meeting=h.meeting AND v.member=?1
      LEFT JOIN score_sessions s ON s.meeting=h.meeting AND s.published IS NOT NULL
      ORDER BY h.meeting DESC LIMIT 30`,
    c.req.param("id"),
    before(c),
  ),
);
