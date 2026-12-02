import { useEffect, useRef } from "react";
import { json, progressNames, useQuery, type Cycle, type GameDetails } from "./api";
import { useClub } from "./context";
import { ErrorBox, GameCover, Loading } from "./ui";

export function CurrentGame({ compact = false }: { compact?: boolean }) {
  const { version } = useClub(), query = useQuery<Cycle>("/cycles/current", version, true);
  const game = query.data;
  const refreshCurrent = useRef(query.retry);
  refreshCurrent.current = query.retry;
  useEffect(() => {
    const refresh = () => { if (!document.hidden) refreshCurrent.current(); };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  if (query.loading && !game) return <div className="card month-loading"><Loading label="Carregando jogo do mês" /></div>;
  if (query.error) return <ErrorBox error={query.error} retry={query.retry} />;
  if (!game) return <section className={"card month-empty " + (compact ? "compact" : "")}>
    <small className="eyebrow">JOGO DO MÊS</small><p>O próximo jogo ainda será escolhido.</p><a href="#/clube">Acompanhar na central do clube →</a>
  </section>;
  const details = json<GameDetails>(game.details, {}),
    participation = json<Partial<Record<keyof typeof progressNames, number>>>(game.participation, {});
  const { myRating } = game;
  const myProgress = game.myProgress ?? (myRating != null ? "tried" : null);
  return <section className={"month-card " + (compact ? "compact" : "")}>
    <div className="month-content"><small className="eyebrow">JOGO DO MÊS</small><h2>{game.title}</h2>
      <p className="muted">{game.year} <span>·</span> {game.platform}</p>
      {myProgress && <p className="muted month-progress">Seu progresso: {progressNames[myProgress]}{myRating !== null && myRating !== undefined ? " · Avaliação " + myRating + "/5" : ""}</p>}
      <a className="button cream" href={"#/ciclo/" + game.id}>Ver detalhes <span>→</span></a></div>
    <GameCover cover={details.cover} title={game.title} priority />
    {!compact && <footer>{game.participants} {game.participants === 1 ? "integrante participando" : "integrantes participando"}
      <span>{participation.playing ?? 0} jogando · {participation.tried ?? 0} experimentaram · {participation.finished ?? 0} finalizaram</span></footer>}
  </section>;
}
