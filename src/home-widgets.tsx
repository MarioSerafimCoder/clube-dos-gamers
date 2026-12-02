import { CurrentGame } from "./current-game";
import { Feed } from "./feed";

export function Home({ active, focus, focusComment, onReady }: {
  active: boolean;
  focus?: number;
  focusComment?: number;
  onReady: () => void;
}) {
  return <>
    <h1 className="sr-only">Início do Clube dos Gamers</h1>
    <CurrentGame compact active={active} />
    <Feed active={active} focus={focus} focusComment={focusComment} onReady={onReady} />
  </>;
}
