import { useState } from "react";
import type { AffinityResult } from "../shared/affinity";
import { api, invalidateQueries, useQuery } from "./api";
import { ErrorBox, Loading } from "./ui";
import { useClub } from "./context";

type Comparison = { status: "private" | "insufficient" } | { status: "ready"; result: AffinityResult };

export function AffinityPreference() {
  const { people } = useClub();
  const preference = useQuery<{ enabled: boolean }>("/affinity/preferences");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function setPreference(enabled: boolean) {
    setBusy(true); setError("");
    try {
      await api("/affinity/preferences", "PUT", { enabled });
      invalidateQueries("/affinity/preferences", ...people.map((person) => "/affinity/" + person.id));
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="card">
    <h2>Comparação de jogos</h2>
    <p>Se os dois integrantes ativarem a comparação, o clube mostra preferências em comum e uma sugestão do que jogar juntos.</p>
    <ErrorBox error={error || preference.error} retry={preference.error ? preference.retry : undefined} />
    {preference.loading && <Loading />}
    {preference.data && <label className="check">
      <input type="checkbox" checked={preference.data.enabled} disabled={busy || preference.loading}
        onChange={(event) => void setPreference(event.currentTarget.checked)} />
      Participar de comparações com outros integrantes
    </label>}
  </section>;
}

export function AffinityPanel({ memberId }: { memberId: string }) {
  const [open, setOpen] = useState(false);
  const query = useQuery<Comparison>(open ? "/affinity/" + memberId : null);
  const result = query.data?.status === "ready" ? query.data.result : undefined;
  return <details className="card" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>O que podemos jogar juntos?</summary>
    <ErrorBox error={query.error} retry={query.retry} />
    {open && query.loading && <Loading />}
    {query.data?.status === "private" && <p>A comparação exige que os dois integrantes a ativem. <a href="#/configuracoes">Ver minhas configurações</a></p>}
    {query.data?.status === "insufficient" && <p>Ainda não há registros suficientes para estimar a afinidade.</p>}
    {result && <>
      <h2>{result.score}% de afinidade estimada</h2>
      <p>O cálculo pondera preferências, partidas, notas e participação em comum quando há dados dos dois lados.</p>
      {result.games.length > 0 && <p>Favoritos · {result.games.join(", ")}</p>}
      {result.platforms.length > 0 && <p>Consoles · {result.platforms.join(", ")}</p>}
      {result.genres.length > 0 && <p>Gêneros · {result.genres.join(", ")}</p>}
      {result.sharedPlayed.length > 0 && <p>Jogos que os dois experimentaram · {result.sharedPlayed.join(", ")}</p>}
      {result.ratedTogether > 0 && <p>{result.ratedTogether} jogos avaliados por ambos.</p>}
      {result.sharedCycles > 0 && <p>{result.sharedCycles} ciclos do clube em comum.</p>}
      {result.suggestions.length > 0 && <>
        <h3>Para jogar juntos</h3>
        <ul>{result.suggestions.map((game) => <li key={game.id}><a href={"#/jogo/" + game.id}>{game.title}</a> · {game.platform}</li>)}</ul>
      </>}
    </>}
  </details>;
}
