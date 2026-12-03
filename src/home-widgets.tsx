import { useState } from "react";
import { CurrentGame } from "./current-game";
import { Feed } from "./feed";

export function Home({ active, focus, focusComment, onReady }: {
  active: boolean;
  focus?: number;
  focusComment?: number;
  onReady: () => void;
}) {
  const [feedSettled, setFeedSettled] = useState(false);
  return <>
    <h1 className="sr-only">Início do Clube dos Gamers</h1>
    {feedSettled ? <CurrentGame compact active={active} /> : <div className="card month-loading" aria-hidden="true" />}
    <Feed active={active} focus={focus} focusComment={focusComment} onReady={() => { setFeedSettled(true); onReady(); }} />
  </>;
}
