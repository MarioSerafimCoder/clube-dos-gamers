import { z } from "zod";
import { id } from "../shared/contracts";
import { admin, body, fail, router, stmt, type C } from "./core";

export const catalog = router();
const name = z.object({ name: z.string() });
const image = z.object({ image_id: z.string().regex(/^[a-z0-9]+$/) });
const record = z.object({
  id, name: z.string().min(1),
  first_release_date: z.number().int().optional(),
  summary: z.string().optional(),
  alternative_names: z.array(name).optional(),
  platforms: z.array(name.extend({ id })).optional(),
  genres: z.array(name).optional(),
  franchises: z.array(name).optional(),
  cover: image.optional(),
  screenshots: z.array(image).optional(),
  artworks: z.array(image).optional(),
  involved_companies: z.array(z.object({
    company: name, developer: z.boolean().optional(), publisher: z.boolean().optional(),
  })).optional(),
  game_type: z.object({ type: z.string() }).optional(),
  parent_game: z.object({ id, name: z.string(), first_release_date: z.number().optional() }).optional(),
  version_parent: z.object({ id, name: z.string() }).optional(),
  url: z.string().url().refine((url) => new URL(url).origin === "https://www.igdb.com").optional(),
});
const fields = "id,name,first_release_date,summary,alternative_names.name,platforms.id,platforms.name,genres.name,franchises.name,cover.image_id,screenshots.image_id,artworks.image_id,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,game_type.type,parent_game.id,parent_game.name,parent_game.first_release_date,version_parent.id,version_parent.name,url";
const enabled = (c: C) => Boolean(c.env.IGDB_CLIENT_ID && c.env.IGDB_CLIENT_SECRET);
const yearLimit = (c: C) => {
  const year = Number(c.env.IGDB_MAX_YEAR);
  return Number.isInteger(year) && year >= 1950 && year <= 2100 ? year : 2006;
};
let token: { value: string; client: string; until: number } | undefined;
const queries = new Map<string, { data: unknown; until: number }>();

async function authenticate(c: C, client: string) {
  if (token?.client === client && token.until > Date.now()) return token.value;
  const response = await upstream("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: client, client_secret: c.env.IGDB_CLIENT_SECRET!, grant_type: "client_credentials",
    }),
  });
  if (!response.ok) fail(503, "Autenticação IGDB indisponível");
  const result = z.object({ access_token: z.string(), expires_in: z.number().positive() })
    .safeParse(await response.json().catch(() => null));
  if (!result.success) fail(503, "Resposta de autenticação inválida");
  token = { value: result.data.access_token, client, until: Date.now() + (result.data.expires_in - 30) * 1000 };
  return token.value;
}
async function upstream(url: string, options: RequestInit) {
  try {
    return await fetch(url, { ...options, signal: AbortSignal.timeout(4500) });
  } catch {
    fail(503, "IGDB temporariamente indisponível");
  }
}
async function query<T>(c: C, endpoint: "games" | "platforms", request: string, schema: z.ZodType<T>, fresh = false) {
  if (!enabled(c)) fail(503, "IGDB ainda não configurada");
  const client = c.env.IGDB_CLIENT_ID!;
  const key = client + ":" + endpoint + ":" + request;
  const hit = queries.get(key);
  if (!fresh && hit && hit.until > Date.now()) return hit.data as T;
  const permit = () => stmt(c, `INSERT INTO provider_limits VALUES('igdb',?,1)
    ON CONFLICT(provider) DO UPDATE SET window=excluded.window,hits=CASE
    WHEN provider_limits.window=excluded.window THEN hits+1 ELSE 1 END
    WHERE provider_limits.window<>excluded.window OR hits<3 RETURNING hits`, Math.floor(Date.now() / 1000)).first();
  const fetchData = async (value: string) => {
    if (!(await permit())) fail(429, "Muitas consultas ao catálogo. Tente novamente em instantes.");
    return upstream("https://api.igdb.com/v4/" + endpoint, {
      method: "POST", body: request,
      headers: { "Client-ID": client, Authorization: "Bearer " + value },
    });
  };
  let value = await authenticate(c, client);
  let response = await fetchData(value);
  if (response.status === 401) {
    if (token?.value === value) token = undefined;
    value = await authenticate(c, client);
    response = await fetchData(value);
  }
  if (response.status === 429) fail(429, "IGDB está limitando as buscas. Tente novamente em instantes.");
  if (!response.ok) fail(503, "IGDB temporariamente indisponível");
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) fail(503, "Resposta inesperada do catálogo");
  if (queries.size >= 96) queries.delete(queries.keys().next().value!);
  queries.set(key, { data: parsed.data, until: Date.now() + 300000 });
  return parsed.data;
}
const retro = (c: C) => "first_release_date < " + Date.UTC(yearLimit(c) + 1, 0, 1) / 1000;
const imageURL = (id?: string, size = "cover_big") =>
  id ? `https://images.igdb.com/igdb/image/upload/t_${size}/${id}.jpg` : undefined;
