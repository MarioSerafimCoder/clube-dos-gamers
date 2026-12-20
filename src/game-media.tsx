import { useState, type CSSProperties } from "react";
import { GameCover, Icon, Modal } from "./ui";
import { gameMediaKind } from "../shared/game-media";
import "./game-media.css";

type MediaProps = { platform: string; cover?: string; title: string; priority?: boolean; inspectable?: boolean; allowProxy?: boolean };
type MediaKind = ReturnType<typeof gameMediaKind>;

const sprites: Partial<Record<MediaKind, { file: string; ratio: string; label: [number, number, number, number] }>> = {
  snes: { file: "snes", ratio: "474 / 365", label: [26.2, 15, 49.2, 37] },
  disc: { file: "disc", ratio: "392 / 410", label: [11, 8, 78, 84] },
  minidisc: { file: "disc", ratio: "392 / 410", label: [11, 8, 78, 84] },
  megadrive: { file: "megadrive", ratio: "443 / 339", label: [23, 27, 57.5, 50.8] },
  gb: { file: "gb", ratio: "306 / 398", label: [25, 37.7, 51.3, 41] },
  gbc: { file: "gbc", ratio: "344 / 398", label: [25.3, 44, 51.2, 37] },
};

function MediaArtwork({ platform, cover, title, priority = false, allowProxy = true }: MediaProps) {
  const kind = gameMediaKind(platform);
  const sprite = sprites[kind];
  const style = sprite ? {
    "--sprite-ratio": sprite.ratio,
    "--label-x": sprite.label[0] + "%",
    "--label-y": sprite.label[1] + "%",
    "--label-w": sprite.label[2] + "%",
    "--label-h": sprite.label[3] + "%",
  } as CSSProperties : undefined;
  return <div className={"platform-media media-" + kind + (sprite ? " media-sprite" : "")} data-media={kind} style={style}>
    {sprite && <img className="media-shell" src={"/design/game-media/" + sprite.file + ".png"} alt="" decoding="async" loading={priority ? "eager" : "lazy"} />}
    {(!sprite || cover || (kind !== "disc" && kind !== "minidisc")) && <GameCover cover={cover} title={title} priority={priority} allowProxy={allowProxy} />}
  </div>;
}

export function GameMedia(props: MediaProps) {
  const [open, setOpen] = useState(false);
  if (!props.inspectable) return <MediaArtwork {...props} />;
  return <div className="game-media-inspect">
    <MediaArtwork {...props} />
    <button className="text-button media-expand" type="button" onClick={() => setOpen(true)}><Icon name="expand" />Ampliar mídia</button>
    {open && <Modal title={props.title} className="game-media-dialog" close={() => setOpen(false)}>
      <MediaArtwork {...props} priority allowProxy={false} />
      <p>{props.platform}</p>
    </Modal>}
  </div>;
}
