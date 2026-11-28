import { z } from "zod";
import { id } from "../shared/contracts";
import { journalFields, type JournalEntry, type JournalInput } from "../shared/journal";
import { body, fail, me, router, stmt, type C } from "./core";

export const journal = router();
const fields = `j.id,j.owner,j.game,j.external_id externalId,j.title,j.platform,j.genre,j.started,
  j.duration,j.progress,j.objective,j.experience,j.remarks,j.rating,j.status,j.shared,j.revision,
  (SELECT json_group_array(image) FROM journal_images WHERE session=j.id) images`;
type EntryRow = Omit<JournalEntry, "shared" | "images"> & { shared: number; images: string };
const format = (row: EntryRow): JournalEntry => ({
  ...row, shared: Boolean(row.shared), images: JSON.parse(row.images) as number[],
});

journal.get("/journal", async (c) => {
  const club = c.req.query("scope") === "club";
  const cursor = z.string().regex(/^\d{1,15}\.\d{1,16}$/).optional().parse(c.req.query("before"));
  const [started, key] = cursor ? cursor.split(".").map(Number) : [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
  const where = club ? "j.shared=1 AND m.status='active'" : "j.owner=?3";
  const { results } = await stmt(c, `SELECT ${fields} FROM journal_sessions j
    JOIN members m ON m.id=j.owner WHERE ${where}
    AND (j.started,j.id)<(?1,?2) ORDER BY j.started DESC,j.id DESC LIMIT 21`,
    ...(club ? [started, key] : [started, key, me(c)]),
  ).all<EntryRow>();
  const page = results.slice(0, 20);
  const last = page.at(-1);
  return c.json({ items: page.map(format), next: results.length > 20 && last ? last.started + "." + last.id : null });
});

journal.get("/journal/stats", async (c) => {
  const grouping = "coalesce('club:'||g.id,'igdb:'||j.external_id,'title:'||lower(trim(j.title)))";
  const [totals, platforms, genres] = await c.env.DB.batch([
    stmt(c, `SELECT coalesce(sum(j.duration),0) seconds,count(*) sessions,
      count(DISTINCT date(j.started,'unixepoch','-3 hours')) days,
      count(DISTINCT CASE WHEN j.status IN ('playing','played','finished','replaying') THEN ${grouping} END) played,
      count(DISTINCT CASE WHEN j.status='finished' THEN ${grouping} END) finished
      FROM journal_sessions j LEFT JOIN game_sources s ON s.provider='igdb' AND s.external_id=j.external_id
      LEFT JOIN games g ON g.id=coalesce(j.game,s.game) WHERE j.owner=? AND j.duration IS NOT NULL`, me(c)),
    ...["platform", "genre"].map((field) => stmt(c, `SELECT ${field} label,sum(duration) seconds
      FROM journal_sessions WHERE owner=? AND duration IS NOT NULL AND ${field}<>''
      GROUP BY lower(${field}) ORDER BY seconds DESC LIMIT 10`, me(c))),
  ]);
  return c.json({ ...(totals.results[0] as object), platforms: platforms.results, genres: genres.results });
});

journal.get("/journal/timer", async (c) => {
  const row = await stmt(c, `SELECT ${fields} FROM journal_sessions j WHERE j.owner=? AND j.duration IS NULL`, me(c)).first<EntryRow>();
  return c.json(row ? format(row) : null);
});

async function store(c: C, input: JournalInput, entry?: { key: number; revision: number }) {
  const now = Math.floor(Date.now() / 1000);
  if (input.game && input.externalId) fail(400, "Escolha apenas uma ficha de jogo");
  if (input.duration === null && input.shared) fail(400, "Encerre a sessão antes de compartilhar");
  if (input.started > now + 60 || (input.duration !== null && input.started + input.duration > now + 60))
    fail(400, "Confira o horário e a duração da sessão");
  const operation = crypto.randomUUID();
  const values = [
    input.game, input.externalId, input.title, input.platform, input.genre, input.started, input.duration,
    input.progress, input.objective, input.experience, input.remarks, input.rating, input.status, +input.shared, operation,
  ];
  const write = entry
    ? stmt(c, `UPDATE journal_sessions SET (game,external_id,title,platform,genre,started,duration,progress,objective,
        experience,remarks,rating,status,shared,operation)=(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?),revision=revision+1
        WHERE id=? AND owner=? AND revision=? RETURNING id,revision`, ...values, entry.key, me(c), entry.revision)
    : stmt(c, `INSERT INTO journal_sessions(game,external_id,title,platform,genre,started,duration,progress,objective,
        experience,remarks,rating,status,shared,operation,owner) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id,revision`, ...values, me(c));
  const [result] = await c.env.DB.batch([
    write,
    stmt(c, "DELETE FROM journal_images WHERE session=(SELECT id FROM journal_sessions WHERE operation=?)", operation),
    stmt(c, `INSERT INTO journal_images(session,image) SELECT j.id,i.value
       FROM journal_sessions j,json_each(?) i WHERE j.operation=?`, JSON.stringify(input.images), operation),
  ]);
  if (!result.results.length) fail(409, "A sessão mudou. Reabra o registro antes de editar.");
  return c.json(result.results[0], entry ? 200 : 201);
}

journal.post("/journal", async (c) => store(c, await body(c, journalFields)));
journal.put("/journal/:id", async (c) => {
  const { revision, ...input } = await body(c, journalFields.extend({ revision: id }));
  return store(c, input, { key: id.parse(Number(c.req.param("id"))), revision });
});
journal.get("/journal/:id", async (c) => {
  const row = await stmt(c, `SELECT ${fields} FROM journal_sessions j JOIN members m ON m.id=j.owner
    WHERE j.id=? AND (j.owner=? OR (j.shared=1 AND m.status='active'))`, c.req.param("id"), me(c)).first<EntryRow>();
  if (!row) fail(404, "Sessão ausente");
  return c.json(format(row));
});
journal.delete("/journal/:id", async (c) => {
  const result = await stmt(c, "DELETE FROM journal_sessions WHERE id=? AND owner=? RETURNING id", c.req.param("id"), me(c)).first();
  if (!result) fail(404, "Sessão ausente");
  return c.json(result);
});
