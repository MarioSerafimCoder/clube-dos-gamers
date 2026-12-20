import { useState } from "react";
import { performanceEnabled, useDiagnosticLifecycle } from "./performance";
import { readCachedQuery, meetingDate, relativeDate, type ClubMonth } from "./api";
import { CurrentGame } from "./current-game";
import { Feed } from "./feed";

export function Home({ active, focus, focusComment, onReady, onCompose, visibleHeadings = false }: {
  active: boolean;
  focus?: number;
  focusComment?: number;
  onReady: () => void;
  onCompose: () => void;
  visibleHeadings?: boolean;
}) {
  const [gameReady, setGameReady] = useState(false);
  if (performanceEnabled) useDiagnosticLifecycle("home");
  const club = gameReady ? readCachedQuery<ClubMonth>("/club/month", true) : undefined;
  const meeting = club?.meeting;
  const poll = club?.poll;
  const pendingMeeting = meeting && (meeting.planning ? !meeting.myAvailability : meeting.starts > Date.now() / 1000 && !meeting.myAttendance);
  const pendingPoll = poll && poll.closes > Date.now() / 1000 && (poll.myNominations ?? 0) < 3;
  // The feed starts network or confirms a fresh cache before the monthly card queries.
  return <>
    <h1 className={visibleHeadings ? "home-title" : "sr-only"}>{visibleHeadings ? "Início" : "Início do Clube dos Gamers"}</h1>
    {gameReady ? <CurrentGame compact active={active} /> : <div className="card month-loading" aria-hidden="true" />}
    {(pendingMeeting || pendingPoll) && <aside className="home-pending card">
      {pendingMeeting ? <><strong>{meeting.planning ? "Escolha uma data para o encontro" : "Confirme sua presença"}</strong><a href={"#/encontro/" + meeting.id + (meeting.planning ? "?disponibilidade=1" : "")}>Responder →</a></>
        : poll && <><strong>Indique o próximo jogo</strong><span>Sorteio {relativeDate(poll.closes)} · {meetingDate(poll.closes)}</span><a href="#/clube">Indicar jogo →</a></>}
    </aside>}
    {visibleHeadings && <h2 className="home-feed-title">Feed do clube</h2>}
    <Feed active={active} focus={focus} focusComment={focusComment} onReady={onReady} onStarted={() => setGameReady(true)}
      emptyMessage="Compartilhe o que está jogando, uma descoberta ou uma lembrança com o Clube dos Gamers." onEmptyAction={onCompose} />
  </>;
}
