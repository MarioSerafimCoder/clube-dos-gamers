import { useEffect, useState, useRef } from "react";
import { diagnostic, performanceEnabled } from "./performance";
import { assertPrivateGeneration, onPrivateReset, privateGeneration, privateSignal, resetPrivateSession, privateMember } from "./private-session";
import { QueryCache } from "./query-cache";
import { beginPriorityWork, prefetch, prefetchResponse, prefetchSkipped, remotePrefetchAllowed } from "./prefetch";
import { patchFeedViews, patchFeedAuthor } from "./feed-cache";
import type { ProfileInput, FeedPost } from "../shared/contracts";
import type { CollectionPage } from "../shared/collection";
import type { GameListDetail } from "../shared/game-lists";
import type { Member } from "../shared/contracts";
import type { CyclePhase, MeetingPhase, MeetingSync } from "../shared/meeting-sync";
export type { CyclePhase, MeetingPhase } from "../shared/meeting-sync";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}
export const membershipLost = (error: unknown) => error instanceof ApiError &&
  (error.status === 401 || error.status === 403 && ["member_inactive", "member_missing"].includes(error.code ?? ""));
const pending = new Map<string, { value: Promise<unknown>; controller: AbortController }>();
const listeners = new Map<string, Set<() => void>>();
const cached = new QueryCache(100, path => Boolean(listeners.get(path)?.size));
const orphans = new Map<string, number>();
let cancellation: ReturnType<typeof setTimeout> | undefined;
const notifyQuery = (path: string) => listeners.get(path)?.forEach(listener => listener());
const retainedQueriesKey = "clube-private-queries-v1";
const persistentQuery = (path: string) => {
  const route = path.split("?")[0];
  return /^\/members\/[^/]+(?:\/(progress-summary|achievements|history))?$/.test(route) ||
    /^\/(cycles\/current|club\/month|collection|archive|game-lists|retrospective|meetings|notifications)$/.test(route);
};
let saveTimer: ReturnType<typeof setTimeout> | undefined;
function saveQueries() {
  clearTimeout(saveTimer);
  const member = privateMember();
  if (!member) return;
  try {
    const entries = [];
    let bytes = 0;
    for (const [path, entry] of [...cached.entries].reverse()) {
      if (!persistentQuery(path) || entry.removed || entry.data === undefined || entry.until <= Date.now()) continue;
      const record = JSON.stringify([path, entry.data]);
      if (bytes + record.length > 180000) continue;
      entries.push(JSON.parse(record)); bytes += record.length;
      if (entries.length >= 36) break;
    }
    localStorage.setItem(retainedQueriesKey, JSON.stringify({ member, entries, saved: Date.now() }));
  } catch { /* Optional storage. */ }
}
function queueQuerySave(path: string) {
  if (!privateMember() || !persistentQuery(path)) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveQueries, 350);
}
export function restorePrivateQueries(member: string) {
  if (privateMember() !== member) return;
  try {
    const stored = JSON.parse(localStorage.getItem(retainedQueriesKey) ?? "null");
    if (!stored || stored.member !== member || stored.saved < Date.now() - 86400000 || !Array.isArray(stored.entries)) {
      localStorage.removeItem(retainedQueriesKey); return;
    }
    for (const [path, data] of stored.entries.slice(0, 36)) if (typeof path === "string" && persistentQuery(path)) cached.restore(path, data);
  } catch { /* Optional storage. */ }
}
if (typeof window !== "undefined") window.addEventListener("pagehide", saveQueries);
function rememberQuery(path: string, data: unknown) { cached.set(path, data); queueQuerySave(path); }
function cancelQuery(path: string) {
  pending.get(path)?.controller.abort(); pending.delete(path); orphans.delete(path);
}
function cancelOrphans() {
  clearTimeout(cancellation);
  const now = Date.now();
  for (const [path, until] of orphans) {
    if (listeners.get(path)?.size) orphans.delete(path);
    else if (until <= now) cancelQuery(path);
  }
  cancellation = orphans.size ? setTimeout(cancelOrphans, Math.max(1, Math.min(...orphans.values()) - now)) : undefined;
}
const matchesQuery = (path: string, prefix: string) => prefix.includes("?") ? path === prefix
  : path.split("?")[0] === prefix || prefix.endsWith("/") && path.split("?")[0].startsWith(prefix);
