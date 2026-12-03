import { z } from "zod";
import { post, note, url } from "../shared/contracts";
import {
  admin,
  before,
  digest,
  body,
  fail,
  list,
  me,
  one,
  router,
  stmt,
} from "./core";
export const feed = router();
type SharedFeedPage = { items: Record<string, unknown>[]; next: string | null; revision: number };
const feedInflight = new Map<string, Promise<SharedFeedPage>>();
const feedCacheSeconds = 30;
function feedCacheKey(c: Parameters<typeof me>[0], params: URLSearchParams, revision: number) {
  const sorted = [...params.entries()].sort(([ak, av], [bk, bv]) => ak.localeCompare(bk) || av.localeCompare(bv));
  const url = new URL("/__internal/feed/v1/" + revision, c.env.ORIGIN);
  for (const [key, value] of sorted) url.searchParams.append(key, value);
  return new Request(url, { method: "GET" });
}
async function sharedPage(c: Parameters<typeof me>[0], ids: number[], next: string | null, revision: number, viewer?: string) {
  if (!ids.length) return { items: [], next: null, revision } satisfies SharedFeedPage;
  const result = await stmt(c, `WITH requested(id) AS (
      SELECT CAST(value AS INTEGER) FROM json_each(?)
    ),
    like_counts(post,total) AS (
      SELECT l.post,count(*) FROM requested r CROSS JOIN likes l WHERE l.post=r.id GROUP BY l.post
    ),
    comment_counts(post,total) AS (
      SELECT x.post,count(*) FROM requested r CROSS JOIN comments x WHERE x.post=r.id GROUP BY x.post
    ),
    image_rows(post,ids) AS (
      SELECT i.post,json_group_array(i.id) FROM requested r CROSS JOIN images i WHERE i.post=r.id GROUP BY i.post
    ),
    mention_rows(post,ids,details) AS (
      SELECT x.post,json_group_array(x.member),json_group_array(json_object('id',x.member,'name',coalesce(m.nickname,u.name)))
      FROM requested requested_post CROSS JOIN mentions x JOIN members m ON m.id=x.member JOIN user u ON u.id=m.id
      WHERE x.post=requested_post.id GROUP BY x.post
    )
    SELECT p.id,p.author,p.body,p.link,p.game,p.meeting,p.spoiler,p.pinned,p.created,
      p.game_provider gameProvider,p.external_game_id externalGameId,
      p.activity_kind activityKind,p.activity_ref activityRef,p.activity_title activityTitle,
      gr.score reviewScore,gr.post isReview,coalesce(like_counts.total,0) likes,coalesce(comment_counts.total,0) comments,
      coalesce(image_rows.ids,'[]') images,
      coalesce(mention_rows.ids,'[]') mentions,coalesce(mention_rows.details,'[]') mentionDetails,
      ${viewer ? "EXISTS(SELECT 1 FROM likes WHERE post=p.id AND member=?2) likedByMe, EXISTS(SELECT 1 FROM saved_posts WHERE post=p.id AND member=?2) savedByMe," : ""}
      u.name authorName,m.nickname authorNickname,m.avatar authorAvatar,m.character authorCharacter,g.title gameTitle
    FROM requested r CROSS JOIN posts p ON p.id=r.id
      JOIN members m ON m.id=p.author JOIN user u ON u.id=m.id
      LEFT JOIN games g ON g.id=p.game LEFT JOIN game_reviews gr ON gr.post=p.id
      LEFT JOIN like_counts ON like_counts.post=p.id LEFT JOIN comment_counts ON comment_counts.post=p.id
      LEFT JOIN image_rows ON image_rows.post=p.id
      LEFT JOIN mention_rows ON mention_rows.post=p.id
    ORDER BY p.created DESC,p.id DESC`, ...(viewer ? [JSON.stringify(ids), viewer] : [JSON.stringify(ids)])).all<Record<string, unknown>>();
  return {
    items: result.results.map((post) => ({
      ...post,
      isReview: Boolean(post.isReview),
      ...(viewer ? { likedByMe: Boolean(post.likedByMe), savedByMe: Boolean(post.savedByMe) } : {}),
      images: JSON.parse(String(post.images ?? "[]")),
      mentions: JSON.parse(String(post.mentions ?? "[]")),
      mentionDetails: JSON.parse(String(post.mentionDetails ?? "[]")),
    })),
    next,
    revision,
  } satisfies SharedFeedPage;
}
async function personalize(c: Parameters<typeof me>[0], items: Record<string, unknown>[]) {
  if (!items.length) return items;
  const ids = items.map((post) => post.id);
  const result = await stmt(c, `WITH requested(id) AS (SELECT CAST(value AS INTEGER) FROM json_each(?))
    SELECT p.id,EXISTS(SELECT 1 FROM likes l WHERE l.post=p.id AND l.member=?) likedByMe,
      EXISTS(SELECT 1 FROM saved_posts s WHERE s.post=p.id AND s.member=?) savedByMe
    FROM requested x JOIN posts p ON p.id=x.id`, JSON.stringify(ids), me(c), me(c)).all<Record<string, unknown>>();
  const byId = new Map(result.results.map((item) => [item.id, item]));
  return items.map((post) => {
    const interaction = byId.get(post.id);
    return { ...post, likedByMe: Boolean(interaction?.likedByMe), savedByMe: Boolean(interaction?.savedByMe) };
  });
}
feed.get("/posts", async (c) => {
  const q = c.req.query(), cursor = q.cursor?.match(/^(\d{1,16})\.(\d{1,16})$/);
  if (q.cursor && !cursor) fail(400, "Cursor inválido");
  const requestedLimit = q.limit === undefined ? 10 : z.coerce.number().int().min(1).max(20).parse(q.limit);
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
  const state = await stmt(c, "SELECT revision,cleaned_at FROM feed_state WHERE id=1")
    .first<{ revision: number; cleaned_at: number }>();
  const revision = state?.revision ?? 0;
  if (state && state.cleaned_at < Date.now() / 1000 - 86400) {
    c.executionCtx.waitUntil(maintainFeed(c).catch(() => {}));
  }
  const start = performance.now();
  const cacheable = !cursor && !q.saved && !q.author && !q.game && !q.meeting && !q.externalGame && q.reviewsOnly !== "1"
    && (q.limit === undefined || q.limit === "10");
  const key = cacheable ? feedCacheKey(c, new URLSearchParams("limit=10"), revision) : null;
  const cache = key ? (globalThis.caches as CacheStorage & { default?: Cache }).default : undefined;
  if (key && cache) {
    try {
      const hit = await cache.match(key);
      if (hit) {
        const page = await hit.json() as SharedFeedPage;
        const items = await personalize(c, page.items);
        c.header("Server-Timing", "feed;dur=" + (performance.now() - start).toFixed(1) + ";desc=hit");
        c.header("X-Feed-Cache", "HIT");
        return c.json({ ...page, items });
      }
    } catch { /* Cache failure falls back to D1. */ }
  }
  const load = async (): Promise<SharedFeedPage> => {
    const args = [...(cursor ? [Number(cursor[1]), Number(cursor[2])] : []), ...buildFilterArgs()];
    const selected = await stmt(c, `SELECT p.id,p.created FROM posts p WHERE ${filters.join(" AND ")}
      ORDER BY p.created DESC,p.id DESC LIMIT ?`, ...args, requestedLimit + 1).all<{ id: number; created: number }>();
    const page = selected.results.slice(0, requestedLimit);
    const last = page.at(-1);
    const next = selected.results.length > requestedLimit && last ? last.created + "." + last.id : null;
    return sharedPage(c, page.map((post) => post.id), next, revision, key ? undefined : me(c));
  };
  function buildFilterArgs() {
    const offset = cursor ? 2 : 0;
    return args.slice(offset);
  }
  const queryKey = key?.url ?? "private:" + me(c) + ":" + new URL(c.req.url).pathname + new URL(c.req.url).search;
  let pending = feedInflight.get(queryKey);
  if (!pending) {
    pending = load();
    feedInflight.set(queryKey, pending);
  }
  let page: SharedFeedPage;
  try { page = await pending; }
  finally { if (feedInflight.get(queryKey) === pending) feedInflight.delete(queryKey); }
  if (key && cache) {
    try {
      const cached = new Response(JSON.stringify(page), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + feedCacheSeconds } });
      c.executionCtx.waitUntil(cache.put(key, cached).catch(() => {}));
    } catch { /* Cache is an optional optimization. */ }
  }
  const items = key ? await personalize(c, page.items) : page.items;
  c.header("Server-Timing", "feed;dur=" + (performance.now() - start).toFixed(1) + ";desc=" + (key ? "miss" : "bypass"));
  c.header("X-Feed-Cache", key ? "MISS" : "BYPASS");
  return c.json({ ...page, items });
});

