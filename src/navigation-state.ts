import { useLayoutEffect, useMemo, useState, type SetStateAction } from "react";
import { onPrivateReset, privateGeneration } from "./private-session";

// Navigation snapshots only; query freshness and authorization stay in their modules.
const snapshots = new Map<string, unknown>();
const limit = 64;
export function clearCatalogNavigation(member: string) {
  try { for (const key of Object.keys(localStorage)) if (key.startsWith("club-games-explorer:" + member + ":")) localStorage.removeItem(key); } catch { /* Optional storage. */ }
}
onPrivateReset(previous => { snapshots.clear(); if (previous) clearCatalogNavigation(previous); });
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
