import { useCallback, useMemo, useState } from "react";
import { api, useQuery, type Game } from "./api";
import { useClub } from "./context";
import { ErrorBox } from "./ui";
import { privateGeneration } from "./private-session";

type Page = { items: Game[]; next: number | null };
export function useGameOptions(enabled: boolean, version: number) {
  const generation = privateGeneration();
  const first = useQuery<Page>(enabled ? "/game-options" : null, version);
  const [extra, setExtra] = useState<{ version: number; generation: number; items: Game[]; next: number | null }>();
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<{ version: number; generation: number; cursor: number; message: string }>();
  const more = enabled && first.status !== "removed" && extra?.version === version && extra.generation === generation ? extra : undefined;
  const next = more ? more.next : first.data?.next;
  const error = failure?.version === version && failure.generation === generation && failure.cursor === next ? failure.message : undefined;
  const load = useCallback(async () => {
    if (!next || loading || first.error) return;
    setLoading(true); setFailure(undefined);
    try {
      const page = await api<Page>("/game-options?before=" + next);
      if (privateGeneration() === generation)
        setExtra({ version, generation, items: [...more?.items ?? [], ...page.items], next: page.next });
    } catch (failure) {
      if (privateGeneration() === generation) setFailure({ version, generation, cursor: next, message: (failure as Error).message });
    } finally { setLoading(false); }
  }, [next, loading, more, version, generation, first.error]);
  return useMemo(() => ({
    items: [...first.data?.items ?? [], ...more?.items ?? []], load, next, loading: loading || first.loading,
    error: first.error ?? error, retry: first.error ? first.retry : error ? load : first.retry,
  }), [first.data, first.error, first.retry, first.loading, more, load, next, loading, error]);
}

export function MoreGames() {
  const { gameOptions } = useClub();
  return <><ErrorBox error={gameOptions.error} retry={gameOptions.retry} />
    {gameOptions.next && <button type="button" className="text-button" disabled={gameOptions.loading} onClick={gameOptions.load}>Carregar mais jogos</button>}</>;
}
