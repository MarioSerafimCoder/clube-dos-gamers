import { z } from "zod";
import { freeAttestation, stmt, type C } from "./core";
import { youtubeVideoId, type CatalogVideo } from "../shared/catalog-cache";
import { relevantVideo, videoKind, videoSearchTerm, type MediaIdentity } from "../shared/catalog-media";

export function youtubeDiagnostic(c: C) {
  if (!c.env.YOUTUBE_API_KEY) return "youtube_key_missing";
  if (!freeAttestation(c.env.YOUTUBE_FREE_VERIFIED_UNTIL, c.env.YOUTUBE_FREE_VERIFIED_AT)) return "youtube_free_quota_unverified";
  const budget = Number(c.env.YOUTUBE_DAILY_BUDGET);
  const searches = Number(c.env.YOUTUBE_DAILY_SEARCH_BUDGET);
  if (!Number.isInteger(budget) || budget < 2 || budget > 7000 || !Number.isInteger(searches) || searches < 1 || searches > 70) return "youtube_budget_unverified";
  return undefined;
}
// Current quota separates search calls from other API units. Reserve both atomically.
export async function youtubeVideos(c: C, game: MediaIdentity, primary: CatalogVideo[]): Promise<{ videos: CatalogVideo[]; diagnostic?: string }> {
  const diagnostic = youtubeDiagnostic(c);
  if (diagnostic) return { videos: primary, diagnostic };
  const searches = primary.some(video => video.kind === "gameplay") ? 0 : 1;
  const units = 1;
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  let permit;
  try {
    permit = await stmt(c, `INSERT INTO catalog_provider_budget(provider,day,units,searches) VALUES('youtube',?,?,?)
      ON CONFLICT(provider,day) DO UPDATE SET units=units+excluded.units,searches=searches+excluded.searches
      WHERE units+excluded.units<=? AND searches+excluded.searches<=? RETURNING units`,
      day, units, searches, Number(c.env.YOUTUBE_DAILY_BUDGET), Number(c.env.YOUTUBE_DAILY_SEARCH_BUDGET)).first();
  } catch { return { videos: primary, diagnostic: "youtube_counter_unavailable" }; }
  if (!permit) return { videos: primary, diagnostic: "youtube_budget_exhausted" };
  async function get(endpoint: string, params: Record<string, string>) {
    const url = new URL("https://www.googleapis.com/youtube/v3/" + endpoint);
    url.search = new URLSearchParams({ ...params, key: c.env.YOUTUBE_API_KEY! }).toString();
    const response = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!response.ok) throw Error("youtube_temporary_" + response.status);
    return response.json();
  }
  try {
    let candidates = primary.slice(0, 5);
    if (searches) {
      const search = z.object({ items: z.array(z.object({ id: z.object({ videoId: z.string().regex(youtubeVideoId) }), snippet: z.object({ title: z.string() }) })) })
        .parse(await get("search", { part: "snippet", type: "video", videoEmbeddable: "true", videoSyndicated: "true", maxResults: "25", q: videoSearchTerm(game) }));
      const discoveries: CatalogVideo[] = search.items.filter(i => relevantVideo(game, i.snippet.title) && videoKind(i.snippet.title) === "gameplay")
        .map(i => ({ id: i.id.videoId, name: i.snippet.title, kind: "gameplay", source: "youtube" }));
      const unique = new Map<string, CatalogVideo>();
      for (const video of [...discoveries, ...candidates]) if (!unique.has(video.id)) unique.set(video.id, video);
      candidates = [...unique.values()].slice(0, 10);
    }
    if (!candidates.length) return { videos: [], diagnostic: undefined };
    const result = z.object({ items: z.array(z.object({
      id: z.string(), status: z.object({ embeddable: z.boolean(), privacyStatus: z.string(), uploadStatus: z.string() }),
      contentDetails: z.object({ regionRestriction: z.object({ allowed: z.array(z.string()).optional(), blocked: z.array(z.string()).optional() }).optional() }),
      snippet: z.object({ title: z.string(), thumbnails: z.record(z.string(), z.object({ url: z.string() })) }),
    })) }).parse(await get("videos", { part: "snippet,status,contentDetails", id: candidates.map(v => v.id).join(",") }));
    const videos = candidates.flatMap(candidate => {
      const v = result.items.find(v => v.id === candidate.id);
      if (!v || !v.status.embeddable || v.status.privacyStatus !== "public" || v.status.uploadStatus !== "processed" || v.contentDetails.regionRestriction) return [];
      if (candidate.source === "youtube" && (!relevantVideo(game, v.snippet.title) || videoKind(v.snippet.title) !== "gameplay")) return [];
      const thumbnail = v.snippet.thumbnails.high?.url ?? v.snippet.thumbnails.medium?.url;
      if (!thumbnail || !/^https:\/\/i\.ytimg\.com\//.test(thumbnail)) return [];
      return [{ ...candidate, thumbnail, validated: true }];
    });
    if (!searches && !videos.some(video => video.kind === "gameplay") && primary.length) {
      const fallback = await youtubeVideos(c, game, []);
      if (fallback.videos.length) return fallback;
      return { videos, diagnostic: fallback.diagnostic };
    }
    return { videos, diagnostic: undefined };
  } catch { return { videos: primary, diagnostic: "youtube_temporary_failure" }; }
}
