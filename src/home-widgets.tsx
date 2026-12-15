import { useEffect, useState } from "react";
import { performanceEnabled, useDiagnosticLifecycle } from "./performance";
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
  // Feed starts its request on mount. Start the game request on the next render.
  useEffect(() => setGameReady(true), []);
  return <>
    <h1 className={visibleHeadings ? "home-title" : "sr-only"}>{visibleHeadings ? "Início" : "Início do Clube dos Gamers"}</h1>
    {gameReady ? <CurrentGame compact active={active} /> : <div className="card month-loading" aria-hidden="true" />}
    {visibleHeadings && <h2 className="home-feed-title">Feed do clube</h2>}
    <Feed active={active} focus={focus} focusComment={focusComment} onReady={onReady}
      emptyMessage="Ainda não há publicações." onEmptyAction={onCompose} />
  </>;
}
