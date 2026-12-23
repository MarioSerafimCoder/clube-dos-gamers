import { chronologically, visually } from "./feed-order";
import type { FeedPost } from "../shared/contracts";
import { onPrivateReset, privateGeneration, privateMember } from "./private-session";
import { prefetch, prefetchSkipped } from "./prefetch";

export interface CachedFeed {
  items: FeedPost[];
  next: string | null;
  revision: number;
  syncedAt?: number;
  validationVersion?: 1;
  localChangedAt?: number;
  accessedAt?: number;
  persistedAt?: number;
}
interface FeedRecord extends CachedFeed {
  key: string;
  member: string;
  filter: string;
  updated: number;
  accessed?: number;
}
const databaseName = "clube-feed-v1";
const diskMarker = "clube-feed-snapshot-owner";
export function hasStoredGlobalFeed(member: string) {
  try { return localStorage.getItem(diskMarker) === member; } catch { return false; }
}
const maxCachedPosts = 100;
function limitCachedFeed(value: CachedFeed) {
  const available = availableFeedPosts(value.items);
  if (available.length <= maxCachedPosts) return { items: available, next: value.next };
  const slice = [...available].sort(chronologically).slice(0, maxCachedPosts);
  const last = slice.at(-1)!;
  return { items: slice.sort((a,b) => (b.pinned ?? 0)-(a.pinned ?? 0)), next: last.created + "." + last.id };
}
const maxCachedViews = 8;
const expiry = 86400000;
const memoryViews = new Map<string, { member: string; filter: string; feed: CachedFeed }>();
const deletedPosts = new Set<number>();
let mutationVersion = 0;
const entityChanges = new Map<number, { version: number; createdVersion?: number; patch: Partial<FeedPost> }>();
export const feedFence = () => mutationVersion;
function rememberChange(id: number, patch: Partial<FeedPost>, created = false) {
  const previous = entityChanges.get(id);
  const version = ++mutationVersion;
  entityChanges.delete(id); entityChanges.set(id, { version, createdVersion: created ? version : previous?.createdVersion, patch: { ...previous?.patch, ...patch } });
  if (entityChanges.size > 1000) entityChanges.delete(entityChanges.keys().next().value!);
}
export function mergeFeedPosts(posts: FeedPost[], fence: number) {
  return availableFeedPosts(posts).map(post => {
    const change = entityChanges.get(post.id);
    return change && change.version > fence ? { ...post, ...change.patch } : post;
  });
}
export function acceptFeedPage(member: string, filter: string, value: CachedFeed, fence: number) {
  const live = currentFeed(member, filter);
  const confirmedSince = live?.items.filter(post => (entityChanges.get(post.id)?.version ?? 0) > fence) ?? [];
  const incoming = mergeFeedPosts(value.items, fence), ids = new Set(incoming.map(post => post.id));
  // Keep the server's ordering (including pinned rows), only prepend creations
  // confirmed after this request began and absent from its older response.
  const additions = confirmedSince.filter(post => !ids.has(post.id) && (entityChanges.get(post.id)?.createdVersion ?? 0) > fence)
    .sort(chronologically);
  const items = [...new Map([...additions, ...incoming, ...confirmedSince.filter(post => ids.has(post.id))]
    .filter(post => feedMatches(post, filter)).map(post => [post.id, post])).values()].sort((a,b) => (b.pinned ?? 0)-(a.pinned ?? 0));
  rememberFeed(member, filter, { ...value, items }, Date.now());
  return currentFeed(member, filter)!;
}
onPrivateReset((previous, reason) => {
  deletedPosts.clear(); entityChanges.clear(); mutationVersion = 0; memoryViews.clear();
  if (previous) { void clearFeedCache(previous); return; }
  if (reason !== "account-change") { void clearFeedCache(); return; }
  // A different account can be established after the browser was closed.
  try {
    const storedOwner = localStorage.getItem(diskMarker);
    if (storedOwner && storedOwner !== privateMember()) void clearFeedCache(storedOwner);
  } catch { /* Optional storage. */ }
});
export function currentFeed(member: string, filter = "") {
  const key = keyFor(member, filter), hit = memoryViews.get(key);
  if (hit) { memoryViews.delete(key); memoryViews.set(key, hit); hit.feed.accessedAt = Date.now(); }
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
function persist(action: (store: IDBObjectStore) => void) {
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
  const changedAt = Date.now();
  for (const view of memoryViews.values()) if (view.member === member) {
    const updated = change(view.feed, view.filter);
    if (updated !== view.feed) view.feed = { ...updated, localChangedAt: changedAt };
  }
  void persist(store => {
    const request = store.index("member").getAll(member);
    request.onsuccess = () => {
      for (const record of request.result as FeedRecord[]) {
        const updated = change(record, record.filter);
        if (updated !== record) store.put({ ...record, ...updated, localChangedAt: changedAt, persistedAt: Date.now() });
      }
    };
  });
}
export function patchFeedBatch(member: string, posts: FeedPost[], deleted: number[], broadcast = true) {
  if (member !== privateMember() || (!posts.length && !deleted.length)) return;
  const patches = new Map(posts.map(post => [post.id, post]));
  const removed = new Set(deleted);
  for (const id of removed) {
    rememberChange(id, { deleted: true } as FeedPatch);
    deletedPosts.add(id);
  }
  while (deletedPosts.size > 1000) deletedPosts.delete(deletedPosts.values().next().value!);
  for (const post of posts) rememberChange(post.id, post);
  changeFeeds(member, (feed, filter) => {
    if (!feed.items.some(post => removed.has(post.id) || patches.has(post.id))) return feed;
    return { ...feed, items: feed.items.flatMap(post => {
      if (removed.has(post.id)) return [];
      const updated = patches.get(post.id);
      return updated && !feedMatches(updated, filter) ? [] : [updated ?? post];
    }) };
  });
  for (const id of deleted) postListeners.forEach(listener => listener(member, id, { deleted: true }));
  for (const post of posts) postListeners.forEach(listener => listener(member, post.id, post));
  if (broadcast) channel?.postMessage({ type: "post-batch", member, posts, deleted });
}

export function clearFilteredFeedViews(member: string, broadcast = true) {
  if (member !== privateMember()) return;
  const global = keyFor(member, "");
  for (const [key, view] of memoryViews) if (view.member === member && view.filter) memoryViews.delete(key);
  void persist(store => {
    const request = store.index("member").openKeyCursor(IDBKeyRange.only(member));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (cursor.primaryKey !== global) store.delete(cursor.primaryKey);
      cursor.continue();
    };
  });
  listeners.forEach(listener => listener(member, "__filters_cleared__"));
  if (broadcast) channel?.postMessage({ type: "filters-cleared", member });
}