async function maintainFeed(c: Parameters<typeof me>[0]) {
  const claimed = await stmt(c, "UPDATE feed_state SET cleaned_at=unixepoch() WHERE id=1 AND cleaned_at<? RETURNING id", Math.floor(Date.now() / 1000) - 86400).first();
  if (claimed) await c.env.DB.prepare("DELETE FROM feed_changes WHERE created<unixepoch()-2592000 OR id<(SELECT max(0,revision-5000) FROM feed_state WHERE id=1)").run();
}

feed.get("/posts/interactions", async (c) => {
  const ids = [...new Set((c.req.query("ids") ?? "").split(",").filter(Boolean).map((id) => z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(id)))].slice(0, 100);
  if (!ids.length) return c.json({ items: {} });
  const results = await stmt(c, `WITH requested(id) AS (SELECT CAST(value AS INTEGER) FROM json_each(?))
    SELECT p.id,EXISTS(SELECT 1 FROM likes l WHERE l.post=p.id AND l.member=?) likedByMe,
      EXISTS(SELECT 1 FROM saved_posts s WHERE s.post=p.id AND s.member=?) savedByMe
    FROM requested x JOIN posts p ON p.id=x.id`, JSON.stringify(ids), me(c), me(c)).all<Record<string, unknown>>();
  return c.json({ items: Object.fromEntries(results.results.map((row) => [row.id, {
    likedByMe: Boolean(row.likedByMe), savedByMe: Boolean(row.savedByMe),
  }])) });
});

