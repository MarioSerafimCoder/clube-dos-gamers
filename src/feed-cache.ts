import type { FeedPost } from "../shared/contracts";

export interface CachedFeed {
  items: FeedPost[];
  next: string | null;
  revision: number;
  syncedAt?: number;
}
interface FeedRecord extends CachedFeed {
  key: string;
  member: string;
  filter: string;
  updated: number;
}
const databaseName = "clube-feed-v1";
const maxCachedPosts = 100;
const maxCachedViews = 8;
const expiry = 7 * 86400000;
const memoryViews = new Map<string, { member: string; filter: string; feed: CachedFeed }>();
export function currentFeed(member: string, filter = "") {
  return memoryViews.get(keyFor(member, filter))?.feed;
}
export function invalidateHomeFeed(member: string) {
  memoryViews.delete(keyFor(member, ""));
}
const postListeners = new Set<(member: string, id: number, patch: Partial<FeedPost>) => void>();
export function subscribePostState(listener: (member: string, id: number, patch: Partial<FeedPost>) => void) {
  postListeners.add(listener);
  return () => { postListeners.delete(listener); };
}
export function patchFeedViews(member: string, id: number, patch: Partial<FeedPost>) {
  for (const [key, view] of [...memoryViews]) {
    if (view.member !== member) continue;
    if (patch.savedByMe !== undefined && new URLSearchParams(view.filter).has("saved")) {
      memoryViews.delete(key);
      continue;
    }
    if (view.feed.items.some((post) => post.id === id)) {
      view.feed = { ...view.feed, items: view.feed.items.map((post) => post.id === id ? { ...post, ...patch } : post) };
    }
  }
  postListeners.forEach((listener) => listener(member, id, patch));
  channel?.postMessage({ type: "post-state", member, id, patch });
}
const listeners = new Set<(member: string, filter: string) => void>();
let channel: BroadcastChannel | undefined;
if (typeof BroadcastChannel !== "undefined") {
  channel = new BroadcastChannel(databaseName);
  channel.onmessage = (event: MessageEvent) => {
    const value = event.data as { member?: unknown; filter?: unknown; type?: unknown; id?: number; patch?: Partial<FeedPost> };
    if (value.type === "post-state" && typeof value.member === "string" && typeof value.id === "number" && value.patch) {
      const { member, id, patch } = value;
      for (const [key, view] of memoryViews) if (view.member === member) memoryViews.delete(key);
      postListeners.forEach((listener) => listener(member, id, patch));
      return;
    }
    if ((value.type !== "updated" && value.type !== "cleared") || typeof value.member !== "string") return;
    const filter = value.type === "cleared" ? "__cleared__" : value.filter;
    if (typeof filter !== "string") return;
    for (const [key, view] of memoryViews) {
      if (view.member === value.member && (filter === "__cleared__" || view.filter === filter)) memoryViews.delete(key);
    }
    listeners.forEach((listener) => listener(value.member as string, filter));
  };
}
function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB indisponível"));
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("views")) {
        const store = request.result.createObjectStore("views", { keyPath: "key" });
        store.createIndex("member", "member");
        store.createIndex("updated", "updated");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Não foi possível abrir o cache do feed"));
  });
}
const keyFor = (member: string, filter: string) => member + "\u0000" + (filter || "global");
export async function readFeedCache(member: string, filter = ""): Promise<CachedFeed | undefined> {
  try {
    const db = await openDatabase();
    const record = await new Promise<FeedRecord | undefined>((resolve, reject) => {
      const request = db.transaction("views").objectStore("views").get(keyFor(member, filter));
      request.onsuccess = () => resolve(request.result as FeedRecord | undefined);
      request.onerror = () => reject(request.error);
    });
    db.close();
    if (!record || Date.now() - record.updated > expiry) return undefined;
    return { items: record.items.slice(0, maxCachedPosts), next: record.next, revision: record.revision };
  } catch { return undefined; }
}
export function rememberFeed(member: string, filter: string, value: CachedFeed) {
  const key = keyFor(member, filter);
  memoryViews.delete(key);
  memoryViews.set(key, { member, filter, feed: { ...value, items: value.items.slice(0, maxCachedPosts), next: value.items.length > maxCachedPosts ? value.items[maxCachedPosts - 1].created + "." + value.items[maxCachedPosts - 1].id : value.next, syncedAt: Date.now() } });
  if (memoryViews.size > maxCachedViews) memoryViews.delete(memoryViews.keys().next().value!);
}
export async function writeFeedCache(member: string, filter: string, value: CachedFeed) {
  const items = value.items.slice(0, maxCachedPosts);
  const last = items.at(-1);
  const next = items.length < value.items.length && last ? last.created + "." + last.id : value.next;
  rememberFeed(member, filter, { items, next, revision: value.revision });
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("views", "readwrite"), store = transaction.objectStore("views");
      store.put({ key: keyFor(member, filter), member, filter: filter || "", updated: Date.now(),
        revision: value.revision, next, items } satisfies FeedRecord);
      const keys = store.index("member").getAllKeys(member);
      keys.onsuccess = () => {
        const other = keys.result.filter(key => key !== keyFor(member, filter));
        for (const key of other.slice(0, Math.max(0, other.length - maxCachedViews + 1))) store.delete(key);
      };
      keys.onerror = () => transaction.abort();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error("Cache do feed cancelado"));
    });
    db.close();
    channel?.postMessage({ type: "updated", member, filter });
  } catch { /* Storage pressure or private browsing must not block the live feed. */ }
}
export async function clearFeedCache(member?: string) {
  for (const [key, view] of memoryViews) if (!member || view.member === member) memoryViews.delete(key);
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("views", "readwrite"), store = transaction.objectStore("views");
      if (member) {
        const request = store.index("member").openKeyCursor(IDBKeyRange.only(member));
        request.onsuccess = () => {
          const cursor = request.result;
          if (cursor) { store.delete(cursor.primaryKey); cursor.continue(); }
        };
        request.onerror = () => transaction.abort();
      } else store.clear();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error("Limpeza do cache do feed cancelada"));
    });
    db.close();
    if (member) channel?.postMessage({ type: "cleared", member });
  } catch { /* Best effort; IndexedDB can be unavailable. */ }
}
export function subscribeFeedCache(listener: (member: string, filter: string) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
