import { watchForeground } from "./foreground-refresh";
import { useEffect, useRef } from "react";
import { json, progressNames, readCachedQuery, useQuery, type Cycle, type GameDetails } from "./api";
import { GameMedia } from "./game-media";
import { useClub } from "./context";
import { Avatar, ErrorBox, GameCover, Loading } from "./ui";

export function CurrentGame({ compact = false, active = true }: { compact?: boolean; active?: boolean }) {
  const { version, member } = useClub(), query = useQuery<Cycle>("/cycles/current", version, true);
  const game = query.data;
  const refreshCurrent = useRef(query.retry);
  refreshCurrent.current = query.retry;
  useEffect(() => {
    if (!active) return;
    return watchForeground(() => { refreshCurrent.current(); }, 60000, "current-game:" + member.id);
  }, [active, member.id]);
  if (query.loading && !game) return <div className="card month-loading"><Loading label="Carregando jogo do mês" /></div>;
  if (query.error && !game) return <ErrorBox error={query.error} retry={query.retry} />;
  if (!game) return <section className={"card month-empty " + (compact ? "compact" : "")}>
    <small className="eyebrow">JOGO DO MÊS</small><p>O próximo jogo ainda será escolhido.</p><a href="#/clube">Acompanhar na central do clube →</a>
  </section>;
  return <CurrentGameCard game={game} compact={compact} error={query.error} retry={query.retry} />;
}

export function CurrentGameCard({ game, compact = false, error, retry }: {
  game: Cycle; compact?: boolean; error?: string; retry?: () => void;
}) {
  const { peopleById } = useClub();
  const knownPlayers = (readCachedQuery<{member: string; status: keyof typeof progressNames}[]>("/cycles/" + game.id + "/participants", true) ?? [])
    .filter(player => ["playing", "finished", "tried"].includes(player.status))
    .map(player => peopleById.get(player.member)).filter(person => !!person).slice(0, 4);
  const details = json<GameDetails>(game.details, {}),
    participation = json<Partial<Record<keyof typeof progressNames, number>>>(game.participation, {});
  const { myRating } = game;
  const myProgress = game.myProgress ?? (myRating != null ? "tried" : null);
  const action = game.phase === "closed" ? "Ver resultado" : myProgress === "playing" ? "Atualizar progresso"
    : (myProgress === "finished" || myProgress === "tried") && myRating == null ? "Avaliar jogo" : "Acompanhar jogo";
  if (compact) return <section className="month-card compact">
    <ErrorBox error={error} retry={retry} />
    <div className="month-content">
      <small className="eyebrow">Jogo do mês{game.month ? " · " + game.month.split("-").reverse().join("/") : ""}</small>
      <h2>{game.title}</h2>
      <p className="muted">{game.year} <span>·</span> {game.platform}</p>
      <a className="button cream" href={"#/ciclo/" + game.id}>Ver detalhes <span>→</span></a>
    </div>
    <GameCover cover={details.cover} title={game.title} />
  </section>;
  return <section className="month-card month-with-media">
    <ErrorBox error={error} retry={retry} />
    <div className="month-content"><small className="eyebrow">Jogo do mês</small><h2>{game.title}</h2>
      <p className="muted month-meta">{game.year} · {game.platform}</p>
      <p className="month-progress">Meu progresso: <strong>{progressNames[myProgress ?? "new"]}</strong>{myRating != null ? " · " + myRating + "/5" : ""}</p>
      {!!game.participants && <div className="month-community">
        {!!knownPlayers.length && <div className="month-player-avatars" aria-label="Integrantes participantes">{knownPlayers.map(person => <Avatar key={person.id} person={person} initialsOnly />)}</div>}
        <p>{participation.playing ?? 0} jogando · {participation.finished ?? 0} zeraram</p>
      </div>}
      <a className="button cream" href={"#/ciclo/" + game.id}>{action} <span>→</span></a>
    </div>
    <div className="month-media"><GameMedia platform={game.platform} cover={details.cover} title={game.title} priority /></div>
    <footer>{game.participants} {game.participants === 1 ? "integrante participando" : "integrantes participando"}
      <span>{participation.playing ?? 0} jogando · {participation.tried ?? 0} experimentaram · {participation.finished ?? 0} finalizaram</span></footer>
  </section>;
}
