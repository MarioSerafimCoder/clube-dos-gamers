import type { FeedPost } from "../shared/contracts";
import { onPrivateReset, privateGeneration, privateMember } from "./private-session";
import { prefetch, prefetchSkipped } from "./prefetch";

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
  accessed?: number;
}
const databaseName = "clube-feed-v1";
const maxCachedPosts = 100;
const maxCachedViews = 8;
const expiry = 7 * 86400000;
const memoryViews = new Map<string, { member: string; filter: string; feed: CachedFeed }>();
const deletedPosts = new Set<number>();
onPrivateReset(previous => { deletedPosts.clear(); memoryViews.clear(); if (previous) void clearFeedCache(previous); });
export function currentFeed(member: string, filter = "") {
  const key = keyFor(member, filter), hit = memoryViews.get(key);
  if (hit) { memoryViews.delete(key); memoryViews.set(key, hit); }
  return hit?.feed;
}
export function invalidateHomeFeed(member: string) {
  memoryViews.delete(keyFor(member, ""));
}
export type FeedPatch = Partial<FeedPost> & { deleted?: boolean; authorOnly?: string };
const postListeners = new Set<(member: string, id: number, patch: FeedPatch) => void>();
export function subscribePostState(listener: (member: string, id: number, patch: FeedPatch) => void) {
  postListeners.add(listener); return () => { postListeners.delete(listener); };
}
export const availableFeedPosts = (items: FeedPost[]) => items.filter(post => !deletedPosts.has(post.id));
let writes: Promise<unknown> = Promise.resolve();
function persist(member: string, action: (store: IDBObjectStore) => void) {
  const generation = privateGeneration();
  const work = writes.then(async () => {
    if (generation !== privateGeneration()) return;
    const db = await openDatabase();
    if (generation !== privateGeneration()) { db.close(); return; }
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("views", "readwrite"), store = tx.objectStore("views");
        action(store);
        tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }).catch(() => {});
  writes = work;
  return work;
}
function changeFeeds(member: string, change: (feed: CachedFeed, filter: string) => CachedFeed) {
  for (const view of memoryViews.values()) if (view.member === member) view.feed = change(view.feed, view.filter);
  void persist(member, store => {
    const request = store.index("member").getAll(member);
    request.onsuccess = () => { for (const record of request.result as FeedRecord[]) store.put({ ...record, ...change(record, record.filter) }); };
  });
}
export function patchFeedViews(member: string, id: number, patch: FeedPatch, broadcast = true) {
  if (member !== privateMember()) return;
  if (patch.deleted) { deletedPosts.add(id); if (deletedPosts.size > 1000) deletedPosts.delete(deletedPosts.values().next().value!); }
  const known = [...memoryViews.values()].flatMap(view => view.member === member ? view.feed.items : []).find(post => post.id === id);
  changeFeeds(member, (feed, filter) => {
    const saved = new URLSearchParams(filter).has("saved");
    let items = availableFeedPosts(feed.items).filter(post => !(saved && patch.savedByMe === false && post.id === id))
      .map(post => post.id === id ? { ...post, ...patch } : post);
    if (saved && patch.savedByMe && known && !items.some(post => post.id === id)) items = [...items, { ...known, ...patch }].sort((a,b) => b.created-a.created || b.id-a.id).slice(0, maxCachedPosts);
    return { ...feed, items, syncedAt: saved && patch.savedByMe && !known ? 0 : feed.syncedAt };
  });
  postListeners.forEach(listener => listener(member, id, patch));
  if (broadcast) channel?.postMessage({ type: "post-state", member, id, patch });
}
export function patchFeedAuthor(member: string, author: string, patch: Partial<FeedPost>, broadcast = true) {
  if (member !== privateMember()) return;
  changeFeeds(member, feed => ({ ...feed, items: feed.items.map(post => {
    if (post.author !== author) return post;
    return { ...post, ...patch };
  }) }));
  postListeners.forEach(listener => listener(member, 0, { ...patch, authorOnly: author }));
  if (broadcast) channel?.postMessage({ type: "author-state", member, author, patch });
}
const listeners = new Set<(member: string, filter: string) => void>();
let channel: BroadcastChannel | undefined;
if (typeof BroadcastChannel !== "undefined") {
  channel = new BroadcastChannel(databaseName);
  channel.onmessage = (event: MessageEvent) => {
    const value = event.data as { member?: unknown; filter?: unknown; type?: unknown; id?: number; author?: string; patch?: FeedPatch };
    if (typeof value.member !== "string" || value.member !== privateMember()) return;
    if (value.type === "post-state" && typeof value.id === "number" && value.patch) {
      patchFeedViews(value.member, value.id, value.patch, false); return;
    }
    if (value.type === "author-state" && typeof value.author === "string" && value.patch) {
      patchFeedAuthor(value.member, value.author, value.patch, false); return;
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
    let expired = false;
    const request = indexedDB.open(databaseName, 1);
    const fail = () => { expired = true; clearTimeout(timer); reject(new Error("Cache do feed indisponível")); };
    const timer = setTimeout(fail, 1500);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("views")) {
        const store = request.result.createObjectStore("views", { keyPath: "key" });
        store.createIndex("member", "member"); store.createIndex("updated", "updated");
      }
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      if (expired) { request.result.close(); return; }
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = request.onblocked = fail;
  });
}
const keyFor = (member: string, filter: string) => member + "\u0000" + (filter || "global");
export async function readFeedCache(member: string, filter = ""): Promise<CachedFeed | undefined> {
  const generation = privateGeneration();
  try {
    const db = await openDatabase();
    const record = await new Promise<FeedRecord | undefined>((resolve, reject) => {
      const tx = db.transaction("views", "readwrite"), store = tx.objectStore("views");
      const request = store.get(keyFor(member, filter));
      let result: FeedRecord | undefined;
      request.onsuccess = () => {
        result = request.result;
        if (result && Date.now()-result.updated > expiry) { store.delete(result.key); result = undefined; }
        else if (result) store.put({ ...result, accessed: Date.now() });
      };
      tx.oncomplete = () => resolve(result); tx.onerror = tx.onabort = () => reject(tx.error);
    });
    db.close();
    if (generation !== privateGeneration() || !record) return;
    return { items: availableFeedPosts(record.items).slice(0, maxCachedPosts), next: record.next, revision: record.revision };
  } catch { return undefined; }
}
export function rememberFeed(member: string, filter: string, value: CachedFeed, validatedAt = Date.now()) {
  const key = keyFor(member, filter);
  memoryViews.delete(key);
  memoryViews.set(key, { member, filter, feed: { ...value, items: availableFeedPosts(value.items).slice(0, maxCachedPosts), next: value.items.length > maxCachedPosts ? value.items[maxCachedPosts - 1].created + "." + value.items[maxCachedPosts - 1].id : value.next, syncedAt: validatedAt } });
  if (memoryViews.size > maxCachedViews) memoryViews.delete(memoryViews.keys().next().value!);
}
export async function writeFeedCache(member: string, filter: string, value: CachedFeed) {
  const generation = privateGeneration();
  const items = availableFeedPosts(value.items).slice(0, maxCachedPosts), last = items.at(-1);
  const next = items.length < value.items.length && last ? last.created + "." + last.id : value.next;
  rememberFeed(member, filter, { items, next, revision: value.revision });
  await persist(member, store => {
    const live = currentFeed(member, filter) ?? { items, next, revision: value.revision };
    store.put({ key: keyFor(member, filter), member, filter, updated: Date.now(), accessed: Date.now(), ...live } satisfies FeedRecord);
    const request = store.index("member").getAll(member);
    request.onsuccess = () => {
      const rows = (request.result as FeedRecord[]).sort((a,b) => (b.accessed ?? b.updated) - (a.accessed ?? a.updated));
      for (const row of rows.slice(maxCachedViews)) store.delete(row.key);
    };
    let purged = 0;
    const old = store.index("updated").openKeyCursor(IDBKeyRange.upperBound(Date.now()-expiry));
    old.onsuccess = () => { const cursor = old.result; if (cursor && purged++ < maxCachedViews) { store.delete(cursor.primaryKey); cursor.continue(); } };
  });
  if (generation === privateGeneration()) channel?.postMessage({ type: "updated", member, filter });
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
export function prepareProfileFeed(member: string, signal: AbortSignal, priority: 1 | 2 = 2) {
  const filter = new URLSearchParams({ author: member }).toString(), route = "/posts?" + filter;
  const hit = currentFeed(member, filter), generation = privateGeneration();
  if (hit && Date.now()-(hit.syncedAt ?? 0) < 60000) { prefetchSkipped("feed", route, "fresh"); return Promise.resolve(false); }
  if (hit) return Promise.resolve(false); // Existing stale RAM is already available to the real view.
  return prefetch.enqueue({ key: "feed:" + filter, kind: "feed", route, priority, signal, run: async signal => {
    const stored = await readFeedCache(member, filter);
    if (signal.aborted || generation !== privateGeneration() || member !== privateMember()) return false;
    if (!stored) { prefetchSkipped("feed", route, "budget"); return false; }
    if (!currentFeed(member, filter)) rememberFeed(member, filter, stored, 0); // Disk is stale, not newly authorized/fresh.
    return true;
  } });
}
