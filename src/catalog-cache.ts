import { useEffect, useState, useSyncExternalStore } from "react";
import { diagnostic, performanceEnabled } from "./performance";
import { onPrivateReset, privateGeneration } from "./private-session";
import { api, ApiError, type CatalogGame, type CatalogPage } from "./api";
import { prefetch, prefetchSkipped } from "./prefetch";
import { catalogValidity } from "../shared/catalog-cache";

type Entry = { key: string; value: unknown; until: number; accessed: number; bytes: number; checkedMedia?: boolean };
type Game = { id: number } & Record<string, unknown>;
type Reference = { keys: string[]; page?: { next: string | null; metric: string } };
const maxEntries = 450;
const hotCatalog = new Map<string, { data: unknown; until: number; limited?: boolean }>();
let hotBytes = 0;
function rememberHot(path: string, data: unknown, until: number, limited?: boolean) {
  const previous = hotCatalog.get(path);
  if (previous) hotBytes -= JSON.stringify(previous.data).length * 2;
  hotCatalog.delete(path);
  const bytes = JSON.stringify(data).length * 2;
  if (bytes > 1000000) return;
  hotCatalog.set(path, { data, until, limited }); hotBytes += bytes;
  while (hotCatalog.size > 24 || hotBytes > 1000000) {
    const oldest = hotCatalog.keys().next().value!;
    hotBytes -= JSON.stringify(hotCatalog.get(oldest)!.data).length * 2;
    hotCatalog.delete(oldest);
  }
}
const maxBytes = 8_000_000;
const gamesFields = new Set(("id title year maxYear release alternatives platforms platformOptions platformIds genres genreOptions genreIds themes themeOptions themeIds franchises publishers developers modes category parent drawParent synopsis storyline source cover coverOriginal coverImageId screenshots artworks similar externalRating externalRatingCount criticRating criticRatingCount combinedRating combinedRatingCount banner images media videos").split(" "));
let connection: Promise<IDBDatabase> | undefined;
function database() {
  return connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("clube-igdb-public", 7);
    request.onupgradeneeded = () => {
      const store = request.result.objectStoreNames.contains("entries")
        ? request.transaction!.objectStore("entries") : request.result.createObjectStore("entries", { keyPath: "key" });
      if (!store.indexNames.contains("recency")) store.createIndex("recency", ["accessed", "bytes"]);
      if (!request.result.objectStoreNames.contains("usage")) request.result.createObjectStore("usage");
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => { request.result.close(); connection = undefined; };
      resolve(request.result);
    };
    request.onerror = request.onblocked = () => reject(new Error("Cache indisponível"));
  });
}
const done = (transaction: IDBTransaction) => new Promise<void>((resolve, reject) => {
  transaction.oncomplete = () => resolve();
  transaction.onabort = () => reject(transaction.error);
});
const read = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const kind = (path: string) => /^\/catalog\/games\/\d+$/.test(path) ? "detail"
  : path.startsWith("/catalog/explore?") ? "page" : path.startsWith("/catalog/search?") ? "search" : "value";
async function keyFor(path: string) {
  if (kind(path) === "detail") return "detail:" + path.split("/").at(-1);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(path));
  return "query:" + Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function safeGame(game: Game, detail = false) {
  return Object.fromEntries(Object.entries(game).filter(([key]) => gamesFields.has(key) || (detail && key === "video")));
}
let selectedSummary: Game | undefined;

export function rememberCatalogGame(game: CatalogGame | CatalogGame["similar"][number]) {
  selectedSummary = { ...safeGame(game as Game), id: game.id };
}

