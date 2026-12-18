import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { api, useQuery } from "./api";
import { useNavigationState } from "./navigation-state";
import { privateGeneration } from "./private-session";

export function usePaged<T extends { id: number }>(path: string | null, version: number) {
  const query = useQuery<T[]>(path, version);
  const generation = privateGeneration();
  const scope = useMemo(() => ({ path, version, generation }), [path, version, generation]);
  const [pages, setPages] = useNavigationState<{ head: T[]; extra: T[]; more: boolean; error?: string } | undefined>("paged:" + path + ":" + version, undefined);
  const [busyScope, setBusyScope] = useState<typeof scope>();
  const request = useRef<AbortController | null>(null);
  const head = query.data ?? (query.status === "removed" ? [] : pages?.head ?? []);
  const active = useMemo(() => {
    if (!pages || query.status === "removed") return undefined;
    if (pages.head === head || !query.data) return pages;
    const ids = new Set(head.map(item => item.id));
    const tail = head.at(-1)?.id;
    // The new first page is authoritative. Keep the displaced tail when the two
    // windows overlap, otherwise resume from the new cursor to avoid gaps.
    const overlap = head.length === 30 && pages.head.some(item => ids.has(item.id));
    const extra = overlap ? [...pages.head, ...pages.extra].filter(item => !ids.has(item.id) && tail !== undefined && item.id < tail) : [];
    return { head, extra: [...new Map(extra.map(item => [item.id, item])).values()], more: overlap ? pages.more : head.length === 30 };
  }, [pages, query.data, query.status]);
  const items = [...head, ...(active?.extra ?? [])];
  useLayoutEffect(() => {
    if (active !== pages) setPages(active);
  }, [active, pages]);
  useLayoutEffect(() => {
    setBusyScope(undefined);
    return () => { request.current?.abort(); request.current = null; setBusyScope(value => value === scope ? undefined : value); };
  }, [scope]);
  useLayoutEffect(() => {
    if (request.current) { request.current.abort(); request.current = null; setBusyScope(undefined); }
  }, [query.data]);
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
        setPages({ head, extra: [...(active?.extra ?? []), ...rows.filter((row) => !ids.has(row.id))], more: rows.length === 30 });
      }
    } catch (failure) {
      if (!controller.signal.aborted) setPages({ head, extra: active?.extra ?? [], more: active?.more ?? true, error: (failure as Error).message });
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusyScope(undefined);
      }
    }
  }
  const patch = (update: (item: T) => T) => {
    if (active) setPages({ ...active, head: active.head.map(update), extra: active.extra.map(update) });
  };
  const retry = active?.error && !query.error ? () => { void next(); } : query.retry;
  return { ...query, data: items, error: query.error ?? active?.error, more: (active?.more ?? true) && items.length >= 30, busy: busyScope === scope, next, retry, patch };
}
