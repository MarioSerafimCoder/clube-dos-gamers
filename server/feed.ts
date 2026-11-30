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
  stmt,
} from "./core";
export const feed = router();
const projection = `SELECT p.id,p.author,p.body,p.link,p.game,p.meeting,p.spoiler,p.pinned,p.created,
 p.game_provider gameProvider,p.external_game_id externalGameId,p.activity_kind activityKind,p.activity_ref activityRef,p.activity_title activityTitle,
 (SELECT score FROM game_reviews WHERE post=p.id) reviewScore,
 EXISTS(SELECT 1 FROM game_reviews WHERE post=p.id) isReview,
 (SELECT count(*) FROM likes WHERE post=p.id) likes,
 EXISTS(SELECT 1 FROM likes WHERE post=p.id AND member=?) likedByMe,(SELECT count(*) FROM comments WHERE post=p.id) comments,
 (SELECT kind FROM post_reactions WHERE post=p.id AND member=?) myReaction,
 (SELECT json_group_object(kind,total) FROM (SELECT kind,count(*) total FROM post_reactions WHERE post=p.id GROUP BY kind)) reactionCounts,
 (SELECT json_group_array(json_object('kind',r.kind,'name',coalesce(json_extract(m.profile,'$.name'),u.name),'member',m.id)) FROM post_reactions r JOIN members m ON m.id=r.member JOIN user u ON u.id=m.id WHERE r.post=p.id) reactionMembers,
 EXISTS(SELECT 1 FROM saved_posts WHERE post=p.id AND member=?) savedByMe,
 (SELECT json_group_array(id) FROM images WHERE post=p.id) images,
 (SELECT json_group_array(member) FROM mentions WHERE post=p.id) mentions FROM posts p`;
