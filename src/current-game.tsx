import { useEffect, useRef } from "react";
import { json, progressNames, useQuery, type Cycle, type GameDetails } from "./api";
import { useClub } from "./context";
import { ErrorBox, GameCover, Loading } from "./ui";

export function CurrentGame({ compact = false, current }: { compact?: boolean; current?: Cycle | null }) {
  const { member, version } = useClub(), query = useQuery<Cycle>(current === undefined ? "/cycles/current" : null, version, true);
  const game = current === undefined ? query.data : current;
  const participants = useQuery<{ member: string; status: keyof typeof progressNames; score: number | null }[]>(
    game && current === undefined ? "/cycles/" + game.id + "/participants" : null,
    version,
    true,
  );
  const refreshCurrent = useRef(query.retry);
  refreshCurrent.current = query.retry;
  useEffect(() => {
    if (current !== undefined) return;
    const refresh = () => { if (!document.hidden) refreshCurrent.current(); };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [current]);
  if (current === undefined && query.loading && !query.data) return <Loading />;
  if (current === undefined && query.error) return <ErrorBox error={query.error} retry={query.retry} />;
  if (!game) return <section className={"card month-empty " + (compact ? "compact" : "")}>
    <small className="eyebrow">JOGO DO MÊS</small><p>O próximo jogo ainda será escolhido.</p><a href="#/jogos/votacoes">Participar das votações →</a>
  </section>;
  const details = json<GameDetails>(game.details, {}),
    participation = json<Partial<Record<keyof typeof progressNames, number>>>(game.participation, {}),
    mine = participants.data?.find((participant) => participant.member === member.id);
  const myProgress = current === undefined ? mine?.status : current?.myProgress,
    myRating = current === undefined ? mine?.score : current?.myRating;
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