function item(row: z.infer<typeof record>) {
  const release = row.first_release_date === undefined ? undefined : new Date(row.first_release_date * 1000);
  return {
    id: row.id, title: row.name,
    year: release?.getUTCFullYear(), release: release?.toISOString().slice(0, 10),
    alternatives: row.alternative_names?.map((n) => n.name) ?? [],
    platforms: row.platforms?.map((n) => n.name) ?? [],
    genres: row.genres?.map((n) => n.name) ?? [],
    franchises: row.franchises?.map((n) => n.name) ?? [],
    publishers: row.involved_companies?.filter((n) => n.publisher).map((n) => n.company.name) ?? [],
    developers: row.involved_companies?.filter((n) => n.developer).map((n) => n.company.name) ?? [],
    category: row.game_type?.type,
    parent: row.parent_game ?? row.version_parent,
    synopsis: row.summary, source: row.url,
    cover: imageURL(row.cover?.image_id),
    screenshots: row.screenshots?.slice(0, 8).map((n) => imageURL(n.image_id, "screenshot_med")) ?? [],
    artworks: row.artworks?.slice(0, 8).map((n) => imageURL(n.image_id, "screenshot_med")) ?? [],
  };
}
async function detail(c: C, game: number, fresh = false) {
  const [row] = await query(c, "games", `fields ${fields}; where id = ${game} & ${retro(c)}; limit 1;`, z.array(record), fresh);
  if (!row) fail(404, "Jogo fora do recorte ou indisponível");
  return item(row);
}
catalog.get("/catalog", (c) => c.json({ enabled: enabled(c), maxYear: yearLimit(c) }));
catalog.get("/catalog/search", async (c) => {
  const search = z.string().trim().min(2).max(70).parse(c.req.query("q"));
  const term = search.replace(/[\p{C}"\\;]/gu, " ").replace(/\s+/g, " ").trim();
  if (term.length < 2) fail(400, "Informe pelo menos dois caracteres");
  const filter = z.coerce.number().int().positive().max(100000).optional().parse(c.req.query("platform"));
  const platform = filter ? " & platforms = (" + filter + ")" : "";
  const rows = await query(c, "games", `search "${term}"; fields ${fields}; where ${retro(c)}${platform}; limit 12;`, z.array(record));
  return c.json(rows.map(item));
});
catalog.get("/catalog/platforms", async (c) => c.json(
  await query(c, "platforms", "fields id,name; sort name asc; limit 500;", z.array(name.extend({ id }))),
));
catalog.get("/catalog/games/:id", async (c) => c.json(await detail(c, id.parse(Number(c.req.param("id"))))));
catalog.get("/catalog/games/:id/refresh", async (c) => {
  admin(c);
  return c.json(await detail(c, id.parse(Number(c.req.param("id"))), true));
});
catalog.post("/catalog/import", async (c) => {
  const { externalId } = await body(c, z.object({ externalId: id }));
  const lookup = "SELECT game AS id FROM game_sources WHERE provider='igdb' AND external_id=?";
  const existing = await stmt(c, lookup, externalId).first();
  if (existing) return c.json(existing);
  const entry = await detail(c, externalId);
  if (!entry.year || entry.year < 1950) fail(409, "Jogo sem ano de lançamento válido");
  const metadata = JSON.stringify({ ...entry, syncSource: "IGDB", developer: entry.developers.join(", ").slice(0, 120) });
  const result = await c.env.DB.batch([
    stmt(c, `INSERT INTO games(title,platform,genre,year,details)
      SELECT ?,?,?,?,? WHERE NOT EXISTS (${lookup})`,
      entry.title.slice(0, 120), entry.platforms[0]?.slice(0, 120) ?? "", entry.genres[0]?.slice(0, 120) ?? "", entry.year, metadata, externalId),
    stmt(c, "INSERT INTO game_sources SELECT 'igdb',?,last_insert_rowid() WHERE changes()=1", externalId),
    stmt(c, lookup, externalId),
  ]);
  return c.json(result[2].results[0]);
});
