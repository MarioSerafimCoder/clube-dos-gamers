import { Miniflare, convertV4MiniflareOptions } from "miniflare";

const mf = new Miniflare(convertV4MiniflareOptions({
  modules: true,
  script: "export default { fetch() { return new Response('benchmark') } }",
  d1Databases: ["DB"],
  bindings: {},
}));
try {
  const db = await mf.getD1Database("DB");
  await db.batch([
    "CREATE TABLE user(id TEXT PRIMARY KEY,name TEXT NOT NULL)" ,
    "CREATE TABLE members(id TEXT PRIMARY KEY,nickname TEXT,profile TEXT NOT NULL DEFAULT '{}',avatar INTEGER,character TEXT)" ,
    "CREATE TABLE games(id INTEGER PRIMARY KEY,title TEXT NOT NULL)" ,
    `CREATE TABLE posts(id INTEGER PRIMARY KEY,author TEXT,body TEXT,link TEXT,game INTEGER,meeting INTEGER,spoiler INTEGER,pinned INTEGER,created INTEGER,game_provider TEXT,external_game_id INTEGER,activity_kind TEXT,activity_ref TEXT,activity_title TEXT)`,
    "CREATE INDEX feed_order ON posts(pinned DESC,id DESC)",
    "CREATE INDEX posts_author ON posts(author,id)",
    "CREATE INDEX posts_game ON posts(game,id)",
    "CREATE INDEX posts_meeting ON posts(meeting,id)",
    "CREATE TABLE game_reviews(post INTEGER PRIMARY KEY,score INTEGER)",
    "CREATE TABLE likes(post INTEGER,member TEXT,PRIMARY KEY(post,member)) WITHOUT ROWID",
    "CREATE TABLE comments(id INTEGER PRIMARY KEY,post INTEGER,author TEXT,body TEXT,created INTEGER,parent INTEGER)",
    "CREATE INDEX comments_post ON comments(post,id)",
    "CREATE TABLE post_reactions(post INTEGER,member TEXT,kind TEXT,created INTEGER,PRIMARY KEY(post,member)) WITHOUT ROWID",
    "CREATE INDEX post_reactions_post ON post_reactions(post,kind,created DESC)",
    "CREATE TABLE saved_posts(member TEXT,post INTEGER,created INTEGER,PRIMARY KEY(member,post)) WITHOUT ROWID",
    "CREATE INDEX saved_posts_recent ON saved_posts(member,created DESC)",
    "CREATE TABLE images(id INTEGER PRIMARY KEY,post INTEGER)",
    "CREATE INDEX images_post ON images(post)",
    "CREATE TABLE mentions(post INTEGER,member TEXT,PRIMARY KEY(post,member)) WITHOUT ROWID",
  ].map((sql) => db.prepare(sql)));

  const sizes = [{ posts: 100, members: 10 }, { posts: 1_000, members: 25 }, { posts: 10_000, members: 100 }, { posts: 50_000, members: 500 }];
  const memberRows = Array.from({ length: 500 }, (_, i) => {
    const id = "m" + String(i + 1).padStart(4, "0");
    return [db.prepare("INSERT INTO user VALUES(?,?)").bind(id, "Member " + (i + 1)),
      db.prepare("INSERT INTO members(id,nickname,profile,avatar,character) VALUES(?,?,?,NULL,?)").bind(id, "player" + (i + 1), JSON.stringify({ name: "Player " + (i + 1) }), "{}")];
  }).flat();
  for (let start = 0; start < memberRows.length; start += 100)
    await db.batch(memberRows.slice(start, start + 100));
  await db.prepare("INSERT INTO games VALUES(1,'Synthetic game')").run();

  const oldSql = `SELECT p.id,p.author,p.body,p.link,p.game,p.meeting,p.spoiler,p.pinned,p.created,
    p.game_provider gameProvider,p.external_game_id externalGameId,p.activity_kind activityKind,p.activity_ref activityRef,p.activity_title activityTitle,
    (SELECT score FROM game_reviews WHERE post=p.id) reviewScore,EXISTS(SELECT 1 FROM game_reviews WHERE post=p.id) isReview,
    (SELECT count(*) FROM likes WHERE post=p.id) likes,EXISTS(SELECT 1 FROM likes WHERE post=p.id AND member=?) likedByMe,
    (SELECT count(*) FROM comments WHERE post=p.id) comments,(SELECT kind FROM post_reactions WHERE post=p.id AND member=?) myReaction,
    (SELECT json_group_object(kind,total) FROM (SELECT kind,count(*) total FROM post_reactions WHERE post=p.id GROUP BY kind)) reactionCounts,
    (SELECT json_group_array(json_object('kind',r.kind,'name',coalesce(json_extract(m.profile,'$.name'),u.name),'member',m.id)) FROM post_reactions r JOIN members m ON m.id=r.member JOIN user u ON u.id=m.id WHERE r.post=p.id) reactionMembers,
    EXISTS(SELECT 1 FROM saved_posts WHERE post=p.id AND member=?) savedByMe,
    (SELECT json_group_array(id) FROM images WHERE post=p.id) images,(SELECT json_group_array(member) FROM mentions WHERE post=p.id) mentions
    FROM posts p ORDER BY p.created DESC,p.id DESC LIMIT 21`;
  const selectIdsSql = "SELECT p.id,p.created FROM posts p ORDER BY p.created DESC,p.id DESC LIMIT 11";
  const sharedSql = `WITH requested(id) AS (SELECT CAST(value AS INTEGER) FROM json_each(?)),
    like_counts(post,total) AS (SELECT l.post,count(*) FROM requested r CROSS JOIN likes l WHERE l.post=r.id GROUP BY l.post),
    comment_counts(post,total) AS (SELECT x.post,count(*) FROM requested r CROSS JOIN comments x WHERE x.post=r.id GROUP BY x.post),
    reaction_rows(post,kind,total) AS (SELECT r.post,r.kind,count(*) FROM requested x CROSS JOIN post_reactions r WHERE r.post=x.id GROUP BY r.post,r.kind),
    reactions(post,counts) AS (SELECT post,json_group_object(kind,total) FROM reaction_rows GROUP BY post),
    image_rows(post,ids) AS (SELECT i.post,json_group_array(i.id) FROM requested r CROSS JOIN images i WHERE i.post=r.id GROUP BY i.post),
    mention_rows(post,ids,details) AS (SELECT x.post,json_group_array(x.member),json_group_array(json_object('id',x.member,'name',coalesce(m.nickname,u.name)))
      FROM requested requested_post CROSS JOIN mentions x JOIN members m ON m.id=x.member JOIN user u ON u.id=m.id
      WHERE x.post=requested_post.id GROUP BY x.post)
    SELECT p.id,p.author,p.body,p.link,p.game,p.meeting,p.spoiler,p.pinned,p.created,p.game_provider gameProvider,p.external_game_id externalGameId,
      p.activity_kind activityKind,p.activity_ref activityRef,p.activity_title activityTitle,gr.score reviewScore,gr.post isReview,
      coalesce(like_counts.total,0) likes,coalesce(comment_counts.total,0) comments,coalesce(reactions.counts,'{}') reactionCounts,
      coalesce(image_rows.ids,'[]') images,coalesce(mention_rows.ids,'[]') mentions,coalesce(mention_rows.details,'[]') mentionDetails,
      u.name authorName,m.nickname authorNickname,m.avatar authorAvatar,m.character authorCharacter,g.title gameTitle
    FROM requested r CROSS JOIN posts p ON p.id=r.id JOIN members m ON m.id=p.author JOIN user u ON u.id=m.id
      LEFT JOIN games g ON g.id=p.game LEFT JOIN game_reviews gr ON gr.post=p.id LEFT JOIN like_counts ON like_counts.post=p.id
      LEFT JOIN comment_counts ON comment_counts.post=p.id LEFT JOIN reactions ON reactions.post=p.id
      LEFT JOIN image_rows ON image_rows.post=p.id LEFT JOIN mention_rows ON mention_rows.post=p.id
    ORDER BY p.created DESC,p.id DESC`;
  const personalSql = `WITH requested(id) AS (SELECT CAST(value AS INTEGER) FROM json_each(?))
    SELECT p.id,EXISTS(SELECT 1 FROM likes l WHERE l.post=p.id AND l.member=?) likedByMe,
      EXISTS(SELECT 1 FROM saved_posts s WHERE s.post=p.id AND s.member=?) savedByMe,
      (SELECT kind FROM post_reactions r WHERE r.post=p.id AND r.member=?) myReaction FROM requested x CROSS JOIN posts p ON p.id=x.id`;
  const member = "m0001";
  const metrics = (result) => ({ duration: result.meta?.duration ?? 0, rows: result.meta?.rows_read ?? 0 });
  const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

  const report = [];
  for (const { posts: count, members } of sizes) {
    await db.prepare("DROP INDEX IF EXISTS idx_feed_chronological").run();
    await db.batch(["DELETE FROM posts", "DELETE FROM game_reviews", "DELETE FROM likes", "DELETE FROM comments",
      "DELETE FROM post_reactions", "DELETE FROM saved_posts", "DELETE FROM images", "DELETE FROM mentions"].map((sql) => db.prepare(sql)));
    for (let start = 1; start <= count; start += 100) {
      const end = Math.min(count, start + 100);
      const batch = [];
      for (let id = start; id < end; id++) {
        const author = "m" + String((id % members) + 1).padStart(4, "0");
        batch.push(db.prepare("INSERT INTO posts VALUES(?,?,?,?,NULL,NULL,0,0,?,NULL,NULL,NULL,NULL,NULL)").bind(id, author,
          "Synthetic post " + id + " with a reusable content payload for measuring the shared feed projection.", null, 1_700_000_000 + Math.floor(id / 3)));
        if (id % 3 === 0) batch.push(db.prepare("INSERT INTO likes VALUES(?,?)").bind(id, id % 93 === 0 ? member : "m0002"));
        if (id % 5 === 0) batch.push(db.prepare("INSERT INTO comments VALUES(?,?,?,?,?,NULL)").bind(id, id, "m0002", "Synthetic comment", 1_700_000_000));
        if (id % 4 === 0) batch.push(db.prepare("INSERT INTO post_reactions VALUES(?,?,?,?)").bind(id, id % 37 === 0 ? member : "m0003", "nostalgia", 1_700_000_000));
        if (id % 20 === 0) batch.push(db.prepare("INSERT INTO images VALUES(?,?)").bind(id, id));
        if (id % 25 === 0) batch.push(db.prepare("INSERT INTO mentions VALUES(?,?)").bind(id, "m0002"));
        if (id % 10 === 0) batch.push(db.prepare("INSERT INTO game_reviews VALUES(?,?)").bind(id, 4));
        if (id % 53 === 0) batch.push(db.prepare("INSERT INTO saved_posts VALUES(?,?,?)").bind(member, id, 1_700_000_000));
      }
      await db.batch(batch);
    }

    const oldDurations = [], newDurations = [];
    let oldMetrics, newMetrics, oldItems, newItems;
    for (let run = 0; run < 5; run++) {
      const start = performance.now();
      const old = await db.prepare(oldSql).bind(member, member, member).all();
      oldItems = old.results.slice(0, 20);
      oldDurations.push(performance.now() - start);
      oldMetrics = metrics(old);
    }
    const oldPlan = await db.prepare("EXPLAIN QUERY PLAN " + oldSql).bind(member, member, member).all();
    await db.prepare("DROP INDEX IF EXISTS feed_order").run();
    await db.prepare("CREATE INDEX IF NOT EXISTS idx_feed_chronological ON posts(created DESC,id DESC)").run();
    const newPlan = await db.prepare("EXPLAIN QUERY PLAN " + selectIdsSql).all();
    const sharedPlan = await db.prepare("EXPLAIN QUERY PLAN " + sharedSql).bind(JSON.stringify([count])).all();
    for (let run = 0; run < 5; run++) {
      const start = performance.now();
      const ids = await db.prepare(selectIdsSql).all();
      const first = ids.results.slice(0, 10);
      const shared = await db.prepare(sharedSql).bind(JSON.stringify(first.map((post) => post.id))).all();
      const individual = await db.prepare(personalSql).bind(JSON.stringify(first.map((post) => post.id)), member, member, member).all();
      newItems = shared.results.map((post) => {
        const row = individual.results.find((item) => item.id === post.id);
        return { ...post, likedByMe: Boolean(row?.likedByMe), savedByMe: Boolean(row?.savedByMe), myReaction: row?.myReaction ?? null };
      });
      newDurations.push(performance.now() - start);
      newMetrics = [metrics(ids), metrics(shared), metrics(individual)].reduce((total, item) => ({ duration: total.duration + item.duration, rows: total.rows + item.rows }), { duration: 0, rows: 0 });
    }
    if (newItems.some((post, i) => i && (newItems[i - 1].created < post.created || newItems[i - 1].created === post.created && newItems[i - 1].id < post.id)))
      throw new Error("A ordenação cronológica não é determinística");
    report.push({
      posts: count, members, pageSize: { before: oldItems.length, after: newItems.length },
      old: { medianMs: +median(oldDurations).toFixed(3), d1DurationMs: +oldMetrics.duration.toFixed(3), rowsRead: oldMetrics.rows, payloadBytes: Buffer.byteLength(JSON.stringify(oldItems)) },
      new: { medianMs: +median(newDurations).toFixed(3), rowsRead: newMetrics.rows, d1DurationMs: +newMetrics.duration.toFixed(3), payloadBytes: Buffer.byteLength(JSON.stringify(newItems)) },
      queryPlan: { before: oldPlan.results.map((row) => row.detail), afterPageIds: newPlan.results.map((row) => row.detail), afterProjection: sharedPlan.results.map((row) => row.detail) },
      heapUsedMiB: +(process.memoryUsage().heapUsed / 1048576).toFixed(1),
    });
  }
  console.log(JSON.stringify({ environment: "Miniflare D1 in-memory, synthetic fixture, 5 repeated reads", report }, null, 2));
} finally {
  await mf.dispose();
}
