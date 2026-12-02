import { CurrentGame } from "./current-game";
import { Feed } from "./feed";

export function Home({ focus, focusComment, onReady }: {
  focus?: number;
  focusComment?: number;
  onReady: () => void;
}) {
  return <>
    <h1 className="sr-only">Início do Clube dos Gamers</h1>
    <CurrentGame compact />
    <Feed focus={focus} focusComment={focusComment} onReady={onReady} />
  </>;
}
