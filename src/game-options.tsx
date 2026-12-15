import { useCallback, useMemo, useState } from "react";
import { api, useQuery, type Game } from "./api";
import { useClub } from "./context";
import { ErrorBox } from "./ui";
import { privateGeneration } from "./private-session";

type Page = { items: Game[]; next: number | null };
export function useGameOptions(enabled: boolean, version: number) {
  const first = useQuery<Page>(enabled ? "/game-options" : null, version);
  const [extra, setExtra] = useState<{ version: number; items: Game[]; next: number | null }>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const more = extra?.version === version ? extra : undefined;
  const next = more ? more.next : first.data?.next;
  const load = useCallback(async () => {
    if (!next || loading) return;
    const generation = privateGeneration();
    setLoading(true); setError("");
    try {
      const page = await api<Page>("/game-options?before=" + next);
      if (privateGeneration() === generation)
        setExtra({ version, items: [...more?.items ?? [], ...page.items], next: page.next });
    } catch (failure) {
      if (privateGeneration() === generation) setError((failure as Error).message);
    } finally { setLoading(false); }
  }, [next, loading, more, version]);
  return useMemo(() => ({
    items: [...first.data?.items ?? [], ...more?.items ?? []], load, next, loading, error: error || first.error, retry: first.retry,
  }), [first.data, first.error, first.retry, more, load, next, loading, error]);
}

export function MoreGames() {
  const { gameOptions } = useClub();
  return <><ErrorBox error={gameOptions.error} retry={gameOptions.next ? gameOptions.load : gameOptions.retry} />
    {gameOptions.next && <button type="button" className="text-button" disabled={gameOptions.loading} onClick={gameOptions.load}>Carregar mais jogos</button>}</>;
}
