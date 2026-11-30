import { json, progressNames, useQuery, type Cycle, type GameDetails } from "./api";
import { useClub } from "./context";
import { ErrorBox, GameCover, Loading } from "./ui";

export function CurrentGame({ compact = false }: { compact?: boolean }) {
  const { version } = useClub(), query = useQuery<Cycle>("/cycles/current", version, true);
  if (query.loading && !query.data) return <Loading />;
  if (query.error) return <ErrorBox error={query.error} retry={query.retry} />;
  if (!query.data) return <section className={"card month-empty " + (compact ? "compact" : "")}>
    <small className="eyebrow">JOGO DO MÊS</small><p>O próximo jogo ainda será escolhido.</p><a href="#/jogos/votacoes">Participar das votações →</a>
  </section>;
  const game = query.data, details = json<GameDetails>(game.details, {}),
    participation = json<Partial<Record<keyof typeof progressNames, number>>>(game.participation, {});
  return <section className={"month-card " + (compact ? "compact" : "")}>
    <div className="month-content"><small className="eyebrow">JOGO DO MÊS</small><h2>{game.title}</h2>
      <p className="muted">{game.year} <span>·</span> {game.platform}</p>
      <a className="button cream" href={"#/ciclo/" + game.id}>Ver detalhes <span>→</span></a></div>
    <GameCover cover={details.cover} title={game.title} priority />
    {!compact && <footer>{game.participants} {game.participants === 1 ? "integrante participando" : "integrantes participando"}
      <span>{participation.playing ?? 0} jogando · {participation.tried ?? 0} experimentaram · {participation.finished ?? 0} finalizaram</span></footer>}
  </section>;
}
