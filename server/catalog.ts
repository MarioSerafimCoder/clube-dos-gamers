import { nominationStatus } from "./nominations";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { id, note, personalGameStatus, short } from "../shared/contracts";
import { admin, body, digest, fail, me, one, router, stmt, type C } from "./core";
import { catalogSchema, catalogValidity, normalizeCatalogTerm, youtubeVideoId, type CatalogVideo, type CatalogImage, type CatalogMedia } from "../shared/catalog-cache";
import { horizontalImages, videoKind } from "../shared/catalog-media";
import { youtubeDiagnostic, youtubeVideos } from "./catalog-youtube";

export const catalog = router();
const name = z.object({ name: z.string() });
const namedId = name.extend({ id });
const image = z.object({ image_id: z.string().regex(/^[a-z0-9]+$/), width: z.number().positive().optional(), height: z.number().positive().optional() });
// Expanded references can include entries whose nested records are unavailable.
function optionalList<T>(schema: z.ZodType<T>) {
  return z.array(z.unknown()).optional().catch(undefined).transform((entries) =>
    entries?.flatMap((entry) => {
      const parsed = schema.safeParse(entry);
      return parsed.success ? [parsed.data] : [];
    }),
  );
}
const relatedRecord = z.object({
  id,
  name: z.string(),
  first_release_date: z.number().int().optional().catch(undefined),
  platforms: optionalList(namedId),
  cover: image.optional().catch(undefined),
});
const record = z.object({
  id,
  name: z.string().min(1),
  first_release_date: z.number().int().optional().catch(undefined),
  summary: z.string().optional().catch(undefined),
  storyline: z.string().optional().catch(undefined),
  alternative_names: optionalList(name),
  platforms: optionalList(namedId),
  genres: optionalList(namedId),
  themes: optionalList(namedId),
  franchises: optionalList(name),
  involved_companies: optionalList(z.object({
    company: name,
    developer: z.boolean().optional(),
    publisher: z.boolean().optional(),
  })),
  game_modes: optionalList(name),
  game_type: z.object({ id, type: z.string() }).optional().catch(undefined),
  parent_game: z.object({ id, name: z.string(), first_release_date: z.number().optional() }).optional().catch(undefined),
  version_parent: z.object({ id, name: z.string() }).optional().catch(undefined),
  cover: image.optional().catch(undefined),
  screenshots: optionalList(image),
  artworks: optionalList(image),
  videos: optionalList(z.object({ name: z.string().optional().catch(undefined), video_id: z.string().regex(youtubeVideoId) })),
  similar_games: optionalList(relatedRecord),
  rating: z.number().optional().catch(undefined),
  rating_count: z.number().int().optional().catch(undefined),
  aggregated_rating: z.number().optional().catch(undefined),
  aggregated_rating_count: z.number().int().optional().catch(undefined),
  total_rating: z.number().optional().catch(undefined),
  total_rating_count: z.number().int().optional().catch(undefined),
  url: z.string().url().refine((url) => URL.canParse(url) && new URL(url).origin === "https://www.igdb.com").optional().catch(undefined),
});
const gameFields = "id,name,first_release_date,platforms.id,platforms.name,genres.id,genres.name,themes.id,themes.name,cover.image_id,rating,rating_count,total_rating,total_rating_count";
const detailFields = "id,name,first_release_date,summary,storyline,alternative_names.name,platforms.id,platforms.name,genres.id,genres.name,themes.id,themes.name,franchises.name,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,game_modes.name,game_type.id,game_type.type,parent_game.id,parent_game.name,parent_game.first_release_date,version_parent.id,version_parent.name,cover.image_id,screenshots.image_id,screenshots.width,screenshots.height,artworks.image_id,artworks.width,artworks.height,similar_games.id,similar_games.name,similar_games.first_release_date,similar_games.platforms.id,similar_games.platforms.name,similar_games.cover.image_id,rating,rating_count,aggregated_rating,aggregated_rating_count,total_rating,total_rating_count,url";
const detailVideoFields = ",videos.name,videos.video_id";
const enabled = (c: C) => Boolean(c.env.IGDB_CLIENT_ID && c.env.IGDB_CLIENT_SECRET);
const yearLimit = (c: C) => {
  const year = Number(c.env.IGDB_MAX_YEAR);
  return Number.isInteger(year) && year >= 1950 && year <= 2100 ? year : 2006;
};
let token: { value: string; client: string; until: number } | undefined;
const queries = new Map<string, { data: unknown; until: number }>();
const pending = new Map<string, Promise<unknown>>();