feed.get("/posts/updates", async (c) => {
  const since = z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).parse(c.req.query("since") ?? "0");
  const state = await stmt(c, "SELECT revision,cleaned_at,(SELECT min(id) FROM feed_changes) floor FROM feed_state WHERE id=1")
    .first<{ revision: number; cleaned_at: number; floor: number | null }>();
  const revision = state?.revision ?? 0, floor = state?.floor ?? revision + 1;
  if (state && state.cleaned_at < Date.now() / 1000 - 86400) {
    c.executionCtx.waitUntil(maintainFeed(c).catch(() => {}));
  }
  if (since === revision) return c.json({ reset: false, revision, posts: [], deleted: [], hasMore: false });
  if (since < floor - 1 || since > revision) {
    const selected = await stmt(c, "SELECT id,created FROM posts ORDER BY created DESC,id DESC LIMIT 10").all<{ id: number; created: number }>();
    const last = selected.results.at(-1);
    const page = await sharedPage(c, selected.results.map((row) => row.id), selected.results.length === 10 && last ? last.created + "." + last.id : null, revision);
    return c.json({ reset: true, revision, posts: await personalize(c, page.items), deleted: [], next: page.next });
  }
  const changed = await stmt(c, `WITH changed(post,revision) AS (
      SELECT post,max(id) FROM feed_changes WHERE id>? GROUP BY post ORDER BY max(id) LIMIT 201
    ) SELECT changed.post,changed.revision,CASE WHEN posts.id IS NULL THEN 1 ELSE 0 END deleted
      FROM changed LEFT JOIN posts ON posts.id=changed.post ORDER BY changed.revision`, since)
    .all<{ post: number; revision: number; deleted: number }>();
  const hasMore = changed.results.length > 200, events = changed.results.slice(0, 200);
  const ids = events.filter((event) => !event.deleted).map((event) => event.post);
  const posts = await sharedPage(c, ids, null, revision);
  return c.json({ reset: false, revision: hasMore ? events.at(-1)?.revision ?? since : revision,
    posts: await personalize(c, posts.items), deleted: events.filter((event) => event.deleted).map((event) => event.post), hasMore });
});

