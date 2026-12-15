import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ApiError, api, setQueryData, useQuery } from "./api";
import { ErrorBox, Loading, Modal } from "./ui";
import {
  collectibleNumber, collectibleToken, type Collectible, type CollectibleAlbumPage,
  type CollectibleClaim, type CollectedCard,
} from "../shared/collectibles";
import { useSession } from "./context";
import { feedback } from "./feedback";
import { defaultAppearance } from "../shared/appearance";
import { reducedMotion } from "./motion";
import { CardCamera } from "./collectible-camera";
import { CardTurn } from "./collectible-turn";
import "./collectibles.css";

const path = "/collectibles";
const cardKey = (card: Collectible) => card.edition + ":" + card.serial;
function copyLabel(_card: CollectedCard) {
  return "Carta desbloqueada";
}
function isOwned(card: Collectible): card is CollectedCard {
  return card.serial !== null && card.claimedAt !== null && card.front !== null;
}

export default function CollectibleAlbum({ close }: { close: () => void }) {
  const { member, playFeedback } = useSession();
  const [pages, setPages] = useState<number[]>([]);
  const currentPath = pages.length ? path + "?before=" + pages.at(-1) : path;
  const query = useQuery<CollectibleAlbumPage>(currentPath);
  const [scan, setScan] = useState(false);
  const [reveal, setReveal] = useState<CollectedCard>();
  const [detail, setDetail] = useState<CollectedCard>();
  const [arrival, setArrival] = useState<CollectedCard>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState("");
  const [showManual, setShowManual] = useState(false);
  const active = useRef(true);
  const pending = useRef(false);
  const visited = useRef(new Set<string>());
  const arrivalButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => { visited.current.add(currentPath); }, [currentPath]);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      // A navegação retém a tela, mas o retorno ao álbum exige outro toque para abrir a câmera.
      setScan(false);
    };
  }, []);
  useEffect(() => { if (arrival && !reveal && !detail) arrivalButton.current?.focus(); }, [arrival, reveal, detail]);
  useEffect(() => { if (showManual && !scan && !busy) input.current?.focus(); }, [showManual, scan, busy]);

  async function redeem(value: string) {
    if (pending.current) return;
    const qr = value.trim();
    setScan(false);
    if (!collectibleToken.test(qr)) {
      setError("Use o QR Code de uma carta do Clube dos Gamers.");
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await api<CollectibleClaim>(path + "/redeem", "POST", { qr });
      for (const key of visited.current) setQueryData<CollectibleAlbumPage>(key, page => {
        if (!page) return page;
        const inPage = page.cards.some(card => card.edition === result.card.edition);
        const cards = inPage ? page.cards.filter(card =>
          card.edition !== result.card.edition || (card.serial !== null && card.serial !== result.card.serial))
          .concat(result.card).sort((a, b) => b.edition - a.edition || (a.serial ?? 0) - (b.serial ?? 0)) : page.cards;
        return { ...page, cards, collected: result.collected, released: result.released };
      });
      if (!active.current) return;
      setManual("");
      setShowManual(false);
      if (result.alreadyOwned) setDetail(result.card);
      else setReveal(result.card);
    } catch (failure) {
      if (!active.current) return;
      setError(failure instanceof ApiError ? (failure.status === 401 ? "Sessão expirada. Entre novamente para resgatar a carta." : failure.message)
        : "A conexão foi interrompida. Reconecte-se e tente o mesmo código.");
      playFeedback("error");
    } finally {
      pending.current = false;
      if (active.current) setBusy(false);
    }
  }

  const cards = query.data?.cards ?? [];
  const recentOutsidePage = arrival && !cards.some(card => cardKey(card) === cardKey(arrival));
  function closeAlbum() {
    setScan(false);
    close();
  }
  return <Modal title={detail ? detail.title : "Minha coleção de cartas"} close={closeAlbum}
    className={`collectible-album${scan ? " collectible-scanning" : ""}${reveal ? " collectible-cinematic" : detail ? " collectible-inspection" : ""}`}
    swipeToClose={!scan && !reveal}>
    {reveal ? <CardReveal card={reveal} onSound={() => playFeedback("card")} onFinish={() => {
      setArrival(reveal);
      setReveal(undefined);
    }} /> : detail ? <CardDetail card={detail} close={() => setDetail(undefined)} /> : <>
      <div className="collectible-actions">
        {!scan && <button className="primary" type="button" disabled={busy || (Boolean(query.error) && !query.data)}
          onClick={() => { setError(""); setShowManual(false); setScan(true); }}>Escanear QR da carta</button>}
        <button className="text-button" type="button" disabled={busy} aria-expanded={showManual}
          onClick={() => { setScan(false); setShowManual(!showManual); }}>Digitar código manualmente</button>
      </div>
      {scan && <>
        <CardCamera onRead={qr => {
          feedback("select", { ...(member.appearance ?? defaultAppearance), sound: false });
          void redeem(qr);
        }} onError={message => { setScan(false); setError(message); }} />
        <button className="secondary" type="button" onClick={() => setScan(false)}>Fechar câmera</button>
      </>}
      {showManual && !scan && <form className="collectible-manual" onSubmit={e => { e.preventDefault(); void redeem(manual); }}>
        <label htmlFor="collectible-code">Código da carta</label>
        <input id="collectible-code" ref={input} value={manual} onChange={e => setManual(e.target.value)}
          autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={64} required disabled={busy} />
        <button className="secondary" disabled={busy} type="submit">Resgatar</button>
      </form>}
      {error && <ErrorBox error={error} />}
      <ErrorBox error={query.error} retry={query.retry} />
      {busy && <p className="collectible-validating" role="status">Validando sua carta…</p>}
      {!scan && !busy && <>
        {query.loading && <Loading />}
        {query.data && query.data.released > 0 && <div className="collectible-progress">
          <span>{query.data.collected} de {query.data.released} edições colecionadas</span>
          <progress aria-label="Progresso da coleção" max={query.data.released} value={query.data.collected} />
        </div>}
        {query.data && query.data.released === 0 && !arrival && <div className="collectible-empty">
          <div className="collectible-empty-art" aria-hidden="true"><span>✦</span></div>
          <h3>O álbum está pronto</h3>
          <p>As cartas aparecem aqui quando uma edição é lançada.</p>
        </div>}
        {recentOutsidePage && <div className="collectible-recent">
          <button className="secondary" ref={arrivalButton} onClick={() => setDetail(arrival)}>
            Ver carta adicionada ao álbum · {arrival.title}
          </button>
        </div>}
        <div className="collectible-grid">{cards.map(card => {
          const opened = isOwned(card);
          const added = arrival && cardKey(arrival) === cardKey(card);
          const tile = <>
            <span className="collectible-tile-art">
              <img src={opened ? card.front : card.back} alt="" loading="lazy" decoding="async" />
              {!opened && <span>Bloqueada</span>}
            </span>
            <strong>{opened ? card.title : "Edição " + collectibleNumber(card.edition)}</strong>
            {opened && <small>Edição {collectibleNumber(card.edition)}</small>}
          </>;
          return opened ? <button key={cardKey(card)} ref={added ? arrivalButton : undefined}
            className="collectible-tile" data-added={Boolean(added)} onClick={() => setDetail(card)}>{tile}</button>
            : <div key={cardKey(card)} className="collectible-tile collectible-locked">{tile}</div>;
        })}</div>
        {(pages.length > 0 || query.data?.next != null) && <div className="collectible-actions">
          <button className="secondary" disabled={!pages.length} onClick={() => setPages(previous => previous.slice(0, -1))}>Edições mais novas</button>
          <button className="secondary" disabled={query.data?.next == null}
            onClick={() => setPages(previous => [...previous, query.data!.next!])}>Edições anteriores</button>
        </div>}
      </>}
    </>}
  </Modal>;
}