async function authenticate(c: C, client: string) {
  if (token?.client === client && token.until > Date.now()) return token.value;
  const response = await upstream("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: client,
      client_secret: c.env.IGDB_CLIENT_SECRET!,
      grant_type: "client_credentials",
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
class FailedIgdbQuery extends HTTPException {
  constructor() {
    super(503, { message: "IGDB temporariamente indisponível" });
  }
}
type Endpoint = "games" | "platforms" | "genres" | "themes" | "multiquery" | "popularity_primitives" | "artworks" | "screenshots" | "game_videos";
async function query<T>(c: C, endpoint: Endpoint, request: string, schema: z.ZodType<T>, fresh = false): Promise<T> {
  if (!enabled(c)) fail(503, "IGDB ainda não configurada");
  const client = c.env.IGDB_CLIENT_ID!;
  const key = client + ":" + endpoint + ":" + request;
  const hit = queries.get(key);
  if (!fresh && hit && hit.until > Date.now()) return hit.data as T;
  const running = pending.get(key);
  if (!fresh && running) return running as Promise<T>;
  const work = (async () => {
    const edgeKey = new Request(new URL("/__igdb-cache/v1/" + await digest(key), c.req.url));
    const validity = endpoint === "multiquery" || endpoint === "platforms" ? catalogValidity.filters
      : request.includes(detailFields) && request.startsWith("fields ") ? catalogValidity.videos
        : endpoint === "popularity_primitives" ? catalogValidity.popularity : catalogValidity.search;
    if (!fresh) {
      try {
        const response = await (await caches.open("club-igdb-v1")).match(edgeKey);
        if (response) {
          const parsed = schema.safeParse(await response.json());
          if (parsed.success) return parsed.data;
        }
      } catch { /* Cache is optional. */ }
    }
    const permit = () => stmt(c, `INSERT INTO provider_limits VALUES('igdb',?,1)
      ON CONFLICT(provider) DO UPDATE SET window=excluded.window,hits=CASE
      WHEN provider_limits.window=excluded.window THEN hits+1 ELSE 1 END
      WHERE provider_limits.window<>excluded.window OR hits<3 RETURNING hits`, Math.floor(Date.now() / 1000)).first();
    const fetchData = async (value: string) => {
      let reserved = await permit();
      if (!reserved && ["artworks", "screenshots", "game_videos"].includes(endpoint)) {
        await new Promise(resolve => setTimeout(resolve, 1050));
        reserved = await permit();
      }
      if (!reserved) fail(429, "Muitas consultas ao catálogo. Tente novamente em instantes.");
      return upstream("https://api.igdb.com/v4/" + endpoint, {
        method: "POST",
        body: request,
        headers: { "Client-ID": client, Authorization: "Bearer " + value, Accept: "application/json" },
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
    if (!response.ok) {
      console.warn(JSON.stringify({ event: "igdb_query_failed", endpoint, status: response.status }));
      if (response.status === 400 || response.status === 422 || response.status >= 500) throw new FailedIgdbQuery();
      fail(503, "IGDB temporariamente indisponível");
    }
    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) fail(503, "Resposta inesperada do catálogo");
    if (queries.size >= 96) queries.delete(queries.keys().next().value!);
    queries.set(key, { data: parsed.data, until: Date.now() + Math.min(validity, 300000) });
    try {
      c.executionCtx.waitUntil(caches.open("club-igdb-v1").then((cache) => cache.put(edgeKey, Response.json(parsed.data, {
        headers: { "Cache-Control": "public, max-age=" + validity / 1000 },
      }))).catch(() => {}));
    } catch { /* Cache is optional. */ }
    return parsed.data;
  })();
  if (!fresh) pending.set(key, work);
  try {
    return await work;
  } finally {
    if (pending.get(key) === work) pending.delete(key);
  }
}

const imageURL = (id?: string, size = "cover_big") =>
  id ? `https://images.igdb.com/igdb/image/upload/t_${size}/${id}.jpg` : undefined;
const platformLabels: Record<number, string> = {
  4: "Nintendo 64", 6: "PC", 7: "PlayStation", 8: "PlayStation 2",
  11: "Xbox", 18: "NES", 19: "Super Nintendo", 21: "GameCube",
  22: "Game Boy Color", 23: "Dreamcast", 24: "Game Boy Advance",
  29: "Mega Drive", 32: "Sega Saturn", 33: "Game Boy", 52: "Arcade",
  59: "Atari 2600", 61: "Atari Lynx", 62: "Atari 7800", 64: "Master System",
  80: "Neo Geo AES",
};
const genreLabels: Record<string, string> = {
  action: "Ação", adventure: "Aventura", "role-playing (rpg)": "RPG",
  platform: "Plataforma", fighting: "Luta", racing: "Corrida",
  strategy: "Estratégia", sport: "Esporte", sports: "Esporte",
  puzzle: "Puzzle", simulation: "Simulação", shooter: "Tiro",
  "hack and slash/beat 'em up": "Hack and slash", "real time strategy (rts)": "Estratégia em tempo real",
  "turn-based strategy (tbs)": "Estratégia por turnos", "quiz/trivia": "Quiz",
  pinball: "Pinball", other: "Outros",
};
const themeLabels: Record<string, string> = {
  horror: "Terror", fantasy: "Fantasia", science_fiction: "Ficção científica",
  "science fiction": "Ficção científica", historical: "Histórico", survival: "Sobrevivência",
  stealth: "Furtividade", comedy: "Comédia", drama: "Drama", sandbox: "Sandbox",
  "open world": "Mundo aberto", warfare: "Guerra", mystery: "Mistério",
};
const portuguese = (value: string, labels: Record<string, string>) => labels[value.toLowerCase()] ?? value;
function item(row: z.infer<typeof record>) {
  const release = row.first_release_date === undefined ? undefined : new Date(row.first_release_date * 1000);
  const related = (row.similar_games ?? []).filter((game) => game.id !== row.id && game.first_release_date !== undefined);
  return {
    id: row.id,
    title: row.name,
    year: release?.getUTCFullYear(),
    release: release?.toISOString().slice(0, 10),
    alternatives: row.alternative_names?.map((n) => n.name) ?? [],
    platforms: row.platforms?.map((n) => n.name) ?? [],
    platformOptions: row.platforms?.map((n) => ({ id: n.id, name: platformLabels[n.id] ?? n.name })) ?? [],
    platformIds: row.platforms?.map((n) => n.id) ?? [],
    genres: row.genres?.map((n) => portuguese(n.name, genreLabels)) ?? [],
    genreOptions: row.genres?.map((n) => ({ id: n.id, name: portuguese(n.name, genreLabels) })) ?? [],
    genreIds: row.genres?.map((n) => n.id) ?? [],
    themes: row.themes?.map((n) => portuguese(n.name, themeLabels)) ?? [],
    themeOptions: row.themes?.map((n) => ({ id: n.id, name: portuguese(n.name, themeLabels) })) ?? [],
    themeIds: row.themes?.map((n) => n.id) ?? [],
    franchises: row.franchises?.map((n) => n.name) ?? [],
    publishers: row.involved_companies?.filter((n) => n.publisher).map((n) => n.company.name) ?? [],
    developers: row.involved_companies?.filter((n) => n.developer).map((n) => n.company.name) ?? [],
    modes: row.game_modes?.map((n) => n.name) ?? [],
    category: row.game_type?.type,
    parent: row.parent_game ?? row.version_parent,
    drawParent: row.version_parent?.id ?? (row.game_type?.type.toLowerCase() === "port" ? row.parent_game?.id : undefined),
    synopsis: row.summary,
    storyline: row.storyline,
    source: row.url,
    cover: imageURL(row.cover?.image_id),
    coverOriginal: imageURL(row.cover?.image_id, "original"),
    coverImageId: row.cover?.image_id,
    screenshots: row.screenshots?.slice(0, 8).map((n) => imageURL(n.image_id, "screenshot_med")) ?? [],
    artworks: row.artworks?.slice(0, 8).map((n) => imageURL(n.image_id, "screenshot_huge")) ?? [],
    similar: related.slice(0, 8).map((game) => ({
      id: game.id,
      title: game.name,
      year: new Date(game.first_release_date! * 1000).getUTCFullYear(),
      platforms: game.platforms?.map((platform) => platform.name) ?? [],
      cover: imageURL(game.cover?.image_id),
    })),
    externalRating: row.rating,
    externalRatingCount: row.rating_count ?? 0,
    criticRating: row.aggregated_rating,
    criticRatingCount: row.aggregated_rating_count ?? 0,
    combinedRating: row.total_rating,
    combinedRatingCount: row.total_rating_count ?? 0,
  };
}
function videoCandidates(videos: z.infer<typeof record>["videos"]): CatalogVideo[] {
  return [...new Map((videos ?? []).map(v => [v.video_id, {
    id: v.video_id, kind: videoKind(v.name ?? ""), source: "igdb" as const,
    thumbnail: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`, name: v.name, validated: false,
  }])).values()].filter(v => v.kind !== "video" && !/\b(review|mod|analysis)\b/i.test(v.name ?? ""))
    .sort((a, b) => (a.kind === "gameplay" ? 0 : /official.*trailer/i.test(a.name ?? "") ? 1 : 2) - (b.kind === "gameplay" ? 0 : /official.*trailer/i.test(b.name ?? "") ? 1 : 2));
}
function mediaImages(row: z.infer<typeof record>): CatalogImage[] {
  return (["artworks", "screenshots"] as const).flatMap(key => (row[key] ?? []).map(i => ({
    id: i.image_id, width: i.width ?? 0, height: i.height ?? 0,
    url: imageURL(i.image_id, "screenshot_huge")!, source: "igdb" as const,
    kind: key === "artworks" ? "artwork" as const : "screenshot" as const,
  })));
}
type PublicDetail = ReturnType<typeof item> & { video: CatalogVideo | null; videos: CatalogVideo[]; images: CatalogImage[]; banner?: string; media: CatalogMedia };
const detailPending = new Map<string, Promise<PublicDetail>>();
const mediaAllowed = (c: C) => Date.parse(c.env.CATALOG_FREE_VERIFIED_UNTIL ?? "") > Date.now();
async function saveDetail(c: C, entry: PublicDetail) {
  const now = Date.now();
  // This table accepts only normalized public metadata; no member fields are ever merged here.
  await c.env.DB.batch([
    stmt(c, `INSERT INTO catalog_metadata VALUES(?,?,?,?,?,?) ON CONFLICT(igdb_id) DO UPDATE SET
      schema_version=excluded.schema_version,payload=excluded.payload,updated=excluded.updated,expires=excluded.expires,accessed=excluded.accessed
      WHERE excluded.updated>=catalog_metadata.updated`, entry.id, catalogSchema, JSON.stringify(entry), now, entry.media.expires, now),
    stmt(c, `DELETE FROM catalog_metadata WHERE igdb_id IN (SELECT igdb_id FROM catalog_metadata ORDER BY accessed DESC LIMIT -1 OFFSET 1000)`),
    stmt(c, "DELETE FROM catalog_resolution WHERE lease_until<? AND retry_at<? AND igdb_id NOT IN (SELECT igdb_id FROM catalog_metadata)", now, now),
    stmt(c, "DELETE FROM catalog_provider_budget WHERE day<date('now','-8 days')"),
  ]);
  const edge = new Request(new URL("/__catalog/v5/" + yearLimit(c) + "/" + entry.id, c.req.url));
  await (await caches.open("club-catalog-v5")).put(edge, Response.json(entry, { headers: { "Cache-Control": "public, max-age=2592000" } })).catch(() => {});
}
async function resolveMedia(c: C, row: z.infer<typeof record>, base: PublicDetail, previous?: PublicDetail) {
  const now = Date.now();
  try {
    // Shared lease also prevents simultaneous discoveries in different Worker isolates.
    const lease = await stmt(c, `INSERT INTO catalog_resolution(igdb_id,lease_until) VALUES(?,?)
      ON CONFLICT(igdb_id) DO UPDATE SET lease_until=excluded.lease_until
      WHERE lease_until<? AND retry_at<=? RETURNING failures`, row.id, now + 30000, now, now).first<{ failures: number }>();
    if (!lease) return;
    try {
      for (const key of ["artworks", "screenshots"] as const) {
        if (!row[key]?.some(i => (i.width ?? 0) >= 640 && (i.width ?? 0) > (i.height ?? 0)) || row[key]?.some(i => !i.width || !i.height)) {
          row[key] = await query(c, key, `fields image_id,width,height; where game = ${row.id}; limit 30;`, z.array(image));
        }
      }
      if (!row.videos?.length) row.videos = await query(c, "game_videos", `fields name,video_id; where game = ${row.id}; limit 10;`, z.array(z.object({ name: z.string().optional(), video_id: z.string().regex(youtubeVideoId) })));
      const images = mediaImages(row);
      const primary = videoCandidates(row.videos);
      const result = await youtubeVideos(c, base, primary);
      const temporary = result.diagnostic === "youtube_temporary_failure" || result.diagnostic === "youtube_counter_unavailable";
      const deferred = !!result.diagnostic && !result.videos.some(video => video.kind === "gameplay");
      const videos = temporary && previous?.videos.length ? previous.videos : result.videos;
      const banner = horizontalImages(images)[0]?.url;
      const expires = now + (temporary ? 60000 : deferred || !banner || !videos.length ? catalogValidity.negative : catalogValidity.videos);
      const entry: PublicDetail = { ...base, images, banner, artworks: images.filter(i => i.kind === "artwork").map(i => i.url),
        screenshots: images.filter(i => i.kind === "screenshot").map(i => i.url), videos, video: videos[0] ?? null,
        media: { schema: catalogSchema, updated: now, expires, status: temporary || deferred ? "retry" : banner || videos.length ? "resolved" : "absent", diagnostic: result.diagnostic } };
      await saveDetail(c, entry);
      await stmt(c, "UPDATE catalog_resolution SET lease_until=0,failures=?,retry_at=? WHERE igdb_id=?", temporary ? lease.failures + 1 : 0, temporary ? now + 60000 : 0, row.id).run();
    } catch {
      const retryAt = now + Math.min(3600000, 30000 * 2 ** Math.min(lease.failures, 7));
      await stmt(c, "UPDATE catalog_resolution SET lease_until=0,failures=failures+1,retry_at=? WHERE igdb_id=?", retryAt, row.id).run();
      // Preserve existing successful metadata and media; a timeout is never absence.
      const preserved = previous ?? base;
      await saveDetail(c, { ...preserved, media: { ...preserved.media, status: "retry", retryAt, expires: retryAt, diagnostic: "igdb_temporary_failure" } });
    }
  } catch { /* Optional persistence/lease unavailable: no unbudgeted discovery. */ }
}
async function detail(c: C, game: number, fresh = false): Promise<PublicDetail> {
  const key = c.env.IGDB_CLIENT_ID + ":" + yearLimit(c) + ":" + game;
  const running = detailPending.get(key);
  if (running) return running;
  const work = (async (): Promise<PublicDetail> => {
    let previous: PublicDetail | undefined;
    if (!fresh) {
      const edge = new Request(new URL("/__catalog/v5/" + yearLimit(c) + "/" + game, c.req.url));
      try { previous = await (await (await caches.open("club-catalog-v5")).match(edge))?.json<PublicDetail>(); if (previous) c.header("X-Catalog-Cache", "L2"); } catch { /* Optional. */ }
      if (!previous && mediaAllowed(c)) try {
        const stored = await stmt(c, "SELECT payload,accessed FROM catalog_metadata WHERE igdb_id=? AND schema_version=?", game, catalogSchema).first<{ payload: string; accessed: number }>();
        if (stored) {
          c.header("X-Catalog-Cache", "L3");
          previous = JSON.parse(stored.payload);
          if (mediaAllowed(c)) {
            c.executionCtx.waitUntil((async () => {
              if (stored.accessed < Date.now() - catalogValidity.negative) await stmt(c, "UPDATE catalog_metadata SET accessed=? WHERE igdb_id=?", Date.now(), game).run();
              await (await caches.open("club-catalog-v5")).put(edge, Response.json(previous, { headers: { "Cache-Control": "public, max-age=2592000" } }));
            })().catch(() => {}));
          }
        }
      } catch { /* Migration absent: preserve core IGDB. */ }
      if (previous && (previous.id !== game || previous.media?.schema !== catalogSchema || !previous.year)) previous = undefined;
      if (previous && previous.media.expires > Date.now()) return previous;
    }
    const load = async () => {
      const [providerRow] = await query(c, "games", `fields ${detailFields}${detailVideoFields}; where id = ${game}; limit 1;`, z.array(record), fresh);
      if (!providerRow || providerRow.id !== game) fail(404, "Jogo fora do recorte ou indisponível");
      const row = structuredClone(providerRow);
      if (!previous) c.header("X-Catalog-Cache", "miss");
      const images = mediaImages(row);
      const videos = videoCandidates(row.videos);
      const now = Date.now();
      const allowed = mediaAllowed(c);
      const base: PublicDetail = { ...item(row), images, banner: horizontalImages(images)[0]?.url, videos, video: videos[0] ?? null,
        media: { schema: catalogSchema, updated: now, expires: now + (allowed ? 2000 : catalogValidity.negative), status: allowed ? "pending" : "retry",
          diagnostic: allowed ? youtubeDiagnostic(c) : "catalog_free_quota_unverified" } };
      if (allowed) c.executionCtx.waitUntil(resolveMedia(c, row, base, previous));
      return base;
    };
    if (previous) {
      if (!mediaAllowed(c)) return previous;
      const preserved = previous;
      c.executionCtx.waitUntil(load().catch(async () => {
        const retryAt = Date.now() + 30000;
        await saveDetail(c, { ...preserved, media: { ...preserved.media, status: "retry", retryAt, expires: retryAt, diagnostic: "igdb_temporary_failure" } });
      }).catch(() => {}));
      return { ...previous, media: { ...previous.media, status: "pending", expires: Date.now() + 2000 } };
    }
    return load();
  })();
  detailPending.set(key, work);
  try { return await work; } finally { if (detailPending.get(key) === work) detailPending.delete(key); }
}
async function displayDetail(c: C, game: number) {
  try {
    return await detail(c, game);
  } catch (error) {
    if (!(error instanceof FailedIgdbQuery)) throw error;
    const [row] = await query(c, "games", `fields ${gameFields},summary,storyline,url; where id = ${game}; limit 1;`, z.array(record));
    if (!row) fail(404, "Jogo fora do recorte ou indisponível");
    return { ...item(row), limited: true };
  }
}
export async function relatedCatalogGames(c: C, id: number) {
  const { title, similar } = await detail(c, id);
  return { title, similar };
}
const retro = (c: C) => "first_release_date < " + Date.UTC(yearLimit(c) + 1, 0, 1) / 1000;

const retroPlatformIds = [4, 6, 7, 8, 11, 18, 19, 21, 22, 23, 24, 29, 32, 33, 52, 59, 61, 62, 64, 80];
catalog.get("/catalog", (c) => c.json({ enabled: enabled(c), maxYear: yearLimit(c) }));
// Same-origin fallback for browsers or networks that reject the IGDB image CDN.
// This route runs behind active-member authentication and accepts only IGDB image IDs.
catalog.get("/catalog/cover/:size/:image", async (c) => {
  const { size, image } = c.req.param();
  if (!['cover_small', 'cover_big'].includes(size) || !/^[a-z0-9]{1,40}$/.test(image)) fail(404, "Capa inválida");
  const url = `https://images.igdb.com/igdb/image/upload/t_${size}/${image}.jpg`;
  const response = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: "follow" });
  if (!response.ok) return c.body(null, response.status === 404 ? 404 : 503);
  const type = response.headers.get("Content-Type") ?? "";
  const length = Number(response.headers.get("Content-Length") ?? 0);
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(type.toLowerCase()) || length > 2_000_000) fail(503, "Capa indisponível");
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > 2_000_000) fail(503, "Capa indisponível");
  return new Response(bytes, { headers: { "Content-Type": type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
});
catalog.get("/catalog/filters", async (c) => {
  const multiquery = `query platforms "platforms" { fields id,name; where id = (${retroPlatformIds.join(",")}); sort id asc; limit 100; };
    query genres "genres" { fields id,name; sort name asc; limit 100; };
    query themes "themes" { fields id,name; sort name asc; limit 100; };`;
  const result = await query(c, "multiquery", multiquery,
    z.array(z.object({ name: z.string(), result: z.array(z.unknown()) })),
  );
  const rows = (label: string) => result.find((entry) => entry.name === label)?.result ?? [];
  const platforms = z.array(namedId).parse(rows("platforms"))
    .map((entry) => ({ id: entry.id, name: platformLabels[entry.id] ?? entry.name }));
  const genres = z.array(namedId).parse(rows("genres"))
    .map((entry) => ({ id: entry.id, name: portuguese(entry.name, genreLabels) }));
  const themes = z.array(namedId).parse(rows("themes"))
    .map((entry) => ({ id: entry.id, name: portuguese(entry.name, themeLabels) }));
  return c.json({ platforms, genres, themes });
});
catalog.get("/catalog/platforms", async (c) => c.json(
  await query(c, "platforms", "fields id,name; sort name asc; limit 500;", z.array(namedId)),
));

function safeIds(value: string | undefined, label: string) {
  if (!value) return [];
  return [...new Set(value.split(",").map((part) => id.parse(Number(part))))]
    .slice(0, 10).sort((a, b) => a - b);
}
const orderSchema = z.enum(["popular", "rating", "rated", "newest", "oldest", "az", "za"]);
catalog.get("/catalog/explore", async (c) => {
  const q = c.req.query("q")?.trim() ?? "";
  if (q.length === 1 || q.length > 70) fail(400, "A busca deve ter entre 2 e 70 caracteres");
  const term = normalizeCatalogTerm(q);
  if (q && term.length < 2) fail(400, "Informe pelo menos dois caracteres");
  const platforms = safeIds(c.req.query("platforms"), "plataformas");
  const genres = safeIds(c.req.query("genres"), "gêneros");
  const themes = safeIds(c.req.query("themes"), "temas");
  const decade = c.req.query("decade");
  if (decade && !["1970", "1980", "1990", "2000"].includes(decade)) fail(400, "Década inválida");
  const year = c.req.query("year") ? z.coerce.number().int().min(1970).max(yearLimit(c)).parse(c.req.query("year")) : undefined;
  const from = c.req.query("from") ? z.coerce.number().int().min(1970).max(yearLimit(c)).parse(c.req.query("from")) : undefined;
  const to = c.req.query("to") ? z.coerce.number().int().min(1970).max(yearLimit(c)).parse(c.req.query("to")) : undefined;
  if (from && to && from > to) fail(400, "Intervalo de anos inválido");
  const order = orderSchema.parse(c.req.query("sort") ?? (term ? "popular" : "rated"));
  const offset = z.coerce.number().int().min(0).max(10000).parse(c.req.query("offset") ?? 0);
  const filters = [retro(c), "first_release_date != null"];
  if (platforms.length) filters.push("platforms = (" + platforms.join(",") + ")");
  if (genres.length) filters.push("genres = (" + genres.join(",") + ")");
  if (themes.length) filters.push("themes = (" + themes.join(",") + ")");
  const decadeStart = decade ? Number(decade) : undefined;
  const startYear = year ?? from ?? decadeStart;
  const endYear = year ?? to ?? (decadeStart === undefined ? undefined : Math.min(decadeStart + 9, yearLimit(c)));
  if (startYear !== undefined) filters.push("first_release_date >= " + Date.UTC(startYear, 0, 1) / 1000);
  if (endYear !== undefined) filters.push("first_release_date < " + Date.UTC(endYear + 1, 0, 1) / 1000);
  if (order === "rating") filters.push("rating != null");
  if (order === "rated") filters.push("rating_count > 0");
  const searchClause = term ? `search "${term}";` : "";
  const respond = async (entries: ReturnType<typeof item>[], next: string | null, metric: string) =>
    c.json({ items: c.req.query("metadata") === "1" ? entries : await decorate(c, entries), next, metric });
  if (order === "popular" && !term) {
    const size = 100;
    const block = Math.floor(offset / size) * size;
    const popularity = await query(c, "popularity_primitives",
      `fields game_id,value; where popularity_type = 1; sort value desc; limit ${size}; offset ${block};`,
      z.array(z.object({ id, game_id: id, value: z.number() })),
    );
    const remaining = popularity.slice(offset - block);
    const ids = [...new Set(remaining.map((entry) => entry.game_id))];
    if (!ids.length) return respond([], null, "igdb_visits");
    const rows = await query(c, "games",
      `fields ${gameFields}; where id = (${ids.join(",")}) & ${filters.join(" & ")}; limit ${size};`,
      z.array(record),
    );
    const rank = new Map(remaining.map((entry, index) => [entry.game_id, index]));
    const ordered = [...rows].sort((a, b) => (rank.get(a.id) ?? size) - (rank.get(b.id) ?? size));
    const cursor = ordered.length > 24 ? offset + rank.get(ordered[23].id)! + 1 : block + size;
    const next = cursor <= 10000 && (ordered.length > 24 || popularity.length === size) ? String(cursor) : null;
    return respond(ordered.slice(0, 24).map(item), next, "igdb_visits");
  }
  const sorts = {
    popular: "",
    rating: "sort rating desc;",
    rated: "sort rating_count desc;",
    newest: "sort first_release_date desc;",
    oldest: "sort first_release_date asc;",
    az: "sort name asc;",
    za: "sort name desc;",
  };
  const rows = await query(c, "games",
    `${searchClause} fields ${gameFields}; where ${filters.join(" & ")}; ${sorts[order]} limit 25; offset ${offset};`,
    z.array(record),
  );
  return respond(rows.slice(0, 24).map(item), rows.length === 25 && offset + 24 <= 10000 ? String(offset + 24) : null,
    order === "popular" ? "relevance" : order === "rated" ? "rating_count" : order);
});

async function personalStates(c: C, entries: number[]) {
  if (!entries.length) return {};
  const ids = JSON.stringify(entries);
  const [states, ratings] = await c.env.DB.batch([
    stmt(c, `SELECT ids.value external_id,p.status,p.wishlist,p.favorite,
      (SELECT c.id FROM cycles c JOIN game_sources g ON g.game=c.game AND g.provider='igdb'
        WHERE g.external_id=ids.value AND c.month<=strftime('%Y-%m','now','-3 hours') ORDER BY c.month DESC LIMIT 1) clubCycle
      FROM json_each(?2) ids LEFT JOIN personal_games p ON p.member=?1 AND p.provider='igdb' AND p.external_id=ids.value`, me(c), ids),
    stmt(c, "SELECT external_id,score FROM game_ratings WHERE member=? AND provider='igdb' AND external_id IN (SELECT value FROM json_each(?))", me(c), ids),
  ]);
  const stateById = new Map<number, Record<string, unknown>>((states.results as Record<string, unknown>[]).map((row) => [Number(row.external_id), row]));
  const ratingById = new Map<number, number>((ratings.results as Record<string, unknown>[]).map((row) => [Number(row.external_id), Number(row.score)]));
  return Object.fromEntries(entries.map((entry) => {
    const state = stateById.get(entry);
    return [entry, {
        status: state?.status ?? null,
        wishlist: Boolean(state?.wishlist),
        favorite: Boolean(state?.favorite),
        rating: ratingById.get(entry) ?? null,
        clubCycle: state?.clubCycle ?? null,
    }];
  }));
}
async function decorate(c: C, entries: ReturnType<typeof item>[]) {
  const states = await personalStates(c, entries.map((entry) => entry.id));
  return entries.map((entry) => ({ ...entry, personal: states[entry.id] }));
}

catalog.get("/catalog/search", async (c) => {
  const search = z.string().trim().min(2).max(70).parse(c.req.query("q"));
  const term = normalizeCatalogTerm(search);
  if (term.length < 2) fail(400, "Informe pelo menos dois caracteres");
  const filter = z.coerce.number().int().positive().max(100000).optional().parse(c.req.query("platform"));
  const platform = filter ? " & platforms = (" + filter + ")" : "";
  const fields = c.req.query("metadata") === "1" ? gameFields : detailFields;
  const rows = await query(c, "games", `search "${term}"; fields ${fields}; where first_release_date != null${platform}; limit 12;`, z.array(record));
  return c.json(rows.map(item));
});
catalog.get("/catalog/personal", async (c) => {
  const ids = z.array(id).max(192).parse((c.req.query("ids") ?? "").split(",").filter(Boolean).map(Number));
  return c.json(await personalStates(c, [...new Set(ids)]));
});
catalog.get("/catalog/games/:id/nomination", async (c) => {
  const external = id.parse(Number(c.req.param("id")));
  // The browser supplies its cached display metadata for a read-only preview.
  // Imports and nomination writes use trusted provider metadata or administrative evidence.
  const data = z.object({
    parent: z.coerce.number().int().positive().optional(),
    title: z.string().max(250).optional(),
    year: z.coerce.number().int().optional(),
  }).parse(c.req.query());
  const platformIds = z.array(id).max(80).parse((c.req.query("platforms") ?? "").split(",").filter(Boolean).map(Number));
  return c.json(await nominationStatus(c, { external, ...data, platformIds }));
});
catalog.get("/catalog/games/:id", async (c) => {
  const idValue = id.parse(Number(c.req.param("id")));
  if (c.req.query("metadata") === "1") return c.json(await displayDetail(c, idValue));
  const entry = c.req.query("personal") === "1" ? undefined : await displayDetail(c, idValue);
  const [stateRows, ratings, aggregates, reviews, myReview, experiences, clubCycles] = await c.env.DB.batch<Record<string, unknown>>([
    stmt(c, "SELECT status,wishlist,favorite,updated FROM personal_games WHERE member=? AND provider='igdb' AND external_id=?", me(c), idValue),
    stmt(c, "SELECT score FROM game_ratings WHERE member=? AND provider='igdb' AND external_id=?", me(c), idValue),
    stmt(c, "SELECT avg(score) average,count(*) count FROM game_ratings WHERE provider='igdb' AND external_id=?", idValue),
    stmt(c, "SELECT count(*) count FROM game_reviews WHERE provider='igdb' AND external_id=?", idValue),
    stmt(c, `SELECT gr.id,gr.post,gr.score,gr.created,gr.updated,p.body,p.spoiler
      FROM game_reviews gr JOIN posts p ON p.id=gr.post
      WHERE gr.member=? AND gr.provider='igdb' AND gr.external_id=?`, me(c), idValue),
    stmt(c, "SELECT id,status,occurred FROM game_experiences WHERE member=? AND provider='igdb' AND external_id=? ORDER BY occurred DESC,id DESC LIMIT 20", me(c), idValue),
    stmt(c, `SELECT c.id,c.month,
      (SELECT count(*) FROM official_cycle_participation p JOIN members m ON m.id=p.member AND m.status='active'
        WHERE p.cycle=c.id AND p.status IN ('playing','tried','finished')) played,
      (SELECT count(*) FROM official_cycle_participation p JOIN members m ON m.id=p.member AND m.status='active'
        WHERE p.cycle=c.id AND p.status='finished') finished
      FROM game_sources s JOIN cycles c ON c.game=s.game WHERE s.provider='igdb' AND s.external_id=?
      AND c.month<=strftime('%Y-%m','now','-3 hours') ORDER BY c.month DESC LIMIT 12`, idValue),
  ]);
  const state = stateRows.results[0], stats = aggregates.results[0];
  return c.json({
    ...entry,
    personal: { status: state?.status ?? null, wishlist: Boolean(state?.wishlist), favorite: Boolean(state?.favorite), rating: ratings.results[0]?.score ?? null },
    ratingAverage: stats?.average ?? null,
    ratingCount: Number(stats?.count ?? 0),
    reviewCount: Number(reviews.results[0]?.count ?? 0),
    myReview: myReview.results[0] ?? null,
    experiences: experiences.results,
    clubCycles: clubCycles.results,
  });
});
catalog.get("/catalog/games/:id/refresh", async (c) => {
  admin(c);
  return c.json(await detail(c, id.parse(Number(c.req.param("id"))), true));
});
catalog.on(["PUT", "PATCH"], "/catalog/games/:id/state", async (c) => {
  const externalId = id.parse(Number(c.req.param("id")));
  const schema = z.strictObject({ status: personalGameStatus.nullable(), wishlist: z.boolean(), favorite: z.boolean(),
    experience: z.enum(["played", "finished"]).nullable().optional() });
  const state = await body(c, c.req.method === "PATCH" ? schema.partial() : schema);
  const statements: D1PreparedStatement[] = [];
  // Repeated saves of the same progress must not mint duplicate history records.
  if (state.experience) statements.push(stmt(c,
    `INSERT INTO game_experiences(member,provider,external_id,status) SELECT ?1,'igdb',?2,?3
      WHERE NOT EXISTS(SELECT 1 FROM game_experiences WHERE member=?1 AND provider='igdb' AND external_id=?2 AND status=?3 AND id=(SELECT max(id) FROM game_experiences WHERE member=?1 AND provider='igdb' AND external_id=?2))`,
    me(c), externalId, state.experience));
  statements.push(stmt(c, `INSERT INTO personal_games(member,provider,external_id,status,wishlist,favorite)
    VALUES(?1,'igdb',?2,?3,?4,?5) ON CONFLICT(member,provider,external_id) DO UPDATE SET
    status=CASE WHEN ?6 THEN excluded.status WHEN ?7 AND personal_games.status='want' THEN NULL ELSE personal_games.status END,
    wishlist=CASE WHEN ?7 THEN excluded.wishlist ELSE personal_games.wishlist END,
    favorite=CASE WHEN ?8 THEN excluded.favorite ELSE personal_games.favorite END,updated=unixepoch()
    RETURNING status,wishlist,favorite,updated`, me(c), externalId, state.status ?? null, +(state.wishlist ?? false),
    +(state.favorite ?? false), +('status' in state), +('wishlist' in state), +('favorite' in state)));
  const result = await c.env.DB.batch<Record<string, unknown>>(statements);
  const row = result.at(-1)!.results[0];
  return c.json({ ...row, wishlist: Boolean(row.wishlist), favorite: Boolean(row.favorite) });
});
catalog.delete("/catalog/games/:id/state", (c) => one(
  c,
  "DELETE FROM personal_games WHERE member=? AND provider='igdb' AND external_id=? RETURNING external_id id",
  me(c), id.parse(Number(c.req.param("id"))),
));
catalog.put("/catalog/games/:id/rating", async (c) => {
  const externalId = id.parse(Number(c.req.param("id")));
  const { score } = await body(c, z.object({ score: z.number().int().min(1).max(5) }));
  return one(c, `INSERT INTO game_ratings(member,provider,external_id,score) VALUES(?,'igdb',?,?)
    ON CONFLICT(member,provider,external_id) DO UPDATE SET score=excluded.score,updated=unixepoch()
    RETURNING score,updated`, me(c), externalId, score);
});
catalog.delete("/catalog/games/:id/rating", (c) => one(
  c,
  "DELETE FROM game_ratings WHERE member=? AND provider='igdb' AND external_id=? RETURNING score",
  me(c), id.parse(Number(c.req.param("id"))),
));
catalog.delete("/catalog/games/:id/experiences/:experience", (c) => one(
  c,
  "DELETE FROM game_experiences WHERE id=? AND member=? AND provider='igdb' AND external_id=? RETURNING id",
  id.parse(Number(c.req.param("experience"))), me(c), id.parse(Number(c.req.param("id"))),
));
catalog.post("/catalog/games/:id/reviews", async (c) => {
  const externalId = id.parse(Number(c.req.param("id")));
  const input = await body(c, z.object({ body: note.min(1), spoiler: z.boolean().default(false), score: z.number().int().min(1).max(5).nullable().optional() }));
  const operation = crypto.randomUUID();
  const results = await c.env.DB.batch([
    stmt(c, `INSERT INTO posts(author,body,game_provider,external_game_id,spoiler,operation)
      VALUES(?,?,'igdb',?,?,?) RETURNING id`, me(c), input.body, externalId, +input.spoiler, operation),
    stmt(c, `INSERT INTO game_reviews(member,provider,external_id,post,score)
      SELECT ?,'igdb',?,id,? FROM posts WHERE operation=? RETURNING id,post,score`,
      me(c), externalId, input.score ?? null, operation),
  ]);
  if (!results[0].results.length || !results[1].results.length) fail(409, "A resenha não pôde ser salva");
  return c.json(results[1].results[0], 201);
});
catalog.patch("/catalog/reviews/:id", async (c) => {
  const postId = id.parse(Number(c.req.param("id")));
  const input = await body(c, z.object({ body: note.min(1), spoiler: z.boolean(), score: z.number().int().min(1).max(5).nullable().optional() }));
  const statements = [stmt(c, `UPDATE posts SET body=?,spoiler=? WHERE id=? AND author=?
    AND EXISTS(SELECT 1 FROM game_reviews WHERE post=posts.id) RETURNING id`, input.body, +input.spoiler, postId, me(c))];
  if (input.score !== undefined) statements.push(stmt(c, "UPDATE game_reviews SET score=?,updated=unixepoch() WHERE post=? AND member=?", input.score, postId, me(c)));
  const results = await c.env.DB.batch(statements);
  if (!results[0].results.length) fail(404, "Resenha ausente");
  return c.json(results[0].results[0]);
});
catalog.delete("/catalog/reviews/:id", (c) => one(
  c,
  "DELETE FROM posts WHERE id=? AND author=? AND EXISTS(SELECT 1 FROM game_reviews WHERE post=posts.id) RETURNING id",
  id.parse(Number(c.req.param("id"))), me(c),
));
catalog.post("/catalog/import", async (c) => {
  const { externalId } = await body(c, z.object({ externalId: id }));
  const lookup = "SELECT game AS id FROM game_sources WHERE provider='igdb' AND external_id=?";
  const existing = await stmt(c, lookup, externalId).first();
  if (existing) return c.json(existing);
  const entry = await detail(c, externalId);
  if (!entry.year || entry.year < 1950) fail(409, "Jogo sem ano de lançamento válido");
  const platform = entry.platforms[0]?.slice(0, 120) ?? "";
  if (platform) {
    const equivalent = await stmt(c, `SELECT g.id FROM games g WHERE lower(trim(g.title))=lower(trim(?))
      AND g.year=? AND lower(trim(g.platform))=lower(trim(?))
      AND NOT EXISTS(SELECT 1 FROM game_sources s WHERE s.game=g.id) LIMIT 1`,
      entry.title.slice(0, 120), entry.year, platform).first<{ id: number }>();
    if (equivalent) {
      await c.env.DB.batch([
        stmt(c, `INSERT INTO game_sources(provider,external_id,game)
          VALUES('igdb',?,?) ON CONFLICT DO NOTHING`, externalId, equivalent.id),
        stmt(c, `UPDATE games SET details=json_patch(details,?)
          WHERE id=? AND changes()=1`, JSON.stringify({
          platformIds: entry.platformIds, drawParent: entry.drawParent, alternatives: entry.alternatives,
        }), equivalent.id),
      ]);
      const linked = await stmt(c, lookup, externalId).first();
      if (linked) return c.json(linked);
    }
  }
  const metadata = JSON.stringify({ ...entry, video: undefined, syncSource: "IGDB", developer: entry.developers.join(", ").slice(0, 120) });
  const result = await c.env.DB.batch([
    stmt(c, `INSERT INTO games(title,platform,genre,year,details)
      SELECT ?,?,?,?,? WHERE NOT EXISTS (${lookup})`,
      entry.title.slice(0, 120), platform, entry.genres[0]?.slice(0, 120) ?? "", entry.year, metadata, externalId),
    stmt(c, "INSERT INTO game_sources SELECT 'igdb',?,last_insert_rowid() WHERE changes()=1", externalId),
    stmt(c, lookup, externalId),
  ]);
  return c.json(result[2].results[0]);
});

export async function collectionMetadata(c: C, ids: number[]) {
  if (!ids.length || !enabled(c)) return [];
  const rows = await query(c, "games", `fields ${gameFields}; where id = (${ids.join(",")}) & first_release_date != null; limit 24;`, z.array(record));
  return rows.map(item);
}
