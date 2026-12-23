import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ApiError, api, updateQueryPages, useQuery } from "./api";
import { ErrorBox, Icon, Loading, Modal } from "./ui";
import {
  collectibleNumber, collectibleToken, type Collectible, type CollectibleAlbumPage,
  type CollectibleClaim, type CollectedCard,
} from "../shared/collectibles";
import { useSession } from "./context";
import { feedback } from "./feedback";
import { defaultAppearance } from "../shared/appearance-values";
import { reducedMotion } from "./motion";
import { CardCamera } from "./collectible-camera";
import { CardTurn, resumeCardMotion } from "./collectible-turn";
import { AlbumArtContext, CollectibleArt, useAlbumArtCache } from "./collectible-art";
import "./collectibles.css";

const path = "/collectibles";
const cardKey = (card: Collectible) => card.edition + ":" + card.serial;
const normalizeSearch = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
function isOwned(card: Collectible): card is CollectedCard {
  return card.serial !== null && card.claimedAt !== null && card.front !== null;
}

export default function CollectibleAlbum({ close }: { close: () => void }) {
  const { member, playFeedback } = useSession();
  const artCache = useAlbumArtCache();
  const gridRegion = useRef<HTMLDivElement>(null);
  const albumScroll = useRef(0);
  const [pages, setPages] = useState<number[]>([]);
  const currentPath = pages.length ? path + "?before=" + pages.at(-1) : path;
  const query = useQuery<CollectibleAlbumPage>(currentPath);
  const [scan, setScan] = useState(false);
  const [reveal, setReveal] = useState<CollectedCard>();
  const [detail, setDetail] = useState<CollectedCard>();
  function openCard(card: CollectedCard) {
    albumScroll.current = gridRegion.current?.parentElement?.scrollTop ?? 0;
    resumeCardMotion();
    setDetail(card);
  }
  const [zoom, setZoom] = useState(false);
  useLayoutEffect(() => {
    if (!detail && !reveal && gridRegion.current?.parentElement) gridRegion.current.parentElement.scrollTop = albumScroll.current;
  }, [detail, reveal]);
  const [arrival, setArrival] = useState<CollectedCard>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [blockedDay, setBlockedDay] = useState<number>();
  const today = Math.floor(Date.now() / 86_400_000);
  const quotaReached = blockedDay === today || query.data?.remaining === 0;
  const canRedeem = Boolean(query.data) && !busy && !quotaReached && !query.error;
  const [manual, setManual] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [search, setSearch] = useState("");
  const [groupByGame, setGroupByGame] = useState(false);
  const [order, setOrder] = useState("recent");
  const active = useRef(true);
  const pending = useRef(false);
  const arrivalButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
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
      updateQueryPages<CollectibleAlbumPage>(path, (page, key) => {
        // Uma edição pode ter sido lançada depois da leitura. Preserve os cursores já visitados.
        const before = new URLSearchParams(key.split("?")[1]).get("before");
        const edition = result.card.edition;
        const inPage = (!before || edition < Number(before)) && (page.next === null || edition >= page.next);
        const cards = inPage ? page.cards.filter(card => card.edition !== edition)
          .concat(result.card).sort((a, b) => b.edition - a.edition) : page.cards;
        return { ...page, cards, collected: result.collected, released: result.released, remaining: result.remaining };
      });
      if (!active.current) return;
      setManual("");
      setShowManual(false);
      if (result.alreadyOwned) setDetail(result.card);
      else {
        setSearch("");
        setReveal(result.card);
      }
    } catch (failure) {
      if (!active.current) return;
      if (failure instanceof ApiError && failure.code === "collectibles_daily_quota_reached") setBlockedDay(today);
      setError(failure instanceof ApiError ? (failure.status === 401 ? "Sessão expirada. Entre novamente para resgatar a carta." : failure.message)
        : "A conexão foi interrompida. Reconecte-se e tente o mesmo código.");
      playFeedback("error");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const cards = query.data?.cards ?? [];
  const searchTerm = normalizeSearch(search.trim());
  const matches = (card: Collectible) => normalizeSearch(isOwned(card)
    ? `${card.title} ${card.game} #${collectibleNumber(card.edition)}`
    : `Edição #${collectibleNumber(card.edition)}`).includes(searchTerm);
  const visibleCount = cards.filter(matches).length;
  const orderedCards = [...cards].sort((a, b) => {
    if (order === "edition") return a.edition - b.edition;
    if (order === "name" && isOwned(a) && isOwned(b)) return a.title.localeCompare(b.title, "pt-BR") || a.edition - b.edition;
    return (b.claimedAt ?? 0) - (a.claimedAt ?? 0) || b.edition - a.edition;
  });
  const groups = new Map<string | null, Collectible[]>();
  for (const card of orderedCards) {
    const game = groupByGame && isOwned(card) ? card.game : null;
    const group = groups.get(game) ?? [];
    group.push(card);
    groups.set(game, group);
  }
  const recentOutsidePage = arrival && !cards.some(card => cardKey(card) === cardKey(arrival));
  function closeAlbum() {
    setScan(false);
    close();
  }
  function closeDetail() {
    setDetail(undefined);
    setZoom(false);
  }
  const albumFooter = !reveal && !detail && <div className="collectible-scan-actions">
    {quotaReached && <p role="status">Limite diário de cartas alcançado. A cota renova às 21h (Fortaleza). Reabra o álbum após esse horário.</p>}
    {!scan && <button className="collectible-scan-button" type="button" disabled={!canRedeem}
      onClick={() => { setError(""); setShowManual(false); setScan(true); }}><Icon name="qr" />Escanear QR da carta</button>}
    <button className="collectible-code-button" type="button" disabled={!canRedeem} aria-expanded={showManual}
      onClick={() => { setScan(false); setShowManual(!showManual); }}>Digitar código manualmente</button>
  </div>;
  return <AlbumArtContext.Provider value={artCache}><Modal retainBody title={detail ? "Detalhes da carta" : "Minha coleção de cartas"} close={detail ? closeDetail : closeAlbum}
    className={`collectible-album${scan ? " collectible-scanning" : ""}${reveal ? " collectible-cinematic" : detail ? " collectible-inspection" : ""}`}
    swipeToClose={!scan && !reveal && !detail} backLabel={detail ? "Voltar ao álbum" : reveal ? undefined : "Fechar"}
    footer={albumFooter}
    headerAction={detail && <button className="icon-button" type="button" aria-label={zoom ? "Reduzir arte" : "Ampliar arte"}
      aria-pressed={zoom} onClick={() => setZoom(value => !value)}><Icon name={zoom ? "shrink" : "expand"} /></button>}>
    {reveal ? <CardReveal card={reveal} onSound={() => playFeedback("card")} onFinish={() => {
      setArrival(reveal);
      setReveal(undefined);
    }} /> : detail ? <CardDetail card={detail} zoom={zoom} /> : null}
    <div ref={gridRegion} className="collectible-retained-grid" hidden={Boolean(detail || reveal)}>
      <div className="collectible-intro">
        <div>
          <h2>Minha coleção</h2>
          {query.data && <p>{query.data.collected} de {query.data.released} edições colecionadas</p>}
        </div>
        <div className="collectible-deck" aria-hidden="true"><span /></div>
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
        <button className="secondary" disabled={!canRedeem} type="submit">Resgatar</button>
      </form>}
      {error && <ErrorBox error={error} />}
      <ErrorBox error={query.error} retry={query.retry} />
      {busy && <p className="collectible-validating" role="status">Validando sua carta…</p>}
      {!scan && !busy && <>
        {query.loading && <Loading />}
        {query.data && query.data.released > 0 && <div className="collectible-filters">
          <label className="collectible-search">
            <span aria-hidden="true" />
            <input type="search" aria-label="Buscar carta ou jogo" placeholder="Buscar carta ou jogo" value={search}
              onChange={event => setSearch(event.target.value)} />
          </label>
          <div className="collectible-filter-row">
            <div className="collectible-view-mode" role="group" aria-label="Exibição da coleção">
              <button type="button" aria-pressed={!groupByGame} onClick={() => setGroupByGame(false)}>Todas</button>
              <button type="button" aria-pressed={groupByGame} onClick={() => setGroupByGame(true)}>Por jogo</button>
            </div>
            <select aria-label="Ordenar cartas" value={order} onChange={event => setOrder(event.target.value)}>
              <option value="recent">Mais recentes</option>
              <option value="edition">Nº da carta</option>
              <option value="name">Nome A–Z</option>
            </select>
          </div>
        </div>}
        {query.data && query.data.released === 0 && !arrival && <div className="collectible-empty">
          <div className="collectible-empty-art" aria-hidden="true"><span>✦</span></div>
          <h3>O álbum está pronto</h3>
          <p>As cartas aparecem aqui quando uma edição é lançada.</p>
        </div>}
        {recentOutsidePage && <div className="collectible-recent">
          <button className="secondary" ref={arrivalButton} onClick={() => openCard(arrival)}>
            Ver carta adicionada ao álbum · {arrival.title}
          </button>
        </div>}
        {query.data && cards.length > 0 && !visibleCount && <p className="collectible-no-results" role="status">Nenhuma carta encontrada nesta página.</p>}
        <div className="collectible-grid">{[...groups].flatMap(([game, group]) => [
          groupByGame && group.some(matches) && <h3 key={"game:" + (game ?? "")} className="collectible-group-title">{game ?? "Cartas bloqueadas"}</h3>,
          ...group.map(card => {
            const opened = isOwned(card);
            const added = arrival && cardKey(arrival) === cardKey(card);
            const tile = <>
              <span className="collectible-tile-art">
                <CollectibleArt path={opened ? card.front : card.back} lazy />
                {!opened && <span>Bloqueada</span>}
              </span>
              <strong>{opened ? card.title : "Edição " + collectibleNumber(card.edition)}</strong>
              {opened && <small>#{collectibleNumber(card.edition)} · {card.game}</small>}
            </>;
            return opened ? <button key={cardKey(card)} ref={added ? arrivalButton : undefined} hidden={!matches(card)}
              className="collectible-tile" data-added={Boolean(added)} onClick={() => openCard(card)}>{tile}</button>
              : <div key={cardKey(card)} className="collectible-tile collectible-locked" hidden={!matches(card)}>{tile}</div>;
          }),
        ])}</div>
        {(pages.length > 0 || query.data?.next != null) && <><p className="collectible-page-note">Busca e ordenação das cartas desta página.</p><div className="collectible-actions">
          <button className="secondary" disabled={!pages.length} onClick={() => setPages(previous => previous.slice(0, -1))}>Edições mais novas</button>
          <button className="secondary" disabled={query.data?.next == null}
            onClick={() => setPages(previous => [...previous, query.data!.next!])}>Edições anteriores</button>
        </div></>}
      </>}
    </div>
  </Modal></AlbumArtContext.Provider>;
}

function CardDetail({ card, zoom }: { card: CollectedCard; zoom: boolean }) {
  const [back, setBack] = useState(false);
  return <div className="collectible-detail">
    <div className="collectible-stage">
      <CardTurn card={card} back={back} onSideChange={setBack} zoom={zoom} sideControls>
        <div className="collectible-detail-heading">
          <div><h2>{card.title}</h2><p>{card.game}</p></div>
          <span className="collectible-edition">Carta #{collectibleNumber(card.edition)}</span>
        </div>
        <span className="collectible-owned"><Icon name="check" />Na sua coleção</span>
      </CardTurn>
    </div>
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
    const images = [front.current, back.current].filter((image): image is HTMLImageElement => !!image);
    const loaded = () => { if (images.every(image => image.complete && image.naturalWidth > 0)) ready(); };
    for (const image of images) image.addEventListener("load", loaded);
    loaded();
    return () => { cancelled = true; window.clearTimeout(timeout); for (const image of images) image.removeEventListener("load", loaded); };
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
      <CardTurn card={card} enabled={phase === "done"} back={turned} onSideChange={setTurned} frontRef={front} backRef={back} />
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
