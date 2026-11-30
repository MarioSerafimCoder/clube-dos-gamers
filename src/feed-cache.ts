import type { FeedPost } from "../shared/contracts";

export interface CachedFeed {
  items: FeedPost[];
  next: string | null;
  revision: number;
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
const listeners = new Set<(member: string, filter: string) => void>();
let channel: BroadcastChannel | undefined;
if (typeof BroadcastChannel !== "undefined") {
  channel = new BroadcastChannel(databaseName);
  channel.onmessage = (event: MessageEvent) => {
    const value = event.data as { member?: unknown; filter?: unknown; type?: unknown };
    if ((value.type !== "updated" && value.type !== "cleared") || typeof value.member !== "string") return;
    const filter = value.type === "cleared" ? "__cleared__" : value.filter;
    if (typeof filter !== "string") return;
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
export async function writeFeedCache(member: string, filter: string, value: CachedFeed) {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("views", "readwrite"), store = transaction.objectStore("views");
      store.put({ key: keyFor(member, filter), member, filter: filter || "", updated: Date.now(),
        revision: value.revision, next: value.next, items: value.items.slice(0, maxCachedPosts) } satisfies FeedRecord);
      const all = store.getAll();
      all.onsuccess = () => {
        const records = (all.result as FeedRecord[]).filter((record) => record.member === member)
          .sort((a, b) => b.updated - a.updated);
        for (const record of records.slice(maxCachedViews)) store.delete(record.key);
      };
      all.onerror = () => transaction.abort();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error("Cache do feed cancelado"));
    });
    db.close();
    channel?.postMessage({ type: "updated", member, filter });
  } catch { /* Storage pressure or private browsing must not block the live feed. */ }
}
export async function clearFeedCache(member?: string) {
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