async function readStoredCatalog<T>(path: string): Promise<{ data: T; fresh: boolean; limited?: boolean; until?: number } | undefined> {
  try {
    const key = await keyFor(path);
    const tx = (await database()).transaction("entries", "readwrite");
    const store = tx.objectStore("entries");
    const root = await read<Entry | undefined>(store.get(key));
    if (!root && kind(path) === "detail") {
      const summary = await read<Entry | undefined>(store.get(key.replace("detail:", "summary:")));
      if (summary) return { data: summary.value as T, fresh: false, limited: true };
    }
    if (!root) return;
    if (kind(path) !== "page" && kind(path) !== "search") {
      if (root.accessed < Date.now() - 60_000) store.put({ ...root, accessed: Date.now() });
      const detail = kind(path) === "detail" ? root.value as CatalogGame : undefined;
      // Keep legacy metadata available offline while rechecking old negative video results online.
      const legacyNegativeVideo = detail?.video === null && !detail.media && !root.checkedMedia;
      return { data: root.value as T, fresh: root.until > Date.now() && !legacyNegativeVideo, until: legacyNegativeVideo ? 0 : root.until };
    }
    const ref = root.value as Reference;
    const rows = await Promise.all(ref.keys.map((key) => read<Entry | undefined>(store.get(key))));
    if (rows.some((row) => !row)) return;
    for (const row of [root, ...rows]) if (row && row.accessed < Date.now() - 60_000) store.put({ ...row, accessed: Date.now() });
    const items = rows.map((row) => row?.value);
    return { data: (ref.page ? { ...ref.page, items } : items) as T, fresh: root.until > Date.now(), until: root.until };
  } catch { return undefined; }
}
// Optional browser storage must never prevent an authenticated network request.
export async function readCatalog<T>(path: string) {
  const hot = hotCatalog.get(path);
  if (hot) {
    hotCatalog.delete(path); hotCatalog.set(path, hot);
    return { data: hot.data as T, fresh: hot.until > Date.now(), limited: hot.limited };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const hit = await Promise.race([
      readStoredCatalog<T>(path),
      new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), 2000); }),
    ]);
    if (hit) rememberHot(path, hit.data, hit.fresh ? hit.until ?? 0 : 0, hit.limited);
    return hit;
  } finally { clearTimeout(timer); }
}
async function saveCatalog(path: string, data: unknown) {
  try {
    const key = await keyFor(path);
    const type = kind(path);
    const now = Date.now();
    const duration = type === "detail" ? Math.max(0, ((data as CatalogGame).media?.expires ?? now + catalogValidity.videos) - now)
      : type === "page" || type === "search" ? catalogValidity.search : path === "/catalog" ? catalogValidity.config : catalogValidity.filters;
    const page = type === "page" ? data as { items: Game[]; next: string | null; metric: string } : undefined;
    const items = type === "page" || type === "search" ? (page?.items ?? data as Game[]).map(game => safeGame(game) as Game) : undefined;
    const hotValue = items ? page ? { ...page, items } : items : type === "detail" ? safeGame(data as Game, true) : data;
    rememberHot(path, hotValue, now + duration);
    const tx = (await database()).transaction(["entries", "usage"], "readwrite");
    const completion = done(tx);
    void completion.catch(() => {});
    const store = tx.objectStore("entries");
    const usage = tx.objectStore("usage");
    type Totals = { entries: number; bytes: number };
    const [storedTotals, count] = await Promise.all([read<Totals | undefined>(usage.get("totals")), read(store.count())]);
    // Reconcile only when the saved counter and actual entries disagree.
    // A single read avoids hundreds of cursor round trips in WebKit.
    const totals = storedTotals && storedTotals.entries === count ? storedTotals :
      (await read<Entry[]>(store.getAll())).reduce((result, entry) => {
        if (!Number.isFinite(entry.bytes) || entry.bytes < 0 || !Number.isFinite(entry.accessed)) {
          store.delete(entry.key);
          return result;
        }
        result.entries++;
        result.bytes += entry.bytes;
        return result;
      }, { entries: 0, bytes: 0 });
    const values = new Map<string, Entry>();
    const put = (key: string, value: unknown, duration: number, detail = false) => {
      values.set(key, { key, value, accessed: now, until: now + duration, bytes: JSON.stringify(value).length * 2,
        ...(detail ? { checkedMedia: true } : {}) });
    };
    if (items) {
      const keys = items.map(game => {
        const key = "summary:" + game.id;
        put(key, game, catalogValidity.metadata);
        return key;
      });
      put(key, { keys, page: page && { next: page.next, metric: page.metric } }, duration);
    } else put(key, hotValue, duration, type === "detail");
    const old = await Promise.all([...values.keys()].map(key => read<Entry | undefined>(store.get(key))));
    for (const [index, entry] of [...values.values()].entries()) {
      totals.entries += old[index] ? 0 : 1;
      totals.bytes += entry.bytes - (old[index]?.bytes ?? 0);
      store.put(entry);
    }
    if (totals.entries > maxEntries || totals.bytes > maxBytes) {
      const eviction = store.index("recency").openKeyCursor();
      eviction.onsuccess = () => {
        const cursor = eviction.result;
        if (!cursor || totals.entries <= maxEntries && totals.bytes <= maxBytes) { usage.put(totals, "totals"); return; }
        totals.entries--; totals.bytes -= (cursor.key as number[])[1];
        store.delete(cursor.primaryKey); cursor.continue();
      };
    } else usage.put(totals, "totals");
    await completion;
  } catch { /* Browsers may deny or evict storage. */ }
}