function CardDetail({ card, close }: { card: CollectedCard; close: () => void }) {
  const [back, setBack] = useState(false);
  const [zoom, setZoom] = useState(false);
  return <div className="collectible-detail">
    <div className="collectible-detail-heading"><span className="collectible-status-tag">NO SEU ÁLBUM</span><h3>{card.title}</h3></div>
    <div className="collectible-stage">
      <div className="collectible-aura" aria-hidden="true" />
      <CardTurn card={card} back={back} onTurn={() => setBack(value => !value)} zoom={zoom} />
    </div>
    <div className="collectible-card-information">
      <p>{card.game} · Edição {collectibleNumber(card.edition)}</p>
      <p>{copyLabel(card)}</p>
    </div>
    <div className="collectible-actions">
      <button className="secondary" onClick={() => setBack(!back)}>Ver {back ? "frente" : "verso"}</button>
      <button className="secondary" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? "Reduzir arte" : "Ampliar arte"}</button>
    </div>
    <button className="text-button" onClick={close}>Voltar ao álbum</button>
  </div>;
}

function CardReveal({ card, onSound, onFinish }: { card: CollectedCard; onSound: () => void; onFinish: () => void }) {
  const [phase, setPhase] = useState<"loading" | "playing" | "summary" | "done">(() => reducedMotion() ? "done" : "loading");
  const [turned, setTurned] = useState(false);
  const front = useRef<HTMLImageElement>(null);
  const back = useRef<HTMLImageElement>(null);
  const store = useRef<HTMLButtonElement>(null);
  const sound = useRef(onSound);
  const sounded = useRef(false);
  useLayoutEffect(() => { sound.current = onSound; }, [onSound]);
  const skip = () => setPhase("done");
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => { if (preference.matches) setPhase("done"); };
    preference.addEventListener("change", change);
    return () => preference.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (phase !== "loading") return;
    let cancelled = false;
    const ready = () => { if (!cancelled) setPhase(value => value === "loading" ? "playing" : value); };
    const timeout = window.setTimeout(ready, 1500);
    void Promise.allSettled([front.current?.decode(), back.current?.decode()]).then(ready);
    return () => { cancelled = true; window.clearTimeout(timeout); };
  }, [phase]);
  const cinematic = phase === "playing" || phase === "summary";
  useEffect(() => {
    if (!cinematic) return;
    const chime = window.setTimeout(() => {
      sounded.current = true;
      sound.current();
    }, 2800);
    const summary = window.setTimeout(() => setPhase("summary"), 3500);
    const finish = window.setTimeout(() => setPhase("done"), 4000);
    return () => [chime, summary, finish].forEach(window.clearTimeout);
  }, [cinematic]);
  useEffect(() => {
    if (phase !== "done") return;
    store.current?.focus();
    if (!sounded.current) {
      sounded.current = true;
      sound.current();
    }
  }, [phase]);

  const revealed = phase === "summary" || phase === "done";
  return <div className="collectible-reveal" data-phase={phase} aria-busy={phase === "loading"}>
    <div className="collectible-reveal-heading" role="status" aria-atomic="true">
      <span className="collectible-status-tag"><span aria-hidden="true">✦</span> {revealed ? "CARTA DESBLOQUEADA" : "NOVA DESCOBERTA"} <span aria-hidden="true">✦</span></span>
      {revealed ? <h3>Nova carta desbloqueada!</h3> : <h3>{phase === "loading" ? "Preparando a revelação…" : "Revelando sua carta…"}</h3>}
    </div>
    <div className="collectible-stage">
      <div className="collectible-aura" aria-hidden="true" />
      <div className="collectible-rays" aria-hidden="true" />
      <div className="collectible-pixels" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /></div>
      <CardTurn card={card} enabled={phase === "done"} back={turned} onTurn={() => setTurned(value => !value)} frontRef={front} backRef={back} />
    </div>
    {revealed && <div className="collectible-card-information">
      <strong>{card.title}</strong>
      <p>{card.game} · Edição {collectibleNumber(card.edition)}</p>
      <p className="collectible-confirmed"><span aria-hidden="true">✓</span> A carta já faz parte do seu álbum.</p>
    </div>}
    <div className="collectible-reveal-controls">
      {phase === "done" ? <button className="primary" ref={store} onClick={onFinish}>Guardar no álbum</button>
        : <button className="secondary" onClick={skip}>Pular animação</button>}
    </div>
  </div>;
}
