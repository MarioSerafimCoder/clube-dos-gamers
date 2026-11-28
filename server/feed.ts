import { z } from "zod";
import { post, note, url } from "../shared/contracts";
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
export const feed = router();
const projection = `SELECT p.id,p.author,p.body,p.link,p.game,p.meeting,p.spoiler,p.pinned,p.created,
 p.game_provider gameProvider,p.external_game_id externalGameId,
 (SELECT score FROM game_reviews WHERE post=p.id) reviewScore,
 EXISTS(SELECT 1 FROM game_reviews WHERE post=p.id) isReview,
 (SELECT count(*) FROM likes WHERE post=p.id) likes,
 EXISTS(SELECT 1 FROM likes WHERE post=p.id AND member=?) likedByMe,(SELECT count(*) FROM comments WHERE post=p.id) comments,
 (SELECT json_group_array(id) FROM images WHERE post=p.id) images,
 (SELECT json_group_array(member) FROM mentions WHERE post=p.id) mentions FROM posts p`;
feed.get("/posts", async (c) => {
  const q = c.req.query(),
    cursor = q.cursor?.match(/^([01])\.(\d{1,16})$/);
  if (q.cursor && !cursor) fail(400, "Cursor inválido");
  const filters = ["(p.pinned,p.id)<(?,?)"];
  const args: unknown[] = [
    cursor ? Number(cursor[1]) : 2,
    cursor ? Number(cursor[2]) : 0,
  ];
  for (const key of ["author", "game", "meeting"] as const)
    if (q[key]) {
      filters.push("p." + key + "=?");
      args.push(q[key]);
    }
  if (q.externalGame) {
    filters.push("p.game_provider='igdb' AND p.external_game_id=?");
    args.push(z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(q.externalGame));
  }
  if (q.reviewsOnly === "1")
    filters.push("EXISTS(SELECT 1 FROM game_reviews gr WHERE gr.post=p.id)");
  const { results } = await stmt(
    c,
    projection +
      " WHERE " +
      filters.join(" AND ") +
      " ORDER BY p.pinned DESC,p.id DESC LIMIT 21",
    me(c),
    ...args,
  ).all();
  const items = results
    .slice(0, 20)
    .map((p) => ({
      ...p,
      likedByMe: Boolean(p.likedByMe),
      isReview: Boolean(p.isReview),
      images: JSON.parse(String(p.images)),
      mentions: JSON.parse(String(p.mentions)),
    }));
  const last = results[19];
  return c.json({
    items,
    next: results.length > 20 ? last.pinned + "." + last.id : null,
  });
});
feed.post("/posts", async (c) => {
  const p = await body(c, post),
    key = crypto.randomUUID(),
    owner = me(c);
  const images = [...new Set(p.images)];
  const available =
    "owner=? AND post IS NULL AND NOT EXISTS(SELECT 1 FROM members WHERE avatar=images.id OR cover=images.id) AND NOT EXISTS(SELECT 1 FROM journal_images WHERE image=images.id) AND id IN (SELECT value FROM json_each(?))";
  const insert = stmt(
    c,
    `INSERT INTO posts(author,body,link,game,game_provider,external_game_id,meeting,spoiler,operation)
 SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM images WHERE ${available})=? RETURNING id`,
    owner,
    p.body,
    p.link ?? null,
    p.game ?? null,
    p.externalGame?.provider ?? null,
    p.externalGame?.id ?? null,
    p.meeting ?? null,
    +p.spoiler,
    key,
    owner,
    JSON.stringify(images),
    images.length,
  );
  const result = await c.env.DB.batch([
    insert,
    stmt(
      c,
      `UPDATE images SET post=(SELECT id FROM posts WHERE operation=?) WHERE EXISTS(SELECT 1 FROM posts WHERE operation=?) AND ${available}`,
      key,
      key,
      owner,
      JSON.stringify(images),
    ),
    stmt(
      c,
      "INSERT INTO mentions SELECT p.id,m.id FROM posts p,members m WHERE p.operation=? AND m.status='active' AND m.id<>? AND m.id IN (SELECT value FROM json_each(?))",
      key,
      owner,
      JSON.stringify(p.mentions),
    ),
  ]);
  if (!result[0].results.length) fail(409, "Imagem indisponível");
  return c.json(result[0].results[0], 201);
});
feed.patch("/posts/:id", async (c) => {
  const p = await body(
    c,
    z.object({ body: note, spoiler: z.boolean(), link: url.nullish() }),
  );
  return one(
    c,
    "UPDATE posts SET body=?,spoiler=?,link=? WHERE id=? AND author=? AND (length(?)>0 OR ? IS NOT NULL OR EXISTS(SELECT 1 FROM images WHERE post=posts.id)) RETURNING id",
    p.body,
    +p.spoiler,
    p.link ?? null,
    c.req.param("id"),
    me(c),
    p.body,
    p.link ?? null,
  );
});
feed.delete("/posts/:id", (c) =>
  one(
    c,
    "DELETE FROM posts WHERE id=? AND (author=? OR ?='admin') RETURNING id",
    c.req.param("id"),
    me(c),
    c.get("member").role,
  ),
);
feed.put("/posts/:id/pin", async (c) => {
  admin(c);
  const p = await body(c, z.object({ pinned: z.boolean() }));
  return one(
    c,
    "UPDATE posts SET pinned=? WHERE id=? RETURNING id",
    +p.pinned,
    c.req.param("id"),
  );
});
async function like(c: Parameters<typeof me>[0], likedByMe: boolean) {
  const post = c.req.param("id"), member = me(c);
  const [mutation, totals] = await c.env.DB.batch<{ likes: number }>([
    stmt(c, likedByMe
      ? "INSERT INTO likes SELECT id,?2 FROM posts WHERE id=?1 ON CONFLICT DO NOTHING"
      : "DELETE FROM likes WHERE post=?1 AND member=?2", post, member),
    stmt(c, "SELECT (SELECT count(*) FROM likes WHERE post=posts.id) likes FROM posts WHERE id=?", post),
  ]);
  const result = totals.results[0];
  if (!result) fail(404, "Publicação ausente");
  return c.json({ changes: mutation.meta.changes, likes: result.likes, likedByMe });
}
feed.put("/posts/:id/like", (c) => like(c, true));
feed.delete("/posts/:id/like", (c) => like(c, false));
feed.get("/posts/:id/comments", (c) =>
  list(
    c,
    "SELECT * FROM comments WHERE post=? AND id<? ORDER BY id DESC LIMIT 30",
    c.req.param("id"),
    before(c),
  ),
);
feed.post("/posts/:id/comments", async (c) =>
  run(
    c,
    "INSERT INTO comments(post,author,body) VALUES(?,?,?)",
    c.req.param("id"),
    me(c),
    (await body(c, z.object({ body: note.min(1) }))).body,
  ),
);
feed.patch("/comments/:id", async (c) =>
  one(
    c,
    "UPDATE comments SET body=? WHERE id=? AND author=? RETURNING id",
    (await body(c, z.object({ body: note.min(1) }))).body,
    c.req.param("id"),
    me(c),
  ),
);
feed.delete("/comments/:id", (c) =>
  one(
    c,
    "DELETE FROM comments WHERE id=? AND (author=? OR ?='admin') RETURNING id",
    c.req.param("id"),
    me(c),
    c.get("member").role,
  ),
);