type MetadataWork = { value: Promise<unknown>; controller: AbortController; consumers: Set<symbol>; timer?: ReturnType<typeof setTimeout> };
const metadataPending = new Map<string, MetadataWork>();
onPrivateReset(() => {
  for (const work of metadataPending.values()) { clearTimeout(work.timer); work.controller.abort(); }
  metadataPending.clear(); selectedSummary = undefined; hotCatalog.clear(); hotBytes = 0;
});
export function fetchCatalog<T>(path: string, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  prefetch.claim("catalog:" + path);
  const generation = privateGeneration();
  let work = metadataPending.get(path);
  if (performanceEnabled && work) diagnostic("catalog:reuse", path);
  if (!work) {
    const controller = new AbortController();
    work = { controller, consumers: new Set(), value: api<T>(path + (path.includes("?") ? "&" : "?") + "metadata=1", "GET", undefined,
      AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])) };
    metadataPending.set(path, work);
    const created = work;
    work.value = work.value.then(data => {
      if (generation !== privateGeneration() || controller.signal.aborted || metadataPending.get(path) !== created)
        throw new DOMException("Consulta encerrada", "AbortError");
      if (!(kind(path) === "detail" && (data as CatalogGame).limited)) void saveCatalog(path, data);
      return data;
    });
    void work.value.finally(() => {
      clearTimeout(created.timer);
      if (metadataPending.get(path) === created) metadataPending.delete(path);
    }).catch(() => {});
  }
  const shared = work, consumer = Symbol();
  clearTimeout(shared.timer); shared.consumers.add(consumer);
  return new Promise<T>((resolve, reject) => {
    const release = () => {
      signal.removeEventListener("abort", abort);
      if (!shared.consumers.delete(consumer)) return;
      if (!shared.consumers.size && metadataPending.get(path) === shared) shared.timer = setTimeout(() => {
        if (!shared.consumers.size && metadataPending.get(path) === shared) {
          metadataPending.delete(path); shared.controller.abort();
        }
      }, 150);
    };
    const abort = () => { release(); reject(signal.reason ?? new DOMException("Consulta encerrada", "AbortError")); };
    signal.addEventListener("abort", abort, { once: true });
    void shared.value.then(data => {
      release();
      if (signal.aborted || generation !== privateGeneration()) reject(new DOMException("Sessão anterior encerrada", "AbortError"));
      else resolve(data as T);
    }, error => { release(); reject(error); });
  });
}
export async function prefetchCatalogPage(path: string, signal: AbortSignal): Promise<CatalogPage | undefined> {
  let data: CatalogPage | undefined;
  const ready = await prefetch.enqueue({ key: "catalog:" + path, kind: "catalog", route: path, priority: 2, signal, run: async signal => {
    const hit = await readCatalog<CatalogPage>(path);
    if (signal.aborted) return false;
    if (hit?.fresh) { data = hit.data; prefetchSkipped("catalog", path, "fresh"); return true; }
    prefetchSkipped("catalog", path, "budget"); return false; // No speculative Worker/provider calls.
  } });
  return ready ? data : undefined;
}
function subscribeConnection(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}
export const useCatalogOnline = () => useSyncExternalStore(subscribeConnection, () => navigator.onLine);
export function useCatalogQuery<T>(path: string | null, cacheOnly = false) {
  const [state, set] = useState<{ path: string; data?: T; error?: string; loading: boolean; limited?: boolean; refreshing?: boolean; refreshError?: boolean }>();
  const [retry, setRetry] = useState<{ path: string | null }>();
  useEffect(() => {
    if (!path) return;
    if (!cacheOnly) prefetch.claim("catalog:" + path);
    const controller = new AbortController();
    const signal = controller.signal;
    let mediaTimer: ReturnType<typeof setTimeout> | undefined;
    let polls = 0;
    let pendingMedia = false;
    const poll = (key: string) => {
      pendingMedia = true;
      clearTimeout(mediaTimer);
      if (polls >= 8 || document.hidden || !navigator.onLine) return;
      polls++;
      mediaTimer = setTimeout(() => { if (!document.hidden && navigator.onLine) void load(key, true); }, 2000);
    };
    async function load(key: string, refresh = false) {
      const cached = await readCatalog<T>(key);
      if (performanceEnabled) diagnostic(!cached ? "catalog:miss" : cached.fresh ? "catalog:fresh" : "catalog:stale", key);
      const selection = selectedSummary;
      const hit = cached ?? (selection && key === "/catalog/games/" + selection.id
        ? { data: selection as T, fresh: false, limited: true }
        : undefined);
      if (signal.aborted) return;
      if (hit) set({ path: key, data: hit.data, loading: false, limited: hit.limited });
      if (cacheOnly) {
        if (!hit) set({ path: key, loading: false });
        return;
      }
      if ((hit?.fresh && !refresh) || !navigator.onLine) {
        if (navigator.onLine && (hit?.data as CatalogGame)?.media?.status === "pending" ) poll(key);
        if (!hit) set({ path: key, error: "Sem conexão e sem dados armazenados para esta consulta.", loading: false });
        return;
      }
      if (refresh && hit) set({ path: key, data: hit.data, loading: false, limited: hit.limited, refreshing: true });
      try {
        const data = await fetchCatalog<T>(key, signal);
        if (!signal.aborted) {
          pendingMedia = false;
          const partial = (data as CatalogGame).limited;
          set({ path: key, data: partial && hit && !hit.limited ? hit.data : data, limited: partial, loading: false });
          if ((data as CatalogGame).media?.status === "pending" ) poll(key);
        }
      } catch (error) {
        if (signal.aborted) return;
        const denied = error instanceof ApiError && [401, 403, 404].includes(error.status);
        set({ path: key, data: denied ? undefined : hit?.data, limited: denied ? undefined : hit?.limited,
          error: hit && !denied ? undefined : (error as Error).message, loading: false, refreshError: refresh && !!hit && !denied });
      }
    }
    const reconnect = () => { if (!document.hidden) void load(path); };
    void load(path, retry?.path === path);
    window.addEventListener("online", reconnect);
    const visibility = () => { if (document.hidden) clearTimeout(mediaTimer); else if (pendingMedia) poll(path); };
    document.addEventListener("visibilitychange", visibility);
    return () => { clearTimeout(mediaTimer); controller.abort(); window.removeEventListener("online", reconnect); document.removeEventListener("visibilitychange", visibility); };
  }, [path, retry, cacheOnly]);
  const result = state?.path === path ? state : undefined;
  return { ...result, loading: result?.loading ?? !!path, retry: () => setRetry({ path }) };
}
