import { z } from "zod";
import { id } from "../shared/contracts";
import type { Memory, MemoryAlbum, MemoryOptions } from "../shared/memories";
import { before, body, fail, me, router, stmt, type C } from "./core";

export const memories = router();
memories.get("/memories/options", async (c) => {
  const [albums, meetings, games] = await c.env.DB.batch([
    stmt(c, `SELECT a.id,a.owner,a.title,a.description,a.created,
      (SELECT image FROM memory_album_images ai JOIN images i ON i.id=ai.image JOIN posts p ON p.id=i.post WHERE ai.album=a.id AND p.spoiler=0 ORDER BY ai.featured DESC,ai.image DESC LIMIT 1) cover
      FROM memory_albums a ORDER BY a.id DESC LIMIT 50`),
    stmt(c, `SELECT m.id,m.title,
      (SELECT i.id FROM posts p JOIN images i ON i.post=p.id WHERE p.meeting=m.id AND p.spoiler=0 ORDER BY i.id DESC LIMIT 1) cover
      FROM meetings m WHERE EXISTS(SELECT 1 FROM posts p JOIN images i ON i.post=p.id WHERE p.meeting=m.id AND p.spoiler=0)
      ORDER BY m.starts DESC LIMIT 40`),
    stmt(c, `SELECT g.id,g.title FROM games g WHERE EXISTS(
      SELECT 1 FROM posts p JOIN images i ON i.post=p.id WHERE p.game=g.id AND p.spoiler=0)
      ORDER BY g.title LIMIT 80`),
  ]);
  return c.json({ albums: albums.results, meetings: meetings.results, games: games.results } as MemoryOptions);
});

memories.get("/memories", async (c) => {
  const inputs = z.object({ album: z.coerce.number().int().positive().optional(),
    meeting: z.coerce.number().int().positive().optional(), game: z.coerce.number().int().positive().optional(),
    member: z.string().max(80).optional(), period: z.string().regex(/^\d{4}(-(?:0[1-9]|1[0-2]))?$/).optional(),
    special: z.literal("1").optional(),
  }).parse(c.req.query());
  const filters: string[] = ["i.id<?", "p.spoiler=0"];
  const values: unknown[] = [before(c)];
  if (inputs.album) { filters.push("a.album=?"); values.push(inputs.album); }
  if (inputs.game) { filters.push("p.game=?"); values.push(inputs.game); }
  if (inputs.meeting) { filters.push("p.meeting=?"); values.push(inputs.meeting); }
  if (inputs.member) {
    filters.push("(p.author=? OR EXISTS(SELECT 1 FROM mentions WHERE post=p.id AND member=?))");
    values.push(inputs.member, inputs.member);
  }
  if (inputs.period) {
    const [year, month] = inputs.period.split("-").map(Number);
    const range = month ? [Date.UTC(year, month - 1, 1, 3), Date.UTC(year, month, 1, 3)] : [Date.UTC(year, 0, 1, 3), Date.UTC(year + 1, 0, 1, 3)];
    filters.push("p.created>=? AND p.created<?"); values.push(...range.map((item) => item / 1000));
  }
  if (inputs.special) filters.push("p.pinned=1");
  const { results } = await stmt(c, `SELECT i.id,p.id post,p.author,substr(p.body,1,240) caption,p.created,
    p.meeting,m.title meetingTitle,p.game,g.title gameTitle,${inputs.album ? "a.featured" : "p.pinned"} featured,
    (SELECT json_group_array(member) FROM mentions WHERE post=p.id) participants
    FROM images i JOIN posts p ON p.id=i.post
    LEFT JOIN meetings m ON m.id=p.meeting LEFT JOIN games g ON g.id=p.game
    ${inputs.album ? "JOIN memory_album_images a ON a.image=i.id" : ""}
    WHERE ${filters.join(" AND ")} ORDER BY i.id DESC LIMIT 31`, ...values).all<Memory>();
  return c.json({ items: results.slice(0, 30), next: results.length > 30 ? results[29].id : null });
});

const albumShape = z.strictObject({
  title: z.string().trim().min(1).max(80), description: z.string().trim().max(300),
  images: z.array(id).max(80).refine((items) => new Set(items).size === items.length),
  featured: id.nullable(),
}).refine((album) => !album.featured || album.images.includes(album.featured));
async function writeAlbum(c: C, update?: number) {
  const input = await body(c, albumShape);
  const images = JSON.stringify(input.images);
  const operation = crypto.randomUUID();
  const visible = "(SELECT count(*) FROM images WHERE post IS NOT NULL AND id IN (SELECT value FROM json_each(?)))=?";
  const write = update
    ? stmt(c, `UPDATE memory_albums SET title=?,description=?,operation=? WHERE id=? AND owner=? AND ${visible} RETURNING id`,
      input.title, input.description, operation, update, me(c), images, input.images.length)
    : stmt(c, `INSERT INTO memory_albums(owner,title,description,operation) SELECT ?,?,?,?
      WHERE (SELECT count(*) FROM memory_albums WHERE owner=?)<30 AND ${visible} RETURNING id`,
      me(c), input.title, input.description, operation, me(c), images, input.images.length);
  const [saved] = await c.env.DB.batch<Pick<MemoryAlbum, "id">>([
    write,
    stmt(c, "DELETE FROM memory_album_images WHERE album=(SELECT id FROM memory_albums WHERE operation=?)", operation),
    stmt(c, `INSERT INTO memory_album_images(album,image,featured)
      SELECT a.id,i.value,coalesce(i.value=?,0) FROM memory_albums a,json_each(?) i WHERE a.operation=?`,
      input.featured, images, operation),
  ]);
  if (!saved.results.length) fail(409, "Álbum ou fotos indisponíveis");
  return c.json(saved.results[0], update ? 200 : 201);
}
memories.post("/memories/albums", (c) => writeAlbum(c));
memories.put("/memories/albums/:id", (c) => writeAlbum(c, id.parse(Number(c.req.param("id")))));
memories.delete("/memories/albums/:id", async (c) => {
  const record = await stmt(c, "DELETE FROM memory_albums WHERE id=? AND owner=? RETURNING id", c.req.param("id"), me(c)).first();
  if (!record) fail(404, "Álbum ausente");
  return c.json(record);
});

memories.get("/memories/albums/:id", async (c) => {
  const key = id.parse(Number(c.req.param("id")));
  const [album, images] = await c.env.DB.batch([
    stmt(c, "SELECT id,owner,title,description,created FROM memory_albums WHERE id=?", key),
    stmt(c, "SELECT image,featured FROM memory_album_images WHERE album=? ORDER BY image DESC", key),
  ]);
  if (!album.results.length) fail(404, "Álbum indisponível");
  return c.json({ ...(album.results[0] as object), images: images.results });
});
