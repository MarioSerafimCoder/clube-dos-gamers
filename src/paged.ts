import { useEffect, useState } from "react";
import { api, useQuery } from "./api";

export function usePaged<T extends { id: number }>(path: string | null, version: number) {
  const query = useQuery<T[]>(path, version), [extra, setExtra] = useState<T[]>([]),
    [more, setMore] = useState(true), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { setExtra([]); setMore(true); }, [path, version]);
  const items = [...(query.data ?? []), ...extra];
  async function next() {
    if (!path || busy || !items.length) return;
    setBusy(true);
    try {
      const rows = await api<T[]>(path + (path.includes("?") ? "&" : "?") + "before=" + items.at(-1)!.id);
      setExtra((current) => [...current, ...rows.filter((row) => !items.some((item) => item.id === row.id))]);
      setMore(rows.length === 30);
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }
  return { ...query, data: items, error: query.error ?? error, more: more && items.length >= 30, busy, next };
}
