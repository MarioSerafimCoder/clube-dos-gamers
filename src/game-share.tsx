import { useState } from "react";
import { useClub, type SharedGame } from "./context";
import { ErrorBox, Icon, Modal } from "./ui";

export function GameShare({ game, inCycle = false, showLabel = false }: {
  game: SharedGame;
  inCycle?: boolean; showLabel?: boolean;
}) {
  const { compose, notify } = useClub();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const route = inCycle ? location.hash.split("?")[0] :
    "#/jogo/" + (game.provider === "igdb" ? "igdb-" : "") + game.id;
  const url = new URL(route, location.origin + "/").href;
  const close = () => { setOpen(false); setError(""); };

  async function share(native: boolean) {
    try {
      if (native) await navigator.share({ title: game.title + " · Clube dos Gamers", url });
      else {
        await navigator.clipboard.writeText(url);
        notify("Link do jogo copiado");
      }
      close();
    } catch (cause) {
      if ((cause as Error).name !== "AbortError") setError("Selecione o endereço abaixo para copiar o link.");
    }
  }

  return <>
    <button className="icon-button secondary" type="button" aria-label="Compartilhar jogo" title="Compartilhar jogo"
      aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="share" />{showLabel && <span>Compartilhar</span>}</button>
    {open && <Modal title="Compartilhar jogo" close={close} className="club-dialog">
      <div className="game-share-actions">
        <button className="secondary" onClick={() => { close(); compose(undefined, game); }}><Icon name="comment" /> Publicar no feed</button>
        <button className="secondary" onClick={() => void share(false)}><Icon name="link" /> Copiar link</button>
        {typeof navigator.share === "function" && <button className="secondary" onClick={() => void share(true)}>
          <Icon name="share" /> Compartilhar pelo dispositivo
        </button>}
      </div>
      <ErrorBox error={error} />
      {error && <label>Link do jogo<input readOnly value={url} onFocus={(event) => event.currentTarget.select()} /></label>}
    </Modal>}
  </>;
}