feed.get("/posts", async (c) => {
  const q = c.req.query(),
    cursor = q.cursor?.match(/^(\d{1,16})\.(\d{1,16})$/);
  if (q.cursor && !cursor) fail(400, "Cursor inválido");
  const filters = cursor ? ["(p.created,p.id)<(?,?)"] : ["1=1"];
  const args: unknown[] = cursor ? [Number(cursor[1]), Number(cursor[2])] : [];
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
  if (q.saved === "1") {
    filters.push("EXISTS(SELECT 1 FROM saved_posts sp WHERE sp.post=p.id AND sp.member=?)");
    args.push(me(c));
  }
  const { results } = await stmt(
    c,
    projection +
      " WHERE " +
      filters.join(" AND ") +
      " ORDER BY p.created DESC,p.id DESC LIMIT 21",
    me(c), me(c), me(c),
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
      savedByMe: Boolean(p.savedByMe),
      reactionCounts: JSON.parse(String(p.reactionCounts ?? "{}")),
      reactionMembers: JSON.parse(String(p.reactionMembers ?? "[]")),
    }));
  const last = results[19];
  return c.json({
    items,
    next: results.length > 20 ? last.created + "." + last.id : null,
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
feed.put("/posts/:id/save", async (c) => {
  const post = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(c.req.param("id"));
  const result = await stmt(c, `INSERT INTO saved_posts(member,post)
    SELECT ?,id FROM posts WHERE id=? ON CONFLICT(member,post) DO NOTHING RETURNING post`, me(c), post).first();
  if (!result && !(await stmt(c, "SELECT 1 FROM saved_posts WHERE member=? AND post=?", me(c), post).first())) fail(404, "Publicação ausente");
  return c.json({ saved: true });
});
feed.delete("/posts/:id/save", async (c) => {
  const post = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(c.req.param("id"));
  const found = await stmt(c, "SELECT id FROM posts WHERE id=?", post).first();
  if (!found) fail(404, "Publicação ausente");
  await stmt(c, "DELETE FROM saved_posts WHERE member=? AND post=?", me(c), post).run();
  return c.json({ saved: false });
});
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
  const [mutation, , totals] = await c.env.DB.batch<{ likes: number }>([
    stmt(c, likedByMe
      ? "INSERT INTO likes SELECT id,?2 FROM posts WHERE id=?1 ON CONFLICT DO NOTHING"
      : "DELETE FROM likes WHERE post=?1 AND member=?2", post, member),
    stmt(c, "DELETE FROM post_reactions WHERE post=? AND member=?", post, member),
    stmt(c, "SELECT (SELECT count(*) FROM likes WHERE post=posts.id) likes FROM posts WHERE id=?", post),
  ]);
  const result = totals.results[0];
  if (!result) fail(404, "Publicação ausente");
  return c.json({ changes: mutation.meta.changes, likes: result.likes, likedByMe, myReaction: null });
}
feed.put("/posts/:id/like", (c) => like(c, true));
feed.delete("/posts/:id/like", (c) => like(c, false));
feed.put("/posts/:id/reaction", async (c) => {
  const { reaction } = await body(c, z.strictObject({ reaction: z.enum(["nostalgia", "masterpiece", "respect", "challenge"]) }));
  const post = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(c.req.param("id"));
  const [, result] = await c.env.DB.batch([
    stmt(c, "DELETE FROM likes WHERE post=? AND member=?", post, me(c)),
    stmt(c, `INSERT INTO post_reactions(post,member,kind) SELECT id,?,? FROM posts WHERE id=?
      ON CONFLICT(post,member) DO UPDATE SET kind=excluded.kind,created=unixepoch() RETURNING kind`, me(c), reaction, post),
  ]);
  if (!result.results.length) fail(404, "Publicação ausente");
  return c.json({ reaction });
});
feed.delete("/posts/:id/reaction", async (c) => {
  const post = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(c.req.param("id"));
  if (!(await stmt(c, "SELECT id FROM posts WHERE id=?", post).first())) fail(404, "Publicação ausente");
  await stmt(c, "DELETE FROM post_reactions WHERE post=? AND member=?", post, me(c)).run();
  return c.json({ reaction: null });
});
feed.get("/posts/:id/comments", async (c) => {
  const { results } = await stmt(
    c,
    `SELECT c.id,c.post,c.author,c.body,c.created,c.parent,
      (SELECT kind FROM comment_reactions WHERE comment=c.id AND member=?) myReaction,
      (SELECT json_group_object(kind,total) FROM (SELECT kind,count(*) total FROM comment_reactions WHERE comment=c.id GROUP BY kind)) reactionCounts,
      (SELECT json_group_array(json_object('kind',r.kind,'name',coalesce(json_extract(m.profile,'$.name'),u.name),'member',m.id)) FROM comment_reactions r JOIN members m ON m.id=r.member JOIN user u ON u.id=m.id WHERE r.comment=c.id) reactionMembers
      FROM comments c WHERE c.post=? AND c.id<? ORDER BY c.id DESC LIMIT 30`,
    me(c),
    c.req.param("id"),
    before(c),
  ).all<Record<string, unknown>>();
  return c.json(results.map((comment) => ({
    ...comment,
    reactionCounts: JSON.parse(String(comment.reactionCounts ?? "{}")),
    reactionMembers: JSON.parse(String(comment.reactionMembers ?? "[]")),
  })));
});
feed.post("/posts/:id/comments", async (c) => {
  const input = await body(c, z.strictObject({ body: note.min(1), parent: z.number().int().positive().nullable().optional(), mentions: z.array(z.string().max(80)).max(8).default([]) }));
  const post = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(c.req.param("id")), author = me(c), parent = input.parent ?? null, operation = crypto.randomUUID();
  const [created] = await c.env.DB.batch([
    stmt(c, `INSERT INTO comments(post,author,body,parent,operation)
      SELECT ?,?,?,?,? WHERE ? IS NULL OR EXISTS(SELECT 1 FROM comments root WHERE root.id=? AND root.post=? AND root.parent IS NULL)
      RETURNING id`, post, author, input.body, parent, operation, parent, parent, post),
    stmt(c, `INSERT INTO comment_mentions(comment,member)
      SELECT c.id,m.id FROM comments c JOIN members m ON m.status='active' AND m.id IN (SELECT value FROM json_each(?))
      WHERE c.operation=? AND m.id<>? ON CONFLICT DO NOTHING`, JSON.stringify(input.mentions), operation, author),
  ]);
  if (!created.results.length) fail(404, "Publicação ou comentário de origem indisponível");
  return c.json(created.results[0]);
});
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
feed.put("/comments/:id/reaction", async (c) => {
  const { reaction } = await body(c, z.strictObject({ reaction: z.enum(["nostalgia", "masterpiece", "respect", "challenge"]) }));
  const comment = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(c.req.param("id"));
  const result = await stmt(c, `INSERT INTO comment_reactions(comment,member,kind)
    SELECT id,?,? FROM comments WHERE id=? ON CONFLICT(comment,member) DO UPDATE SET kind=excluded.kind,created=unixepoch() RETURNING kind`, me(c), reaction, comment).first();
  if (!result) fail(404, "Comentário ausente");
  return c.json({ reaction });
});
feed.delete("/comments/:id/reaction", async (c) => {
  const comment = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(c.req.param("id"));
  if (!(await stmt(c, "SELECT id FROM comments WHERE id=?", comment).first())) fail(404, "Comentário ausente");
  await stmt(c, "DELETE FROM comment_reactions WHERE comment=? AND member=?", comment, me(c)).run();
  return c.json({ reaction: null });
});
