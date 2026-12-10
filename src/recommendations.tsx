import { useState } from "react";
import type { Recommendation, RecommendationGroup } from "../shared/recommendations";
import { api, invalidateQueries, useQuery } from "./api";
import { MonthlyNominations, NominateGame } from "./nomination";
import { Empty, ErrorBox, GameCover, Loading } from "./ui";

export default function Recommendations() {
  const [related, setRelated] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [shared, setShared] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Recommendation>();
  const query = useQuery<{ groups: RecommendationGroup[]; hasRelated: boolean }>("/recommendations" + (related ? "?related=1" : ""));
  const key = (game: Recommendation) => game.provider + ":" + game.game;
  async function feedback(game: Recommendation, choice: "like" | "hide" | null) {
    setBusy(key(game));
    setError("");
    try {
      await api("/recommendations/feedback", "PUT", { provider: game.provider, game: game.game, choice });
      if (choice === "hide") setHidden(game);
      if (!choice) setHidden(undefined);
      invalidateQueries("/recommendations");
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function share(game: Recommendation) {
    const id = key(game); setBusy(id); setError(""); setShared(null);
    try {
      await api("/recommendations/share", "POST", { provider: game.provider, game: game.game });
      setShared(id); invalidateQueries("/posts");
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(""); }
  }
  return <MonthlyNominations>
    <h2>Para jogar em seguida</h2>
    <ErrorBox error={error || query.error} retry={query.error ? query.retry : undefined} />
    {query.data?.hasRelated && !related && <button type="button" className="secondary" onClick={() => setRelated(true)}>Mostrar semelhantes da IGDB</button>}
    {hidden && <p role="status">{hidden.title} foi ocultado. <button className="text-button" disabled={!!busy} onClick={() => void feedback(hidden, null)}>Desfazer</button></p>}
    {query.loading && <Loading />}
    {!query.loading && !query.error && !query.data?.groups.length && <Empty icon="game">
      Ainda não há sugestões para seu perfil. <a href="#/jogos/explorar">Explore o catálogo</a>
    </Empty>}
    {query.data?.groups.map((group) => <section className="card" key={group.title}>
      <h3>{group.title}</h3>
      <div className="related-game-grid recommendation-grid">{group.items.map((game) => <article className="recommendation" key={key(game)}>
        <a className="explore-game" href={"#/jogo/" + (game.provider === "igdb" ? "igdb-" : "") + game.game}>
          <div className="explore-cover"><GameCover cover={game.cover ?? undefined} title={game.title} /></div>
          <strong>{game.title}</strong>
          <small>{game.platform}</small>
        </a>
        <p className="muted small">{game.reason}</p>
        {["Salvos para indicar", "Candidatos para o próximo mês"].includes(group.title) && <NominateGame compact game={{ provider: game.provider, id: game.game, title: game.title }} />}
        <div className="row journal-actions">
          <button type="button" className="text-button" aria-pressed={!!game.liked} disabled={!!busy}
            onClick={() => void feedback(game, game.liked ? null : "like")}>{game.liked ? "Curti" : "Curtir sugestão"}</button>
          <button type="button" className="text-button" disabled={!!busy} onClick={() => void share(game)}>{shared === key(game) ? "Recomendado no feed" : "Recomendar ao clube"}</button>
          <button type="button" className="text-button" disabled={!!busy} onClick={() => void feedback(game, "hide")}>Ocultar</button>
        </div>
      </article>)}</div>
    </section>)}
  </MonthlyNominations>;
}
