const day = 86_400_000;
export const youtubeVideoId = /^[A-Za-z0-9_-]{11}$/;
export const catalogSchema = 4;
export type CatalogVideo = { id: string; kind: "trailer" | "gameplay" | "video"; thumbnail?: string; source?: "igdb" | "youtube"; validated?: boolean; name?: string };
export type CatalogImage = { id: string; width: number; height: number; url: string; source: "igdb"; kind: "artwork" | "screenshot" };
export type CatalogMedia = { schema: number; updated: number; expires: number; retryAt?: number; status: "pending" | "resolved" | "absent" | "retry"; diagnostic?: string };

export const catalogValidity = {
  search: day,
  popularity: day,
  metadata: 30 * day,
  videos: 7 * day,
  negative: day,
  filters: 30 * day,
  config: day,
} as const;

export function normalizeCatalogTerm(term: string) {
  return term.normalize("NFC").replace(/[\p{C}"\\;]/gu, " ").replace(/\s+/g, " ").trim();
}
