import { GameCover } from "./ui";
import { gameMediaKind } from "../shared/game-media";

export function GameMedia({ platform, cover, title }: { platform: string; cover?: string; title: string }) {
  const kind = gameMediaKind(platform);
  return <div className={"platform-media media-" + kind} data-media={kind}>
    <GameCover cover={cover} title={title} priority />
  </div>;
}
