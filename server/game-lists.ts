import { z } from "zod";
import { id } from "../shared/contracts";
import { gameListInput, gameListItemInput, type GameList, type GameListItem } from "../shared/game-lists";
import { before, body, fail, me, router, stmt } from "./core";

export const gameLists = router();
const fields = `l.id,l.owner,l.name,l.description,l.ordered,l.shared,l.created,l.revision,
  (SELECT count(*) FROM game_list_items WHERE list=l.id) count,
  (SELECT json_group_array(cover) FROM (
    SELECT cover FROM game_list_items WHERE list=l.id AND cover IS NOT NULL ORDER BY position,id LIMIT 4
  )) covers`;
type ListRow = Omit<GameList, "ordered" | "shared" | "covers"> & { ordered: number; shared: number; covers: string };
const format = (row: ListRow): GameList => ({
  ...row, ordered: Boolean(row.ordered), shared: Boolean(row.shared), covers: JSON.parse(row.covers) as string[],
});

gameLists.get("/game-lists", async (c) => {
  const club = c.req.query("scope") === "club";
  const { results } = await stmt(c, `SELECT ${fields} FROM game_lists l JOIN members m ON m.id=l.owner
    WHERE l.id<? AND ${club ? "l.shared=1 AND m.status='active'" : "l.owner=?"} ${c.req.query("owner") ? "AND l.owner=?" : ""} ORDER BY l.id DESC LIMIT 31`,
    before(c), ...(club ? [] : [me(c)]), ...(c.req.query("owner") ? [c.req.query("owner")!] : []),
  ).all<ListRow>();
  const page = results.slice(0, 30);
  return c.json({ items: page.map(format), next: results.length > 30 ? page.at(-1)?.id ?? null : null });
});

gameLists.get("/game-lists/:id", async (c) => {
  const key = id.parse(Number(c.req.param("id")));
  const [list, items] = await c.env.DB.batch([
    stmt(c, `SELECT ${fields} FROM game_lists l JOIN members m ON m.id=l.owner
      WHERE l.id=? AND (l.owner=? OR (l.shared=1 AND m.status='active'))`, key, me(c)),
    stmt(c, `SELECT i.id,i.provider,i.game,i.title,i.cover,coalesce(p.favorite,0) favorite,
      coalesce(p.wishlist=1 OR p.status='want',0) saved FROM game_list_items i JOIN game_lists l ON l.id=i.list
      LEFT JOIN game_sources s ON i.provider='club' AND s.provider='igdb' AND s.game=i.game
      LEFT JOIN personal_games p ON p.member=?2 AND p.provider=CASE WHEN s.external_id IS NULL THEN i.provider ELSE 'igdb' END
        AND p.external_id=coalesce(s.external_id,i.game)
      JOIN members m ON m.id=l.owner WHERE l.id=?1 AND (l.owner=?2 OR (l.shared=1 AND m.status='active'))
      ORDER BY CASE WHEN l.ordered=0 THEN i.title END COLLATE NOCASE,i.position,i.id LIMIT 100`, key, me(c)),
  ]);
  const row = list.results[0] as ListRow | undefined;
  if (!row) fail(404, "Lista indisponível");
  return c.json({ ...format(row), items: items.results as GameListItem[] });
});

gameLists.post("/game-lists", async (c) => {
  const list = await body(c, gameListInput);
  const row = await stmt(c, `INSERT INTO game_lists(owner,name,description,ordered,shared)
    SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM game_lists WHERE owner=?)<100 RETURNING id`,
    me(c), list.name, list.description, +list.ordered, +list.shared, me(c)).first();
  if (!row) fail(409, "Limite de 100 listas atingido");
  return c.json(row, 201);
});

gameLists.put("/game-lists/:id", async (c) => {
  const list = await body(c, gameListInput.extend({ revision: id }));
  const row = await stmt(c, `UPDATE game_lists SET name=?,description=?,ordered=?,shared=?,revision=revision+1
    WHERE id=? AND owner=? AND revision=? RETURNING revision`,
    list.name, list.description, +list.ordered, +list.shared, c.req.param("id"), me(c), list.revision).first();
  if (!row) fail(409, "A lista mudou ou está indisponível");
  return c.json(row);
});

gameLists.delete("/game-lists/:id", async (c) => {
  const row = await stmt(c, "DELETE FROM game_lists WHERE id=? AND owner=? RETURNING id", c.req.param("id"), me(c)).first();
  if (!row) fail(404, "Lista indisponível");
  return c.json(row);
});

gameLists.post("/game-lists/:id/items", async (c) => {
  const item = await body(c, gameListItemInput);
  const key = id.parse(Number(c.req.param("id")));
  let { title, cover } = item;
  if (item.provider === "club") {
    const game = await stmt(c, "SELECT title,json_extract(details,'$.cover') cover FROM games WHERE id=?", item.game)
      .first<{ title: string; cover: string | null }>();
    if (!game) fail(404, "Jogo ausente");
    ({ title, cover } = game);
  }
  const row = await stmt(c, `INSERT INTO game_list_items(list,provider,game,title,cover,position)
    SELECT l.id,?,?,?,?,
      coalesce((SELECT max(position) FROM game_list_items WHERE list=l.id),0)+1
    FROM game_lists l WHERE l.id=? AND l.owner=? AND (SELECT count(*) FROM game_list_items WHERE list=l.id)<100
    AND NOT EXISTS(
      SELECT 1 FROM game_list_items current JOIN game_sources source ON source.provider='igdb'
      WHERE current.list=l.id AND (
        (?='igdb' AND source.external_id=? AND current.provider='club' AND current.game=source.game)
        OR (?='club' AND source.game=? AND current.provider='igdb' AND current.game=source.external_id)
      )
    ) ON CONFLICT(list,provider,game) DO NOTHING RETURNING id`,
    item.provider, item.game, title, cover, key, me(c), item.provider, item.game, item.provider, item.game).first();
  if (!row) fail(409, "O jogo já está na lista ou a lista está indisponível ou cheia");
  return c.json(row, 201);
});

gameLists.put("/game-lists/:id/order", async (c) => {
  const key = id.parse(Number(c.req.param("id")));
  const { items } = await body(c, z.strictObject({
    items: z.array(id).max(100).refine((values) => new Set(values).size === values.length),
  }));
  const result = await stmt(c, `WITH ordering AS (SELECT value id,key+1 position FROM json_each(?1))
    UPDATE game_list_items SET position=(SELECT position FROM ordering WHERE ordering.id=game_list_items.id)
    WHERE list=?2 AND EXISTS(SELECT 1 FROM game_lists WHERE id=?2 AND owner=?3 AND ordered=1)
      AND (SELECT count(*) FROM game_list_items WHERE list=?2)=json_array_length(?1)
      AND (SELECT count(*) FROM game_list_items JOIN ordering USING(id) WHERE list=?2)=json_array_length(?1)`,
    JSON.stringify(items), key, me(c)).run();
  if (!result.meta.changes) fail(409, "A ordem não corresponde aos jogos da lista");
  return c.json({ id: key });
});

gameLists.delete("/game-lists/:id/items/:item", async (c) => {
  const row = await stmt(c, `DELETE FROM game_list_items WHERE id=? AND list=?
    AND EXISTS(SELECT 1 FROM game_lists WHERE id=game_list_items.list AND owner=?) RETURNING id`,
    c.req.param("item"), c.req.param("id"), me(c)).first();
  if (!row) fail(404, "Jogo indisponível na lista");
  return c.json(row);
});
