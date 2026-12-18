import { useLayoutEffect, useMemo, useState, type SetStateAction } from "react";
import { onPrivateReset, privateGeneration, privateMember } from "./private-session";

// Navigation snapshots only; query freshness and authorization stay in their modules.
const snapshots = new Map<string, unknown>();
const limit = 64;
export function clearCatalogNavigation(member: string) {
  try { for (const key of Object.keys(localStorage)) if (key.startsWith("club-games-explorer:" + member + ":")) localStorage.removeItem(key); } catch { /* Optional storage. */ }
}
const navigationKey = "clube-navigation-v1";
const persistent = (key: string) => key.startsWith("scroll:") || key.startsWith("destination:") ||
  /^collection:[^:]+:(filter|pages|list-pages)$/.test(key) ||
  /^paged:\/(archive|polls|meetings|notifications)(?:\?[^:]*)?:\d+$/.test(key);
function saveNavigation() {
  const member = privateMember();
  if (!member) return;
  try {
    const entries: [string, unknown][] = [];
    let size = 0;
    for (const entry of [...snapshots].reverse()) {
      if (!persistent(entry[0])) continue;
      const bytes = JSON.stringify(entry).length;
      if (size + bytes > 180000) continue;
      entries.push(entry); size += bytes;
    }
    localStorage.setItem(navigationKey, JSON.stringify({ member, entries: entries.reverse(), saved: Date.now() }));
  } catch { /* Optional. */ }
}
export function restoreNavigation(member: string) {
  if (privateMember() !== member) return;
  try {
    const stored = JSON.parse(localStorage.getItem(navigationKey) ?? "null");
    if (!stored || stored.member !== member || stored.saved < Date.now() - 86400000 || !Array.isArray(stored.entries)) { localStorage.removeItem(navigationKey); return; }
    for (const [key, value] of stored.entries.slice(-limit)) if (typeof key === "string" && persistent(key)) snapshots.set(key, value);
  } catch { /* Optional. */ }
}
onPrivateReset((previous, reason) => {
  snapshots.clear();
  if (previous) clearCatalogNavigation(previous);
  if (previous || reason !== "account-change") {
    try { localStorage.removeItem(navigationKey); } catch { /* Optional. */ }
  }
});
if (typeof window !== "undefined") window.addEventListener("pagehide", saveNavigation);
export function rememberNavigation(key: string, value: unknown, generation = privateGeneration()) {
  if (generation !== privateGeneration()) return;
  snapshots.delete(key);
  snapshots.set(key, value);
  if (snapshots.size > limit) snapshots.delete(snapshots.keys().next().value!);
}
export const readNavigation = <T,>(key: string) => snapshots.get(key) as T | undefined;
export const catalogRoute = (route: string) => /^\/jogos(?:\/(?:explorar|catalogo))?$/.test(route.split("?")[0]);

export function useNavigationState<T>(key: string, initial: T) {
  const generation = useMemo(privateGeneration, []);
  const restored = useMemo(() => readNavigation<T>(key) ?? initial, [key]);
  const [state, setState] = useState({ key, value: restored });
  const value = state.key === key ? state.value : restored;
  useLayoutEffect(() => { rememberNavigation(key, value, generation); }, [key, value, generation]);
  const set = (action: SetStateAction<T>) => setState(previous => ({ key, value: typeof action === "function"
    ? (action as (value: T) => T)(previous.key === key ? previous.value : restored) : action }));
  return [value, set] as const;
}
