import { createContext, useContext, useEffect, useRef, useState, type RefObject } from "react";
import { onPrivateReset, privateGeneration, privateSignal, resetPrivateSession } from "./private-session";

// Only already requested artwork is retained. The URLs are versioned by the server.
export class AlbumArtCache {
  private entries = new Map<string, Promise<string>>();
  private urls = new Set<string>();
  private controller = new AbortController();

  read(path: string) {
    const existing = this.entries.get(path);
    if (existing) return existing;
    // 48 images of at most 350 KiB, including both sides of inspected cards.
    if (this.entries.size >= 48) return Promise.resolve(path);
    const signal = AbortSignal.any([this.controller.signal, privateSignal()]);
    const request = fetch(path, { credentials: "same-origin", signal }).then(async response => {
      signal.throwIfAborted();
      if (response.status === 401) resetPrivateSession("authorization");
      if (response.status === 403) {
        const error = await response.json().catch(() => null) as { code?: string } | null;
        signal.throwIfAborted();
        if (["member_inactive", "member_missing"].includes(error?.code ?? "")) resetPrivateSession("authorization");
      }
      if (!response.ok || response.headers.get("content-type")?.split(";")[0] !== "image/webp") throw Error("Arte indisponível");
      const blob = await response.blob();
      signal.throwIfAborted();
      if (blob.size > 350 * 1024) throw Error("Arte indisponível");
      const url = URL.createObjectURL(blob);
      this.urls.add(url);
      return url;
    }).catch(error => {
      if (this.entries.get(path) === request) this.entries.delete(path);
      throw error;
    });
    this.entries.set(path, request);
    return request;
  }

  clear() {
    this.controller.abort();
    this.controller = new AbortController();
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls.clear();
    this.entries.clear();
  }
}

export const AlbumArtContext = createContext<AlbumArtCache | null>(null);
const retentionMs = 120_000;
let retained: { cache: AlbumArtCache; generation: number; viewers: number; closedAt: number } | undefined;
let discardTimer: ReturnType<typeof setTimeout> | undefined;
function discardRetainedArt() {
  clearTimeout(discardTimer);
  retained?.cache.clear();
  retained = undefined;
}
onPrivateReset(discardRetainedArt);

export function useAlbumArtCache() {
  const [entry] = useState(() => {
    const generation = privateGeneration();
    if (retained && (retained.generation !== generation ||
        (!retained.viewers && retained.closedAt && Date.now() - retained.closedAt >= retentionMs)))
      discardRetainedArt();
    return retained ??= {cache:new AlbumArtCache(), generation, viewers:0, closedAt:0};
  });
  useEffect(() => {
    clearTimeout(discardTimer);
    entry.viewers++;
    return () => {
      entry.viewers--;
      if (retained !== entry || entry.viewers !== 0) return;
      entry.closedAt = Date.now();
      discardTimer = setTimeout(discardRetainedArt, retentionMs);
    };
  }, [entry]);
  return entry.cache;
}

export function CollectibleArt({ path, lazy = false, imageRef, onFailure }: {
  path: string; lazy?: boolean; imageRef?: RefObject<HTMLImageElement | null>; onFailure?: () => void;
}) {
  const cache = useContext(AlbumArtContext)!;
  const node = useRef<HTMLImageElement>(null);
  const failure = useRef(onFailure);
  failure.current = onFailure;
  const [result, setResult] = useState<{ path: string; url: string }>();
  useEffect(() => {
    let active = true;
    let observer: IntersectionObserver | undefined;
    const load = () => {
      observer?.disconnect();
      cache.read(path).then(url => {
        if (active) setResult({ path, url });
      }, () => { if (active) failure.current?.(); });
    };
    if (lazy && node.current && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) load(); }, { rootMargin: "200px" });
      observer.observe(node.current);
    } else load();
    return () => { active = false; observer?.disconnect(); };
  }, [cache, path, lazy]);
  return <img ref={element => { node.current = element; if (imageRef) imageRef.current = element; }}
    src={result?.path === path ? result.url : undefined} alt="" draggable={false}
    decoding="async" onError={onFailure} />;
}
