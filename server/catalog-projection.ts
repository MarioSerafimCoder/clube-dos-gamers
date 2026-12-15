import { z } from "zod";
import { id } from "../shared/contracts";
import { youtubeVideoId, type CatalogVideo, type CatalogImage } from "../shared/catalog-cache";
import { videoKind } from "../shared/catalog-media";

const name = z.object({ name: z.string() });
export const namedId = name.extend({ id });
export const image = z.object({ image_id: z.string().regex(/^[a-z0-9]+$/), width: z.number().positive().optional(), height: z.number().positive().optional() });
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
export const record = z.object({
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
const imageURL = (id?: string, size = "cover_big") =>
  id ? `https://images.igdb.com/igdb/image/upload/t_${size}/${id}.jpg` : undefined;
export const platformLabels: Record<number, string> = {
  4: "Nintendo 64", 6: "PC", 7: "PlayStation", 8: "PlayStation 2",
  11: "Xbox", 18: "NES", 19: "Super Nintendo", 21: "GameCube",
  22: "Game Boy Color", 23: "Dreamcast", 24: "Game Boy Advance",
  29: "Mega Drive", 32: "Sega Saturn", 33: "Game Boy", 52: "Arcade",
  59: "Atari 2600", 61: "Atari Lynx", 62: "Atari 7800", 64: "Master System",
  80: "Neo Geo AES",
};
export const genreLabels: Record<string, string> = {
  action: "Ação", adventure: "Aventura", "role-playing (rpg)": "RPG",
  platform: "Plataforma", fighting: "Luta", racing: "Corrida",
  strategy: "Estratégia", sport: "Esporte", sports: "Esporte",
  puzzle: "Puzzle", simulation: "Simulação", shooter: "Tiro",
  "hack and slash/beat 'em up": "Hack and slash", "real time strategy (rts)": "Estratégia em tempo real",
  "turn-based strategy (tbs)": "Estratégia por turnos", "quiz/trivia": "Quiz",
  pinball: "Pinball", other: "Outros",
};
export const themeLabels: Record<string, string> = {
  horror: "Terror", fantasy: "Fantasia", science_fiction: "Ficção científica",
  "science fiction": "Ficção científica", historical: "Histórico", survival: "Sobrevivência",
  stealth: "Furtividade", comedy: "Comédia", drama: "Drama", sandbox: "Sandbox",
  "open world": "Mundo aberto", warfare: "Guerra", mystery: "Mistério",
};
export const portuguese = (value: string, labels: Record<string, string>) => labels[value.toLowerCase()] ?? value;
export function item(row: z.infer<typeof record>) {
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
export function videoCandidates(videos: z.infer<typeof record>["videos"]): CatalogVideo[] {
  return [...new Map((videos ?? []).map(v => [v.video_id, {
    id: v.video_id, kind: videoKind(v.name ?? ""), source: "igdb" as const,
    thumbnail: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`, name: v.name, validated: false,
  }])).values()].filter(v => v.kind !== "video" && !/\b(review|mod|analysis)\b/i.test(v.name ?? ""))
    .sort((a, b) => (a.kind === "gameplay" ? 0 : /official.*trailer/i.test(a.name ?? "") ? 1 : 2) - (b.kind === "gameplay" ? 0 : /official.*trailer/i.test(b.name ?? "") ? 1 : 2));
}
export function mediaImages(row: z.infer<typeof record>): CatalogImage[] {
  return (["artworks", "screenshots"] as const).flatMap(key => (row[key] ?? []).map(i => ({
    id: i.image_id, width: i.width ?? 0, height: i.height ?? 0,
    url: imageURL(i.image_id, "screenshot_huge")!, source: "igdb" as const,
    kind: key === "artworks" ? "artwork" as const : "screenshot" as const,
  })));
}