export function patchFeedViews(member: string, id: number, patch: FeedPatch, broadcast = true) {
  if (member !== privateMember()) return;
  rememberChange(id, patch);
  if (patch.deleted) { deletedPosts.add(id); if (deletedPosts.size > 1000) deletedPosts.delete(deletedPosts.values().next().value!); }
  const known = [...memoryViews.values()].flatMap(view => view.member === member ? view.feed.items : []).find(post => post.id === id);
  changeFeeds(member, (feed, filter) => {
    const saved = new URLSearchParams(filter).has("saved");
    if (!feed.items.some(post => post.id === id) && !(saved && patch.savedByMe)) return feed;
    let items = availableFeedPosts(feed.items).filter(post => !(saved && patch.savedByMe === false && post.id === id))
      .map(post => post.id === id ? { ...post, ...patch } : post);
    if (saved && patch.savedByMe && known && !items.some(post => post.id === id)) items = [...items, { ...known, ...patch }].sort(chronologically).slice(0, maxCachedPosts);
    return { ...feed, items, syncedAt: saved && patch.savedByMe && !known ? 0 : feed.syncedAt };
  });
  postListeners.forEach(listener => listener(member, id, patch));
  if (broadcast) channel?.postMessage({ type: "post-state", member, id, patch });
}
export function applyFeedAuthor(post: FeedPost, author: string, patch: Partial<FeedPost>) {
  const name = patch.authorNickname ?? patch.authorName;
  const mentions = name && post.mentionDetails?.some(item => item.id === author && item.name !== name)
    ? post.mentionDetails.map(item => item.id === author ? { ...item, name } : item) : undefined;
  const authorChanged = post.author === author && Object.entries(patch).some(([field, value]) => post[field as keyof FeedPost] !== value);
  if (!authorChanged && !mentions) return post;
  return { ...post, ...(authorChanged ? patch : {}), ...(mentions ? { mentionDetails: mentions } : {}) };
}
export function patchFeedAuthor(member: string, author: string, patch: Partial<FeedPost>, broadcast = true) {
  if (member !== privateMember()) return;
  for (const view of memoryViews.values()) if (view.member === member)
    for (const post of view.feed.items) {
      const updated = applyFeedAuthor(post, author, patch);
      if (updated !== post) rememberChange(post.id, updated);
    }
  changeFeeds(member, feed => {
    const items = feed.items.map(post => applyFeedAuthor(post, author, patch));
    return items.some((post, index) => post !== feed.items[index]) ? { ...feed, items } : feed;
  });
  postListeners.forEach(listener => listener(member, 0, { ...patch, authorOnly: author }));
  if (broadcast) channel?.postMessage({ type: "author-state", member, author, patch });
}
const listeners = new Set<(member: string, filter: string) => void>();
export function feedMatches(post: FeedPost, filter: string) {
  for (const [key, value] of new URLSearchParams(filter)) {
    if (key === "author" && value === post.author || key === "game" && Number(value) === post.game ||
      key === "meeting" && Number(value) === post.meeting || key === "externalGame" && post.gameProvider === "igdb" && Number(value) === post.externalGameId ||
      key === "provider" && value === "igdb" && post.gameProvider === value ||
      key === "reviewsOnly" && value === "1" && post.isReview || key === "saved" && post.savedByMe) continue;
    return false;
  }
  return true;
}
export function confirmFeedPost(member: string, post: FeedPost, fence: number) {
  if (member !== privateMember() || deletedPosts.has(post.id)) return;
  const known = [...memoryViews.values()].some(view => view.member === member && view.feed.items.some(item => item.id === post.id));
  post = mergeFeedPosts([post], fence)[0]; rememberChange(post.id, post, !known);
  for (const filter of ["", ...(post.author === member ? [new URLSearchParams({ author: member }).toString()] : [])])
    if (!currentFeed(member, filter)) rememberFeed(member, filter, { items: [], next: null, revision: 0 });
  const affected: string[] = [];
  changeFeeds(member, (feed, filter) => {
    if (!feedMatches(post, filter)) return feed;
    affected.push(filter);
    const rows = [...feed.items.filter(item => item.id !== post.id), post]
      .sort(visually);
    return { ...feed, ...limitCachedFeed({ ...feed, items: rows }) };
  });
  for (const filter of affected) { listeners.forEach(listener => listener(member, filter)); void writeFeedCache(member, filter, currentFeed(member, filter)!); }
}
let channel: BroadcastChannel | undefined;
if (typeof BroadcastChannel !== "undefined") {
  channel = new BroadcastChannel(databaseName);
  channel.onmessage = (event: MessageEvent) => {
    const value = event.data as { member?: unknown; filter?: unknown; type?: unknown; id?: number; author?: string; patch?: FeedPatch; posts?: FeedPost[]; deleted?: number[] };
    if (typeof value.member !== "string" || value.member !== privateMember()) return;
    if (value.type === "post-batch" && Array.isArray(value.posts) && Array.isArray(value.deleted)) {
      patchFeedBatch(value.member, value.posts, value.deleted, false); return;
    }
    if (value.type === "filters-cleared") { clearFilteredFeedViews(value.member, false); return; }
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
  if (member !== privateMember()) return;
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
        else if (result && Date.now() - (result.accessed ?? result.updated) > 60000) store.put({ ...result, accessed: Date.now() });
      };
      tx.oncomplete = () => resolve(result); tx.onerror = tx.onabort = () => reject(tx.error);
    });
    db.close();
    if (generation !== privateGeneration() || !record) return;
    const live = currentFeed(member, filter);
    if (live && (live.localChangedAt ?? 0) > (record.localChangedAt ?? 0)) return live;
    return { ...limitCachedFeed(record), revision: record.revision,
      syncedAt: record.validationVersion === 1 ? record.syncedAt ?? 0 : 0, validationVersion: 1,
      localChangedAt: record.localChangedAt ?? record.updated, accessedAt: Date.now(), persistedAt: record.persistedAt ?? record.updated };
  } catch { return undefined; }
}
export function rememberFeed(member: string, filter: string, value: CachedFeed, validatedAt?: number) {
  const key = keyFor(member, filter);
  const previous = memoryViews.get(key)?.feed;
  const syncedAt = validatedAt ?? (value.validationVersion === 1 ? value.syncedAt : previous?.syncedAt) ?? 0;
  memoryViews.delete(key);
  memoryViews.set(key, { member, filter, feed: { ...value, ...limitCachedFeed(value),
    syncedAt, validationVersion: 1, localChangedAt: validatedAt === undefined ? Date.now() : previous?.localChangedAt ?? 0, accessedAt: Date.now() } });
  if (memoryViews.size > maxCachedViews) memoryViews.delete(memoryViews.keys().next().value!);
}
export async function writeFeedCache(member: string, filter: string, value: CachedFeed) {
  if (member !== privateMember()) return;
  const generation = privateGeneration();
  const { items, next } = limitCachedFeed(value);
  if (!currentFeed(member, filter)) rememberFeed(member, filter, { ...value, items, next });
  let changed = false;
  await persist(store => {
    const live = currentFeed(member, filter) ?? { items, next, revision: value.revision };
    live.persistedAt = Date.now();
    const key = keyFor(member, filter);
    const existing = store.get(key);
    existing.onsuccess = () => {
      const previous = existing.result as FeedRecord | undefined;
      if (previous && (previous.syncedAt ?? 0) > (live.syncedAt ?? 0) && previous.revision > live.revision) return;
      changed = !previous || previous.revision !== live.revision || previous.next !== live.next ||
        JSON.stringify(previous.items) !== JSON.stringify(live.items);
      if (changed || !previous || (live.syncedAt ?? 0) > (previous.syncedAt ?? 0))
        store.put({ key, member, filter, updated: Date.now(), accessed: Date.now(), ...live, persistedAt: Date.now() } satisfies FeedRecord);
      const request = store.index("member").getAll(member);
      request.onsuccess = () => {
        const rows = (request.result as FeedRecord[]).sort((a,b) => (b.accessed ?? b.updated) - (a.accessed ?? a.updated));
        for (const row of rows.slice(maxCachedViews)) store.delete(row.key);
      };
      let purged = 0;
      const old = store.index("updated").openKeyCursor(IDBKeyRange.upperBound(Date.now()-expiry));
      old.onsuccess = () => { const cursor = old.result; if (cursor && purged++ < maxCachedViews) { store.delete(cursor.primaryKey); cursor.continue(); } };
    };
  });
  if (generation === privateGeneration()) {
    if (!filter && changed) {
      try { if (!hasStoredGlobalFeed(member)) localStorage.setItem(diskMarker, member); } catch { /* Optional. */ }
    }
    if (changed) channel?.postMessage({ type: "updated", member, filter });
  }
}
export async function clearFeedCache(member?: string) {
  try { if (!member || hasStoredGlobalFeed(member)) localStorage.removeItem(diskMarker); } catch { /* Optional. */ }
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