feed.get("/posts/:id", async (c) => {
  const id = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(c.req.param("id"));
  const row = await sharedPage(c, [id], null, 0);
  const post = row.items[0];
  if (!post) fail(404, "Publicação ausente");
  const interaction = await stmt(c, `SELECT EXISTS(SELECT 1 FROM likes WHERE post=? AND member=?) likedByMe,
    EXISTS(SELECT 1 FROM saved_posts WHERE post=? AND member=?) savedByMe`, id, me(c), id, me(c)).first<Record<string, unknown>>();
  return c.json({ ...post, likedByMe: Boolean(interaction?.likedByMe), savedByMe: Boolean(interaction?.savedByMe) });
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
  const signature = await digest(JSON.stringify([p.body.trim().toLowerCase(), p.link, p.game, p.externalGame?.id]));
  const photoOnly = images.length > 0 && !p.body.trim() && !p.link;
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
    stmt(c, `INSERT INTO xp_award(member,kind,ref)
      SELECT p.author,?1,CASE WHEN ?2 THEN ?3 || ':' || (
        SELECT json_group_array(fingerprint) FROM (
          SELECT DISTINCT coalesce(i.xp_fingerprint,'id:' || i.id) fingerprint FROM images i WHERE i.post=p.id ORDER BY 1
        )
      ) ELSE ?3 END FROM posts p WHERE p.operation=?4`, images.length ? "photo" : "post", +photoOnly, signature, key),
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
feed.get("/posts/:id/comments", async (c) => {
  const { results } = await stmt(
    c,
    `SELECT c.id,c.post,c.author,c.body,c.created,c.parent,u.name authorName,m.nickname authorNickname,m.avatar authorAvatar,m.character authorCharacter,
      (SELECT kind FROM comment_reactions WHERE comment=c.id AND member=?) myReaction,
      (SELECT json_group_object(kind,total) FROM (SELECT kind,count(*) total FROM comment_reactions WHERE comment=c.id GROUP BY kind)) reactionCounts,
      (SELECT json_group_array(json_object('kind',r.kind,'name',coalesce(json_extract(m.profile,'$.name'),u.name),'member',m.id)) FROM comment_reactions r JOIN members m ON m.id=r.member JOIN user u ON u.id=m.id WHERE r.comment=c.id) reactionMembers
      FROM comments c JOIN members m ON m.id=c.author JOIN user u ON u.id=m.id WHERE c.post=? AND c.id<? ORDER BY c.id DESC LIMIT 30`,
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
  const input = await body(c, z.strictObject({ body: note.min(1), parent: z.number().int().positive().nullable().optional(), mentions: z.array(z.string().max(80)).max(8).default([]), requestId: z.uuid().optional() }));
  const post = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(c.req.param("id")), author = me(c), parent = input.parent ?? null;
  const operation = input.requestId ? author + ":" + post + ":" + input.requestId : crypto.randomUUID();
  const fingerprint = await digest(post + ":" + input.body.trim().toLowerCase());
  const [, , , created, totals] = await c.env.DB.batch<{ id: number; comments: number }>([
    stmt(c, `INSERT INTO comments(post,author,body,parent,operation)
      SELECT ?,?,?,?,? WHERE ? IS NULL OR EXISTS(SELECT 1 FROM comments root WHERE root.id=? AND root.post=? AND root.parent IS NULL)
      ON CONFLICT DO NOTHING`, post, author, input.body, parent, operation, parent, parent, post),
    stmt(c, `INSERT INTO comment_mentions(comment,member)
      SELECT c.id,m.id FROM comments c JOIN members m ON m.status='active' AND m.id IN (SELECT value FROM json_each(?))
      WHERE c.operation=? AND m.id<>? AND changes()=1 ON CONFLICT DO NOTHING`, JSON.stringify(input.mentions), operation, author),
    stmt(c, `INSERT INTO xp_award(member,kind,ref) SELECT c.author,'comment',? FROM comments c
      JOIN posts p ON p.id=c.post AND p.author<>c.author WHERE c.operation=?`, fingerprint, operation),
    stmt(c, "SELECT id FROM comments WHERE operation=? AND author=? AND post=?", operation, author, post),
    stmt(c, "SELECT count(*) comments FROM comments WHERE post=?", post),
  ]);
  if (!created.results.length) fail(404, "Publicação ou comentário de origem indisponível");
  return c.json({ ...created.results[0], comments: totals.results[0]?.comments ?? 0 });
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
feed.delete("/comments/:id", async (c) => {
  const deleted = await stmt(c, "DELETE FROM comments WHERE id=? AND (author=? OR ?='admin') RETURNING id,post", c.req.param("id"), me(c), c.get("member").role).first<{ id: number; post: number }>();
  if (!deleted) fail(404, "Comentário ausente");
  const post = deleted.post;
  const count = await stmt(c, "SELECT count(*) comments FROM comments WHERE post=?", post).first<{ comments: number }>();
  return c.json({ id: deleted.id, comments: count?.comments ?? 0 });
});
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