function invalidateKey(path: string, revive = false) {
  if (performanceEnabled) diagnostic("query:invalidate", path);
  cancelQuery(path); cached.invalidate(path, revive); queueQuerySave(path); notifyQuery(path);
}
export function sessionPerson(member: Member): Person {
  return { id: member.id, name: member.name ?? "Meu perfil", nickname: member.nickname ?? null,
    profile: member.profile ?? "{}", avatar: member.avatar ?? null, cover: member.cover ?? null };
}
export function primeSessionProfile(member: Member) {
  if (member.name !== undefined) rememberQuery("/members/" + member.id, sessionPerson(member));
}
export function clearRequests() {
  for (const path of pending.keys()) cancelQuery(path);
  cached.clear(); orphans.clear(); clearTimeout(cancellation);
}
onPrivateReset((previous, reason) => {
  clearRequests(); listeners.clear(); clearTimeout(saveTimer);
  // First binding after reload keeps the matching disk snapshot until restore checks the owner.
  if (previous || reason !== "account-change") {
    try { localStorage.removeItem(retainedQueriesKey); } catch { /* Optional storage. */ }
  }
});
export function invalidateQueries(...prefixes: string[]) {
  for (const path of new Set([...pending.keys(), ...cached.entries.keys(), ...listeners.keys()]))
    if (prefixes.some(prefix => matchesQuery(path, prefix))) invalidateKey(path);
}
export function removeQueries(...prefixes: string[]) {
  for (const path of new Set([...pending.keys(), ...cached.entries.keys(), ...listeners.keys(), ...prefixes]))
    if (prefixes.some(prefix => matchesQuery(path, prefix))) {
      cancelQuery(path); cached.remove(path, "Conteúdo indisponível."); queueQuerySave(path); notifyQuery(path);
    }
}
export function setQueryData<T>(path: string, update: (previous: T | undefined) => T | undefined) {
  const previous = cached.get(path)?.data as T | undefined;
  const value = update(previous);
  if (value === undefined || value === previous) return;
  cancelQuery(path); rememberQuery(path, value); notifyQuery(path);
}
export function updateQueryPages<T>(route: string, update: (page: T, key: string) => T) {
  // setQueryData changes the cache's LRU order. Snapshot keys before iterating.
  for (const key of [...cached.entries.keys()]) {
    if (matchesQuery(key, route)) setQueryData<T>(key, page => page === undefined ? undefined : update(page, key));
  }
}
/** Displays a retained response without starting a request. Session cleanup clears this cache. */
export function readCachedQuery<T>(path: string, freshOnly = false): T | undefined {
  const entry = cached.get(path);
  if (!entry || entry.removed || (freshOnly && entry.expires <= Date.now())) return;
  return entry.data as T | undefined;
}
export function prefetchQuery(path: string) {
  const entry = cached.get(path);
  if (entry && !entry.removed && entry.expires > Date.now()) {
    prefetchSkipped("query", path, "fresh"); return Promise.resolve(false);
  }
  const shared = pending.get(path);
  if (shared) return shared.value.then(() => false, () => false); // Borrow real work, never start a second query.
  if (!remotePrefetchAllowed()) prefetchSkipped("query", path, "budget");
  return Promise.resolve(false); // A future remote path requires an appropriate verified/reserved budget.
}
function confirmedMutation(path: string, method: string, input: unknown, output: unknown) {
  const member = privateMember();
  if (!member || method === "GET") return;
  const result = (output ?? {}) as Record<string, unknown>;
  const post = path.match(/^\/posts\/(\d+)(?:\/(like|save|comments))?$/);
  if (post) {
    const id = Number(post[1]), action = post[2];
    if (method === "DELETE" && !action) {
      patchFeedViews(member, id, { deleted: true }); removeQueries("/posts/" + id, "/posts/" + id + "/comments");
    } else if (method === "PATCH" && !action) patchFeedViews(member, id, input as Partial<FeedPost>);
    else if (action === "like") patchFeedViews(member, id, { likes: Number(result.likes), likedByMe: Boolean(result.likedByMe) });
    else if (action === "save") patchFeedViews(member, id, { savedByMe: Boolean(result.saved) });
    else if (action === "comments" && typeof result.comments === "number") patchFeedViews(member, id, { comments: result.comments });
  }
  if (method === "DELETE" && /^\/catalog\/reviews\/\d+$/.test(path)) {
    const id = Number(path.split("/").at(-1)); patchFeedViews(member, id, { deleted: true }); removeQueries("/posts/" + id, "/posts/" + id + "/comments");
  }
  if (path === "/profile" && method === "PUT") {
    const { name, nickname, avatar, cover, ...details } = input as ProfileInput;
    const person: Person = { id: member, name, nickname, avatar: avatar ?? null, cover: cover ?? null, profile: JSON.stringify(details) };
    setQueryData<Person>("/members/" + member, () => person);
    setQueryData<Person[]>("/members", rows => rows?.map(row => row.id === member ? { id: member, name, nickname, avatar: avatar ?? null } : row));
    patchFeedAuthor(member, member, { authorName: name, authorNickname: nickname, authorAvatar: person.avatar });
    window.dispatchEvent(new CustomEvent("clube-profile-updated", { detail: person }));
  }
  const game = path.match(/^\/(games|catalog\/games)\/(\d+)\/(preferences|state)$/);
  if (game) {
    const id = Number(game[2]), provider = game[1] === "games" ? "club" : "igdb";
    // PATCH responses include unrelated columns that may already be stale.
    const fields = input as Record<string, unknown>;
    const patch = method === "DELETE" ? { status: null, wishlist: false, favorite: false }
      : method !== "PATCH" ? result : Object.fromEntries(Object.entries({ ...fields, ...result }).filter(([key]) =>
        key === "updated" || (["favorite", "wishlist", "status"].includes(key) && key in fields) || (key === "status" && "wishlist" in fields)));
    for (const [key, entry] of [...cached.entries]) {
      if (!entry.data || entry.removed) continue;
      if (key.split("?")[0] === "/collection") {
        const filter = new URLSearchParams(key.split("?")[1]).get("filter");
        setQueryData<CollectionPage>(key, page => page && ({ ...page, items: page.items.map(row => row.id === id && row.provider === provider ? { ...row, ...patch } as typeof row : row)
          .filter(row => filter !== "favorite" || !!row.favorite).filter(row => filter !== "want" || !!row.wishlist || row.status === "want") }));
        invalidateKey(key);
      } else if (/^\/game-lists\/\d+$/.test(key)) {
        setQueryData<GameListDetail>(key, list => list && list.items.some(row => row.game === id && row.provider === provider) ? ({ ...list, items: list.items.map(row => row.game === id && row.provider === provider
          ? { ...row, favorite: "favorite" in patch ? Number(patch.favorite) : row.favorite, saved: "wishlist" in patch ? Number(patch.wishlist) : row.saved } : row) }) : list);
      } else if (provider === "igdb" && key.startsWith("/catalog/personal?")) {
        setQueryData<Record<string, unknown>>(key, rows => rows && rows[id] ? { ...rows, [id]: { ...rows[id] as object, ...patch } } : rows);
      } else if (key === "/games/" + id && provider === "club") {
        setQueryData<Record<string, unknown>>(key, row => row && { ...row, ...patch });
      } else if (provider === "igdb" && key === "/catalog/games/" + id + "?personal=1") {
        setQueryData<Record<string, unknown>>(key, row => row && { ...row, personal: { ...row.personal as object, ...patch } });
        if ((input as Record<string, unknown>)?.experience) invalidateKey(key);
      }
    }
    invalidateQueries("/recommendations");
  }
}
export async function api<T = unknown>(
  path: string,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const endPriority = beginPriorityWork();
  try {
  const generation = privateGeneration();
  signal = signal ? AbortSignal.any([privateSignal(), signal]) : privateSignal();
  const binary = data instanceof Blob;
  const diagnosticStart = performanceEnabled ? performance.now() : 0;
  if (performanceEnabled) diagnostic("request:start:" + method, path);
  const request = fetch("/api" + path, {
    method,
    signal,
    credentials: "same-origin",
    headers: data
      ? { "Content-Type": binary ? data.type : "application/json" }
      : undefined,
    body: binary ? data : data === undefined ? undefined : JSON.stringify(data),
  });
  const response = performanceEnabled ? await request.catch(error => {
    if (performanceEnabled) diagnostic(signal?.aborted ? "request:cancel" : "request:network-error", path, undefined, performance.now() - diagnosticStart);
    throw error;
  }) : await request;
  assertPrivateGeneration(generation);
  prefetchResponse(response.status);
  if (performanceEnabled) diagnostic("request:end:" + method, path, response.status, performance.now() - diagnosticStart);
  const result = (await response.json().catch((error: unknown) => {
    if (signal?.aborted) throw error;
    if (response.status === 401) resetPrivateSession("authorization");
    if (response.status === 429) throw new ApiError(429, "Muitas requisições. Aguarde um momento e tente novamente.");
    throw new ApiError(response.status, response.ok
      ? "O servidor enviou uma resposta inesperada."
      : "O servidor está temporariamente indisponível.");
  })) as {
    error?: string;
    message?: string;
    fields?: string[];
    code?: string;
  };
  assertPrivateGeneration(generation);
  if (!response.ok) {
    const failure = new ApiError(
      response.status,
      (result?.error ?? result?.message ?? "Não foi possível concluir") +
        (Array.isArray(result?.fields) && result.fields.length ? " · " + result.fields.join(", ") : ""),
      result?.code,
    );
    if (membershipLost(failure)) resetPrivateSession("authorization");
    else if ([403, 404].includes(response.status) && /^\/posts\/\d+$/.test(path) && privateMember())
      patchFeedViews(privateMember()!, Number(path.split("/").at(-1)), { deleted: true });
    throw failure;
  }
  confirmedMutation(path, method, data, result);
  if ((method === "POST" || method === "PUT" || method === "PATCH") &&
    /^\/(posts(?:$|\/\d+\/(?:like|comments)$)|games\/\d+\/preferences$|catalog\/games\/\d+\/(?:state|rating|reviews)$|cycles\/\d+\/(?:progress|rating)$|polls\/\d+\/(?:vote|nominations)(?:\/\d+)?$|meetings\/\d+\/attended$|admin\/contributions\/\d+\/validate$|progression\/active$)/.test(path)) {
    window.dispatchEvent(new Event("clube-xp-action"));
  }
  return result as T;
  } finally { endPriority(); }
}
export function useQuery<T>(path: string | null, version = 0, optional = false) {
  const generation = privateGeneration();
  const [state, set] = useState<{ path: string | null; generation: number; data?: T; uncached?: boolean; error?: string }>({ path, generation });
  const [retry, setRetry] = useState(0);
  const previousVersion = useRef(version);
  const hit = path ? cached.get(path) : undefined;
  useEffect(() => {
    if (!path) return;
    prefetch.claim("query:" + path);
    let current = true;
    const reload = () => { if (!cached.entries.has(path) || cached.entries.get(path)?.removed) set({ path, generation }); setRetry(n => n + 1); };
    const subscribers = listeners.get(path) ?? new Set();
    listeners.set(path, subscribers); subscribers.add(reload); orphans.delete(path);
    const changedVersion = previousVersion.current !== version;
    previousVersion.current = version;
    if (changedVersion) { cached.invalidate(path); cancelQuery(path); }
    const entry = cached.get(path);
    let request = pending.get(path);
    if (performanceEnabled) diagnostic(request ? "query:reuse" : !entry ? "query:miss" : entry.expires <= Date.now() ? "query:stale" : "query:fresh", path);
    if (!entry?.removed && !request && (!entry || entry.expires <= Date.now())) {
      const controller = new AbortController();
      const work = { controller, value: undefined as unknown as Promise<unknown> };
      work.value = api<T>(path, "GET", undefined, controller.signal).then(data => {
        assertPrivateGeneration(generation);
        if (pending.get(path) !== work) throw new DOMException("Consulta substituída", "AbortError");
        rememberQuery(path, data);
        return data;
      }).catch(error => {
        if (generation === privateGeneration() && pending.get(path) === work && error.name !== "AbortError") {
          if (error instanceof ApiError && [401, 403, 404].includes(error.status)) { cached.remove(path, error.message, error.status); queueQuerySave(path); }
          else cached.fail(path, error.message, error instanceof ApiError ? error.status : undefined);
        }
        throw error;
      }).finally(() => { if (pending.get(path) === work) pending.delete(path); });
      request = work; pending.set(path, work);
    }
    if (request) {
      set({ path, generation });
      if (performanceEnabled) diagnostic(entry?.data === undefined ? "query:blocking" : "query:revalidate", path);
      request.value.then(data => {
        if (current && generation === privateGeneration()) set({ path, generation, data: data as T, uncached: !cached.entries.has(path) });
      }, error => {
        if (current && generation === privateGeneration() && error.name !== "AbortError")
          set({ path, generation, error: error.message });
      });
    }
    return () => {
      current = false; subscribers.delete(reload);
      if (!subscribers.size && listeners.get(path) === subscribers) {
        listeners.delete(path);
        if (pending.has(path)) { orphans.set(path, Date.now() + 150); cancelOrphans(); }
      }
    };
  }, [path, version, retry, generation]);
  const local = state.path === path && state.generation === generation ? state : undefined;
  const data = (hit?.removed ? undefined : hit?.data !== undefined ? hit.data : local?.uncached ? local.data : undefined) as T | undefined;
  const error = optional && hit?.errorStatus === 404 ? undefined : hit ? hit.error : local?.error;
  const refreshing = !!path && pending.has(path);
  const status = hit?.removed ? "removed" : data === undefined ? "unavailable" : refreshing ? "revalidating" : hit && hit.expires <= Date.now() ? "stale" : "fresh";
  return { data, error, loading: !!path && data === undefined && !error && !hit?.removed, refreshing,
    stale: status === "stale" || status === "revalidating", status,
    retry: () => { if (path) invalidateKey(path, true); } };
}
export const json = <T>(text: string | undefined, fallback: T): T => {
  try {
    return text === undefined ? fallback : JSON.parse(text) as T;
  } catch {
    return fallback;
  }
};
export const meetingDate = (seconds: number) => new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Fortaleza",
}).format(seconds * 1000);
export const date = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString("pt-BR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const relativeFormatter = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
export const relativeDate = (seconds: number) => {
  const delta = seconds - Date.now() / 1000, magnitude = Math.abs(delta);
  if (magnitude < 45) return "agora";
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [1, "second"], [60, "minute"], [3600, "hour"], [86400, "day"], [604800, "week"], [2629800, "month"], [31557600, "year"],
  ];
  let [factor, unit] = units[0];
  for (const current of units) { if (magnitude >= current[0]) [factor, unit] = current; }
  const value = delta / factor;
  return relativeFormatter.format(Math.round(value), unit);
};
export const imageUrl = (id: number, variant?: "thumb") => "/api/images/" + id + (variant ? "?variant=" + variant : "");
export const progressNames = {
  new: "Ainda não comecei",
  playing: "Jogando",
  tried: "Experimentei",
  finished: "Zerei",
  skip: "Não pretendo jogar",
};
export interface Person {
  id: string;
  name: string;
  nickname: string | null;
  profile?: string;
  avatar: number | null;
  cover?: number | null;
  birthdayMonthDay?: string | null;
}
export interface NominationStatus {
  eligible: boolean;
  available: boolean;
  reason: string | null;
  entry: { id: number; game: number; member: string } | null;
}
export const cyclePhaseLabels: Record<CyclePhase, string> = {
  playing: "Em andamento", awaiting_meeting: "Aguardando encontro", meeting: "Encontro em andamento",
  verdict: "Veredito em andamento", awaiting_close: "Aguardando encerramento", closed: "Encerrado",
};
export interface OpenCycle { id: number; month: string; phase: CyclePhase; title: string; meeting: number | null }
export interface Game {
  nomination?: NominationStatus;
  id: number;
  externalId?: number | null;
  title: string;
  platform: string;
  genre: string;
  year: number;
  details: string;
}
export interface Cycle extends Game {
  phase?: CyclePhase;
  meeting?: number | null;
  game: number;
  month: string;
  rating: number | null;
  participants: number;
  activeMembers: number;
  participation: string;
  myProgress?: "new" | "playing" | "tried" | "finished" | "skip" | null;
  myRating?: number | null;
}
export interface GameDetails {
  synopsis?: string;
  developer?: string;
  trivia?: string;
  legal?: string;
  cover?: string;
  syncSource?: string;
  alternatives?: string[];
  release?: string;
  platforms?: string[];
  genres?: string[];
  themes?: string[];
  franchises?: string[];
  publishers?: string[];
  modes?: string[];
  category?: string;
  parent?: { id: number; name: string };
  screenshots?: string[];
  artworks?: string[];
  banner?: string;
  similar?: { id: number; title: string; year: number; platforms: string[]; cover?: string }[];
  externalRating?: number;
  externalRatingCount?: number;
  criticRating?: number;
  criticRatingCount?: number;
  combinedRating?: number;
  combinedRatingCount?: number;
}
export interface CatalogGame {
  maxYear?: number;
  coverOriginal?: string;
  coverImageId?: string;
  videos?: import("../shared/catalog-cache").CatalogVideo[];
  banner?: string;
  images?: import("../shared/catalog-cache").CatalogImage[];
  media?: import("../shared/catalog-cache").CatalogMedia;
  video?: import("../shared/catalog-cache").CatalogVideo | null;
  limited?: boolean;
  id: number;
  title: string;
  year?: number;
  release?: string;
  alternatives: string[];
  platforms: string[];
  platformOptions: { id: number; name: string }[];
  platformIds: number[];
  drawParent?: number;
  genres: string[];
  genreOptions: { id: number; name: string }[];
  genreIds: number[];
  themes: string[];
  themeOptions: { id: number; name: string }[];
  themeIds: number[];
  franchises: string[];
  publishers: string[];
  developers: string[];
  modes: string[];
  category?: string;
  parent?: { id: number; name: string; first_release_date?: number };
  synopsis?: string;
  storyline?: string;
  source?: string;
  cover?: string;
  screenshots: string[];
  artworks: string[];
  similar: { id: number; title: string; year: number; platforms: string[]; cover?: string }[];
  externalRating?: number;
  externalRatingCount: number;
  criticRating?: number;
  criticRatingCount: number;
  combinedRating?: number;
  combinedRatingCount: number;
  personal: { status: string | null; wishlist: boolean; favorite: boolean; rating: number | null };
  ratingAverage?: number | null;
  ratingCount?: number;
  reviewCount?: number;
  clubCycles?: { id: number; month: string; played: number; finished: number }[];
  experiences?: { id: number; status: "played" | "finished"; occurred: number }[];
  myReview?: { id: number; post: number; score: number | null; created: number; updated: number; body: string; spoiler: number } | null;
}
export interface CatalogPage { items: CatalogGame[]; next: string | null; metric: string }
export interface CatalogFilters {
  platforms: { id: number; name: string }[];
  genres: { id: number; name: string }[];
  themes: { id: number; name: string }[];
}
export interface Meeting {
  cycle?: number | null;
  phase?: MeetingPhase;
  id: number;
  title: string;
  starts: number;
  location: string;
  address: string;
  maps: string | null;
  description: string;
  planning?: 0 | 1;
  planning_month?: string | null;
  slotCount?: number;
  availabilityCount?: number;
  myAvailability?: number;
  intentions?: number;
  checkedIn?: number;
  myAttendance?: "yes" | "maybe" | "no" | null;
}
export interface MeetingFull extends Meeting {
  sync?: MeetingSync;
  scorePublished?:number|null;
  scoreRevision?:number|null;
  slots: { id: number; starts: number; member: string | null }[];
  attendance: { member: string; status: string | null; verified?: number; mode?: "player" | "listener" }[];
  contributions: { id: number; member: string; item: string; validated?:number }[];
}
export interface Poll {
  id: number;
  title: string;
  opens: number;
  closes: number;
  winner: number | null;
  month?: string | null;
  finalists?: string | null;
  drawnAt?: number | null;
  drawn_at?: number | null;
  draw_state?: "complete" | "needs_admin" | "preserved" | null;
  contingencyGame?: number | null;
  nominations?: number;
  myNominations?: number;
  nominatingMembers?: number;
}
export interface Nomination {
  id: number;
  poll: number;
  game: number;
  member: string;
  reason: string;
  total: number;
  title: string;
  platform: string;
  year: number;
  details: string;
  externalId: number | null;
  memberName: string;
  memberNickname: string | null;
}
export interface PollDetails extends Poll {
  options: Nomination[];
  status: "upcoming" | "open" | "closed";
  totalVotes: number;
  myVote: number | null;
  tied: boolean;
}
export interface ClubMonth {
  openCycles?: OpenCycle[];
  cycle: Cycle | null;
  poll: Poll | null;
  meeting: Meeting | null;
  draw: (Poll & { winnerTitle: string | null; contingencyTitle?: string | null }) | null;
}
export interface Notice {
  id: number;
  member: string;
  kind: string;
  ref: string;
  message: string;
  seen: number;
  created: number;
}
