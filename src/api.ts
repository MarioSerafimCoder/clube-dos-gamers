import { useEffect, useState, useRef } from "react";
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
const pending = new Map<string, { value: Promise<unknown>; controller: AbortController }>();
const cached = new Map<string, { data: unknown; expires: number }>();
const listeners = new Map<string, Set<() => void>>();
// Memory belongs to the current authenticated session and is cleared on logout.
function freshness(path: string) {
  if (path.endsWith("/lobby") || path === "/credential/qr" || path === "/hall" || path.startsWith("/verdicts/") || path.startsWith("/official/")) return 0;
  if (/^\/(members|games)(\/|$)/.test(path)) return 120000;
  if (/^\/(settings|providers|appearance)$/.test(path)) return 300000;
  if (path === "/notifications") return 20000;
  if (path === "/cycles/current" || path === "/club/month") return 60000;
  return 30000;
}
function rememberQuery(path: string, data: unknown) {
  if (!cached.has(path) && cached.size >= 100) cached.delete(cached.keys().next().value!);
  cached.set(path, { data, expires: Date.now() + freshness(path) });
}
export function sessionPerson(member: Member): Person {
  return { id: member.id, name: member.name ?? "Meu perfil", nickname: member.nickname ?? null,
    profile: member.profile ?? "{}", avatar: member.avatar ?? null, cover: member.cover ?? null };
}
export function primeSessionProfile(member: Member) {
  if (member.name !== undefined) rememberQuery("/members/" + member.id, sessionPerson(member));
}
function forget(path: string) {
  pending.get(path)?.controller.abort();
  pending.delete(path);
  cached.delete(path);
}
export function clearRequests() {
  for (const path of pending.keys()) forget(path);
  cached.clear();
}
export function invalidateQueries(...prefixes: string[]) {
  for (const path of new Set([...pending.keys(), ...cached.keys(), ...listeners.keys()])) {
    const route = path.split("?")[0];
    if (!prefixes.some((prefix) => route === prefix || (prefix.endsWith("/") && route.startsWith(prefix)))) continue;
    forget(path);
    listeners.get(path)?.forEach((listener) => listener());
  }
}
export async function api<T = unknown>(
  path: string,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const binary = data instanceof Blob;
  const response = await fetch("/api" + path, {
    method,
    signal,
    credentials: "same-origin",
    headers: data
      ? { "Content-Type": binary ? data.type : "application/json" }
      : undefined,
    body: binary ? data : data === undefined ? undefined : JSON.stringify(data),
  });
  const result = (await response.json().catch((error: unknown) => {
    if (signal?.aborted) throw error;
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
  if (!response.ok)
    throw new ApiError(
      response.status,
      (result?.error ?? result?.message ?? "Não foi possível concluir") +
        (Array.isArray(result?.fields) && result.fields.length ? " · " + result.fields.join(", ") : ""),
      result?.code,
    );
  if ((method === "POST" || method === "PUT" || method === "PATCH") &&
    /^\/(posts(?:$|\/\d+\/(?:like|comments)$)|games\/\d+\/preferences$|catalog\/games\/\d+\/(?:state|rating|reviews)$|cycles\/\d+\/(?:progress|rating)$|polls\/\d+\/(?:vote|nominations)(?:\/\d+)?$|meetings\/\d+\/attended$|admin\/contributions\/\d+\/validate$|progression\/active$)/.test(path)) {
    window.dispatchEvent(new Event("clube-xp-action"));
  }
  return result as T;
}
export function useQuery<T>(
  path: string | null,
  version = 0,
  optional = false,
) {
  const initialState = () => {
    const hit = path ? cached.get(path) : undefined;
    return { path, data: hit?.data as T | undefined, loading: Boolean(path && !hit) };
  };
  const [state, set] = useState<{ path: string | null; data?: T; error?: string; loading: boolean }>(initialState);
  const [retry, setRetry] = useState(0);
  const previousVersion = useRef(version);
  useEffect(() => {
    if (!path) {
      set({ path, loading: false });
      return;
    }
    let current = true;
    const reload = () => setRetry((n) => n + 1);
    const subscribers = listeners.get(path) ?? new Set();
    listeners.set(path, subscribers);
    subscribers.add(reload);
    const changedVersion = previousVersion.current !== version;
    previousVersion.current = version;
    const hit = cached.get(path);
    let request = pending.get(path);
    if (!request && (changedVersion || !hit || hit.expires < Date.now())) {
      const controller = new AbortController();
      const value = api<T>(path, "GET", undefined, controller.signal);
      request = { controller, value };
      pending.set(path, request);
      value.then((data) => {
        if (pending.get(path)?.value !== value) return;
        rememberQuery(path, data);
      }).finally(() => {
        if (pending.get(path)?.value === value) pending.delete(path);
      }).catch(() => {});
    }
    if (request) set((old) => {
      const data = (hit?.data ?? (old.path === path ? old.data : undefined)) as T | undefined;
      return { path, data, loading: data === undefined };
    });
    (request?.value ?? Promise.resolve(hit?.data))
      .then((data) => {
        if (current) set({ path, loading: false, data: data as T });
      })
      .catch((e) => {
        if (e instanceof ApiError && [401, 403].includes(e.status)) cached.delete(path);
        if (e instanceof ApiError && e.status === 401) {
          clearRequests();
          window.dispatchEvent(new Event("clube-auth-invalid"));
        }
        if (current && e.name !== "AbortError")
          set({
            path,
            data: e instanceof ApiError && [401, 403, 404].includes(e.status) ? undefined : hit?.data as T | undefined,
            loading: false,
            error:
              optional && e instanceof ApiError && e.status === 404
                ? undefined
                : e.message,
          });
      });
    return () => {
      current = false;
      subscribers.delete(reload);
      queueMicrotask(() => {
        if (!subscribers.size && listeners.get(path) === subscribers) {
          listeners.delete(path);
          if (pending.has(path)) {
            pending.get(path)?.controller.abort();
            pending.delete(path);
          }
        }
      });
    };
  }, [path, version, retry, optional]);
  const { data, loading, error } = state.path === path ? state : { ...initialState(), error: undefined };
  return { data, loading, error, retry: () => path && invalidateQueries(path.split("?")[0]) };
}
export const json = <T>(text: string, fallback: T): T => {
  try {
    return JSON.parse(text) as T;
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
export const imageUrl = (id: number) => "/api/images/" + id;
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
  profile: string;
  avatar: number | null;
  cover: number | null;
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
  similar?: { id: number; title: string; year: number; platforms: string[]; cover?: string }[];
  externalRating?: number;
  externalRatingCount?: number;
  criticRating?: number;
  criticRatingCount?: number;
  combinedRating?: number;
  combinedRatingCount?: number;
}
export interface CatalogGame {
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
