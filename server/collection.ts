import { collectionMetadata } from "./catalog";
import { z } from "zod";
import { me, router, stmt } from "./core";

export const collection = router();
// All personal signals belong to the session; no caller-supplied owner is accepted.
collection.get("/collection", async (c) => {
  const { filter, before, counts } = z.object({
    filter: z.enum(["all", "want", "favorite", "playing", "played", "finished", "rated", "reviewed"]).default("all"),
    before: z.coerce.number().int().default(Number.MAX_SAFE_INTEGER),
    counts: z.enum(["0", "1"]).default("1"),
  }).parse(c.req.query());
  const source = `WITH listed AS (
    SELECT coalesce(s.external_id,i.game) game, CASE WHEN s.external_id IS NULL THEN i.provider ELSE 'igdb' END provider,
      max(i.title) title,max(i.cover) cover FROM game_lists l JOIN game_list_items i ON i.list=l.id
      LEFT JOIN game_sources s ON i.provider='club' AND s.game=i.game AND s.provider='igdb'
      WHERE l.owner=?1 GROUP BY 1,2
  ), ids(external_id) AS (
    SELECT game FROM listed WHERE provider='igdb'
    UNION
    SELECT external_id FROM personal_games WHERE member=?1 AND provider='igdb' AND (status IS NOT NULL OR favorite=1 OR wishlist=1)
    UNION SELECT external_id FROM game_ratings WHERE member=?1 AND provider='igdb'
    UNION SELECT external_id FROM game_reviews WHERE member=?1 AND provider='igdb'
  ), local_ranked AS (
    SELECT g.id game,c.id cycle,g.title,json_extract(g.details,'$.cover') cover,
      CASE p.status WHEN 'tried' THEN 'played' WHEN 'playing' THEN 'playing' WHEN 'finished' THEN 'finished' END status,
      p.score rating,row_number() OVER(PARTITION BY g.id ORDER BY c.month DESC) sequence
    FROM cycle_participation p JOIN cycles c ON c.id=p.cycle JOIN games g ON g.id=c.game
    WHERE p.member=?1 AND (p.status IN ('tried','playing','finished') OR p.score IS NOT NULL)
      AND NOT EXISTS(SELECT 1 FROM game_sources s WHERE s.game=g.id AND s.provider='igdb')
  ), local_ids AS (
    SELECT game FROM listed WHERE provider='club'
    UNION SELECT game FROM local_ranked WHERE sequence=1
    UNION SELECT external_id FROM personal_games WHERE member=?1 AND provider='club' AND (favorite=1 OR wishlist=1)
  ), entries AS (SELECT ids.external_id cursor,ids.external_id id,'igdb' provider,NULL cycle,coalesce(g.title,li.title,'Jogo IGDB #'||ids.external_id) title,
    coalesce(json_extract(g.details,'$.cover'),li.cover) cover,p.status,coalesce(p.wishlist,0) wishlist,
    coalesce(p.favorite,0) favorite,r.score rating,v.post review
    FROM ids LEFT JOIN listed li ON li.provider='igdb' AND li.game=ids.external_id
    LEFT JOIN personal_games p ON p.external_id=ids.external_id AND p.member=?1 AND p.provider='igdb'
    LEFT JOIN game_sources s ON s.external_id=ids.external_id AND s.provider='igdb'
    LEFT JOIN games g ON g.id=s.game
    LEFT JOIN game_ratings r ON r.external_id=ids.external_id AND r.member=?1 AND r.provider='igdb'
    LEFT JOIN game_reviews v ON v.external_id=ids.external_id AND v.member=?1 AND v.provider='igdb'
    UNION ALL SELECT -g.id,g.id,'club',l.cycle,g.title,json_extract(g.details,'$.cover'),l.status,
      coalesce(p.wishlist,0),coalesce(p.favorite,0),l.rating,NULL
    FROM local_ids i JOIN games g ON g.id=i.game
    LEFT JOIN local_ranked l ON l.game=g.id AND l.sequence=1
    LEFT JOIN personal_games p ON p.member=?1 AND p.provider='club' AND p.external_id=g.id)`;
  const conditions = { all: "1", want: "(wishlist=1 OR status='want')", favorite: "favorite=1", playing: "status='playing'", played: "status IN ('played','finished')", finished: "status='finished'", rated: "rating IS NOT NULL", reviewed: "review IS NOT NULL" };
  const pageSql = `SELECT * FROM entries WHERE ${conditions[filter]} AND cursor<?2 ORDER BY cursor DESC LIMIT 25`;
  const totalsSql = `SELECT count(*) "all",coalesce(sum(wishlist=1 OR status='want'),0) want,
    coalesce(sum(favorite=1),0) favorite,coalesce(sum(status='playing'),0) playing,
    coalesce(sum(status IN ('played','finished')),0) played,coalesce(sum(status='finished'),0) finished,
    coalesce(sum(rating IS NOT NULL),0) rated,coalesce(sum(review IS NOT NULL),0) reviewed FROM entries`;
  type Row = { cursor: number; id: number; provider: string; cover: string | null; title: string };
  let rows: Record<string, unknown>[];
  let totals: Record<string, number> | undefined;
  if (counts === "0") {
    rows = (await stmt(c, source + " " + pageSql, me(c), before).all()).results;
  } else {
    // One materialized projection serves both the bounded page and the totals.
    const summary = await stmt(c, `${source.replace("entries AS (", "entries AS MATERIALIZED (")},
      page AS (${pageSql}), totals AS (${totalsSql})
      SELECT (SELECT json_group_array(json_object('cursor',cursor,'id',id,'provider',provider,'cycle',cycle,
        'title',title,'cover',cover,'status',status,'wishlist',wishlist,'favorite',favorite,'rating',rating,'review',review)) FROM page) items,
        json_object('all',"all",'want',want,'favorite',favorite,'playing',playing,'played',played,
          'finished',finished,'rated',rated,'reviewed',reviewed) counts FROM totals`,
      me(c), before).first<{ items: string; counts: string }>();
    rows = JSON.parse(summary?.items ?? "[]");
    totals = summary ? JSON.parse(summary.counts) : undefined;
  }
  const items = rows.slice(0, 24) as Row[];
  const missing = items.filter(game => game.provider === "igdb" && !game.cover);
  if (missing.length) {
    try {
      const metadata = await collectionMetadata(c, missing.map(game => game.id));
      for (const game of missing) {
        const detail = metadata.find(entry => entry.id === game.id);
        if (detail) { game.cover = detail.cover ?? null; game.title = detail.title; }
      }
    } catch { /* Personal records remain available when optional metadata is unavailable. */ }
  }
  return c.json({ items, next: rows.length > 24 ? items.at(-1)?.cursor : null, counts: totals });
});
