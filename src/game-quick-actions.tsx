import { useGameFeedback } from "./game-feedback";
import { useState } from "react";
import { api, invalidateQueries, type CatalogGame } from "./api";
import { ErrorBox, Icon, Modal } from "./ui";

export function GameQuickActions({ id, personal, rating = false, ratingDialog = false, title, cycle, provider = "igdb" }: { id: number; personal?: CatalogGame["personal"]; rating?: boolean; ratingDialog?: boolean; title?: string; cycle?: number; provider?: "club" | "igdb" }) {
  const { state, error, busy, run } = useGameFeedback(id, personal);
  const [ratingOpen, setRatingOpen] = useState(false);
  const change = (field: "favorite" | "wishlist") => {
    if (!state) return;
    const selected = field === "wishlist" ? state.wishlist || state.status === "want" : state.favorite;
    const patch = { [field]: !selected, ...(field === "wishlist" && state.status === "want" ? { status: null } : {}) };
    return run(field === "favorite" ? "favorite" : "library", patch, () =>
      api(provider === "club" ? "/games/" + id + "/preferences" : "/catalog/games/" + id + "/state", "PATCH", { [field]: !selected }));
  };
  const rate = (score: number) => {
    if (!state) return;
    const nextScore = !cycle && state.rating === score ? null : score;
    return run("rating", { rating: nextScore }, async () => {
      await api(cycle ? "/cycles/" + cycle + "/rating" : "/catalog/games/" + id + "/rating", nextScore === null ? "DELETE" : "PUT", nextScore === null ? undefined : { score: nextScore });
      invalidateQueries("/collection", "/retrospective", ...(cycle
        ? ["/cycles/" + cycle, "/cycles/" + cycle + "/participants", "/cycles/current", "/club/month", "/archive"]
        : ["/catalog/games/" + id, "/catalog/personal", "/recommendations"]));
      setRatingOpen(false);
    });
  };
  const picker = <div className="star-picker collection-stars" role="group" aria-label="Sua avaliação">
    {[1,2,3,4,5].map((score) => <button key={score} type="button" aria-busy={busy("rating")} disabled={!state || busy("rating")}
      aria-label={"Avaliar com " + score + (score === 1 ? " estrela" : " estrelas")} aria-pressed={state?.rating === score}
      className={score <= (state?.rating ?? 0) ? "star active" : "star"} onClick={() => void rate(score)}><Icon name="star" /></button>)}
  </div>;
  return <><div className="game-icon-actions" aria-busy={busy("favorite") || busy("library")}>
    <button className="icon-button game-favorite-action" aria-label="Favoritar jogo" aria-pressed={!!state?.favorite} aria-busy={busy("favorite")} disabled={!state || busy("favorite")} onClick={() => void change("favorite")}><Icon name="heart" /></button>
    <button className="icon-button game-save-action" aria-label="Salvar em Quero jogar" aria-pressed={!!state?.wishlist || state?.status === "want"} aria-busy={busy("library")} disabled={!state || busy("library")} onClick={() => void change("wishlist")}><Icon name="bookmark" /></button>
  </div>
  {rating && (ratingDialog ? <button className="collection-rating" disabled={!state} aria-haspopup="dialog"
    aria-label={state?.rating ? "Sua avaliação: " + state.rating + " de 5. Alterar avaliação" : "Avaliar jogo"}
    onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); setRatingOpen(true); }}>
    <span className={state?.rating ? "collection-rating-star rated" : "collection-rating-star"} aria-hidden="true"><Icon name="star" /></span>
    <span>{state?.rating ? <><strong>{state.rating}<small>/5</small></strong><small>Sua nota</small></> : "Avaliar"}</span>
    <Icon name="arrow" width="14" height="14" />
  </button> : picker)}
  {ratingOpen && <Modal title="Sua avaliação" close={() => setRatingOpen(false)} className="collection-rating-dialog">
    {title && <p><strong>{title}</strong></p>}{picker}<ErrorBox error={error} />
  </Modal>}
  {!ratingOpen && <ErrorBox error={error} />}</>;
}
