import { z } from "zod";
import { note, profile } from "../shared/contracts";
import { characterSchema, readCharacter } from "../shared/character";
import { normalizePack, packKinds, packUnlock } from "../shared/avatar-pack";
import { studioUnlockLevel } from "../shared/avatar-studio";
import { playerLevel } from "../shared/progression";
import { playerXp } from "./progression";
import {
  admin,
  before,
  body,
  digest,
  fail,
  list,
  me,
  one,
  router,
  run,
  stmt,
} from "./core";
export const members = router();
const publicFields =
  "SELECT m.id,u.name,m.nickname,m.profile,m.avatar,m.cover,m.character FROM members m JOIN user u USING(id)";
members.get("/members", (c) =>
  list(c, publicFields + " WHERE m.status='active' ORDER BY u.name"),
);
members.get("/members/:id", (c) =>
  one(
    c,
    publicFields + " WHERE m.status='active' AND m.id=?",
    c.req.param("id"),
  ),
);
members.get("/members/:id/history", (c) =>
  list(
    c,
    "SELECT cycle,status FROM cycle_participation WHERE member=? ORDER BY cycle DESC LIMIT 50",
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
    stmt(c, "UPDATE user SET name=? WHERE id=? AND changes()=1", name, me(c)),
  ]);
  if (!result[0].results.length) fail(409, "Imagem indisponível");
  return c.json({ id: me(c) });
});
members.put("/profile/character", async (c) => {
  const { character, previous } = await body(c, z.strictObject({
    character: characterSchema.nullable(),
    previous: z.string().max(512).nullable(),
  }));
  const head = character?.head;
  const level = head && studioUnlockLevel(head);
  if (level && readCharacter(previous)?.head !== head && playerLevel(await playerXp(c)).level < level)
    fail(403, "Este acessório é liberado no nível " + level);
  if (character?.version === 3) {
    const currentLevel = playerLevel(await playerXp(c)).level;
    for (const kind of packKinds) {
      const required = packUnlock(character[kind]);
      if (required && currentLevel < required) fail(403, "Este item é liberado no nível " + required);
    }
  }
  const value = character && JSON.stringify(character.version === 3 ? normalizePack(character) : character);
  const result = await stmt(c,
    "UPDATE members SET character=? WHERE id=? AND character IS ? RETURNING character",
    value, me(c), previous,
  ).first<{ character: string | null }>();
  if (!result) fail(409, "O personagem mudou em outra aba. Atualize o perfil para continuar.");
  return c.json(result);
});
members.get("/notifications", (c) =>
  list(
    c,
    "SELECT * FROM notices WHERE member=? AND id<? ORDER BY id DESC LIMIT 30",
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
members.use("/admin/*", async (c, next) => {
  admin(c);
  await next();
});
members.post("/admin/invites", async (c) => {
  const { email } = await body(c, z.object({ email: z.email().toLowerCase() }));
  const invite = crypto.randomUUID() + crypto.randomUUID();
  await stmt(
    c,
    "INSERT INTO invites(email,digest,expires) VALUES(?,?,unixepoch()+604800) ON CONFLICT(email) DO UPDATE SET digest=excluded.digest,expires=excluded.expires WHERE founder=0",
    email,
    await digest(invite),
  ).run();
  return c.json({ email, invite }, 201);
});
members.get("/admin/invites", (c) =>
  list(
    c,
    "SELECT email,expires FROM invites WHERE expires>unixepoch() ORDER BY expires",
  ),
);
members.delete("/admin/invites/:email", (c) =>
  run(
    c,
    "DELETE FROM invites WHERE email=? AND founder=0",
    c.req.param("email"),
  ),
);
members.get("/admin/members", (c) =>
  list(
    c,
    "SELECT m.id,u.name,u.email,m.status,m.role FROM members m JOIN user u USING(id) ORDER BY u.name",
  ),
);
members.put("/admin/members/:id", async (c) => {
  const { status } = await body(
    c,
    z.object({ status: z.enum(["active", "blocked", "pending"]) }),
  );
  const target = c.req.param("id");
  const result = await c.env.DB.batch([
    stmt(
      c,
      "UPDATE members SET status=? WHERE id=? AND role='member' RETURNING id",
      status,
      target,
    ),
    stmt(
      c,
      "DELETE FROM session WHERE userId=? AND EXISTS(SELECT 1 FROM members WHERE id=? AND status<>'active')",
      target,
      target,
    ),
  ]);
  if (!result[0].results.length) fail(404, "Integrante indisponível");
  return c.json({ id: target, status });
});
members.post("/admin/notices", async (c) =>
  run(
    c,
    "INSERT INTO notices(member,kind,ref,message) SELECT id,'admin','',? FROM members WHERE status='active'",
    (await body(c, z.object({ message: note.min(1) }))).message,
  ),
);
members.get("/settings", (c) => list(c, "SELECT * FROM settings"));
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
    "SELECT a.meeting,a.status,m.title,m.starts FROM attendance a JOIN meetings m ON m.id=a.meeting WHERE a.member=? AND a.meeting<? ORDER BY a.meeting DESC LIMIT 30",
    c.req.param("id"),
    before(c),
  ),
);
