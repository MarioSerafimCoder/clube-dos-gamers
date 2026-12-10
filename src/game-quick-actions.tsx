import { useEffect, useRef, useState } from "react";
import { api, invalidateQueries, type CatalogGame } from "./api";
import { ErrorBox, Icon, Modal } from "./ui";

export function GameQuickActions({ id, personal, rating = false, ratingDialog = false, title, cycle, provider = "igdb" }: { id: number; personal?: CatalogGame["personal"]; rating?: boolean; ratingDialog?: boolean; title?: string; cycle?: number; provider?: "club" | "igdb" }) {
  const [state, setState] = useState(personal), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [ratingOpen, setRatingOpen] = useState(false);
  const lock = useRef(false);
  useEffect(() => { if (!lock.current) setState(personal); }, [personal]);
  const change = async (field: "favorite" | "wishlist") => {
    if (!state || lock.current) return;
    const previous = state;
    const selected = field === "wishlist" ? state.wishlist || state.status === "want" : state.favorite;
    const next = { ...state, [field]: !selected };
    if (field === "wishlist" && next.status === "want") next.status = null;
    lock.current = true; setBusy(true); setState(next); setError("");
    try {
      await api(provider === "club" ? "/games/" + id + "/preferences" : "/catalog/games/" + id + "/state", "PATCH", { [field]: next[field] });
      invalidateQueries("/games/" + id, "/catalog/games/" + id, "/catalog/personal", "/collection", "/game-lists/", "/recommendations");
    } catch (failure) { setState(previous); setError((failure as Error).message); }
    finally { lock.current = false; setBusy(false); }
  };
  const rate = async (score: number) => {
    if (!state || lock.current) return;
    const previous = state;
    const nextScore = !cycle && state.rating === score ? null : score;
    lock.current = true;
    setBusy(true);
    setState({ ...state, rating: nextScore });
    setError("");
    try {
      await api(cycle ? "/cycles/" + cycle + "/rating" : "/catalog/games/" + id + "/rating", nextScore === null ? "DELETE" : "PUT", nextScore === null ? undefined : { score: nextScore });
      invalidateQueries("/collection", "/retrospective", ...(cycle
        ? ["/cycles/" + cycle, "/cycles/" + cycle + "/participants", "/cycles/current", "/club/month", "/archive"]
        : ["/catalog/games/" + id, "/catalog/personal", "/recommendations"]));
      setRatingOpen(false);
    } catch (failure) {
      setState(previous);
      setError((failure as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const picker = <div className="star-picker collection-stars" role="group" aria-label="Sua avaliação">
    {[1,2,3,4,5].map((score) => <button key={score} type="button" disabled={!state || busy}
      aria-label={"Avaliar com " + score + (score === 1 ? " estrela" : " estrelas")} aria-pressed={state?.rating === score}
      className={score <= (state?.rating ?? 0) ? "star active" : "star"} onClick={() => void rate(score)}>★</button>)}
  </div>;
  return <><div className="game-icon-actions" aria-busy={busy}>
    <button className="icon-button game-favorite-action" aria-label="Favoritar jogo" aria-pressed={!!state?.favorite} disabled={!state || busy} onClick={() => void change("favorite")}><Icon name="heart" /></button>
    <button className="icon-button game-save-action" aria-label="Salvar em Quero jogar" aria-pressed={!!state?.wishlist || state?.status === "want"} disabled={!state || busy} onClick={() => void change("wishlist")}><Icon name="bookmark" /></button>
  </div>
  {rating && (ratingDialog ? <button className="collection-rating" disabled={!state || busy} aria-haspopup="dialog"
    aria-label={state?.rating ? "Sua avaliação: " + state.rating + " de 5. Alterar avaliação" : "Avaliar jogo"}
    onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); setRatingOpen(true); }}>
    <span className={state?.rating ? "collection-rating-star rated" : "collection-rating-star"} aria-hidden="true">★</span>
    <span>{state?.rating ? <><strong>{state.rating}<small>/5</small></strong><small>Sua nota</small></> : "Avaliar"}</span>
    <Icon name="arrow" width="14" height="14" />
  </button> : picker)}
  {ratingOpen && <Modal title="Sua avaliação" close={() => setRatingOpen(false)} className="collection-rating-dialog">
    {title && <p><strong>{title}</strong></p>}{picker}<ErrorBox error={error} />
  </Modal>}
  {!ratingOpen && <ErrorBox error={error} />}</>;
}
