import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { api, useQuery } from "./api";
import { useNavigationState } from "./navigation-state";
import { privateGeneration } from "./private-session";

export function usePaged<T extends { id: number }>(path: string | null, version: number) {
  const query = useQuery<T[]>(path, version);
  const generation = privateGeneration();
  const scope = useMemo(() => ({ path, version, generation }), [path, version, generation]);
  const [pages, setPages] = useNavigationState<{ extra: T[]; more: boolean; error?: string } | undefined>("paged:" + path + ":" + version, undefined);
  const [busyScope, setBusyScope] = useState<typeof scope>();
  const request = useRef<AbortController | null>(null);
  const active = pages;
  const items = [...(query.data ?? []), ...(active?.extra ?? [])];
  useLayoutEffect(() => {
    setBusyScope(undefined);
    return () => { request.current?.abort(); request.current = null; setBusyScope(value => value === scope ? undefined : value); };
  }, [scope]);
  async function next() {
    if (!path || request.current || !items.length) return;
    const controller = new AbortController();
    request.current = controller;
    setBusyScope(scope);
    try {
      const rows = await api<T[]>(path + (path.includes("?") ? "&" : "?") + "before=" + items.at(-1)!.id,
        "GET", undefined, controller.signal);
      if (!controller.signal.aborted && request.current === controller && generation === privateGeneration()) {
        const ids = new Set(items.map((item) => item.id));
        setPages({ extra: [...(active?.extra ?? []), ...rows.filter((row) => !ids.has(row.id))], more: rows.length === 30 });
      }
    } catch (failure) {
      if (!controller.signal.aborted) setPages({ extra: active?.extra ?? [], more: active?.more ?? true, error: (failure as Error).message });
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusyScope(undefined);
      }
    }
  }
  const retry = active?.error && !query.error ? () => { void next(); } : query.retry;
  return { ...query, data: items, error: query.error ?? active?.error, more: (active?.more ?? true) && items.length >= 30, busy: busyScope === scope, next, retry };
}
