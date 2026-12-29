import { useGameFeedback } from "./game-feedback";
import { GameResult } from "./verdict";
import { lazy, Suspense, useEffect, useState } from "react";
import { api, invalidateQueries, useQuery, type CatalogGame, type Cycle } from "./api";
import { useClub } from "./context";
import { GameReturn } from "./game-return";
import { ActionForm, ErrorBox, GameCover, Icon, Loading, Modal, TextArea } from "./ui";
import { rememberCatalogGame, useCatalogOnline, useCatalogQuery } from "./catalog-cache";
import { normalizeCatalogTerm } from "../shared/catalog-cache";
import { horizontalImages } from "../shared/catalog-media";
import { Feed } from "./feed";
import { announceFeedPost } from "./feed-events";
import { NominateGame } from "./nomination";
import { GameShare } from "./game-share";
import { GameVideo } from "./game-video";
import { GameLandscape } from "./game-landscape";
import { youtubeSearch } from "./game-video-fallback";
import "./game-detail.css";

const AddToGameList = lazy(() => import("./game-lists").then((module) => ({ default: module.AddToGameList })));

const personalStatusNames: Record<string, string> = {
  want: "Quero jogar",
  playing: "Estou jogando",
  played: "Já joguei",
  finished: "Zerei",
  paused: "Em pausa",
  abandoned: "Abandonei",
};
const personalStatuses = ["want", "playing", "played", "finished", "paused", "abandoned"];
const experienceDates = (value: number) => new Date(value * 1000).toLocaleDateString("pt-BR");

export function ExternalGamePage({ id }: { id: string }) {
  const online = useCatalogOnline();
  const { version, notify } = useClub();
  const externalId = Number(id);
  const path = Number.isSafeInteger(externalId) && externalId > 0 ? "/catalog/games/" + externalId : null;
  const query = useCatalogQuery<Pick<CatalogGame, "id" | "title"> & Partial<CatalogGame>>(path);
  const privateQuery = useQuery<Pick<CatalogGame, "personal" | "ratingAverage" | "ratingCount" | "reviewCount" | "myReview" | "experiences" | "clubCycles">>(path && online ? path + "?personal=1" : null, version);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewScore, setReviewScore] = useState<number | null>(null);
  const currentCycle = useQuery<Cycle>(online ? "/cycles/current" : null);
  const [reviewDelete, setReviewDelete] = useState(false);
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);
  const privateData = online ? privateQuery.data : undefined;
  const game = query.data && {
    artworks: [], screenshots: [], alternatives: [], platforms: [], genres: [], themes: [],
    developers: [], publishers: [], franchises: [], modes: [], similar: [],
    externalRatingCount: 0, criticRatingCount: 0,
    ...query.data, ...privateData,
  };
  const { state: personal, error, busy, run } = useGameFeedback(externalId, privateData?.personal);
  const activePersonal = personal ?? privateData?.personal ?? { status: null, wishlist: false, favorite: false, rating: null };
  const review = game?.myReview ?? null;
  const gallery = game?.screenshots ?? [];
  useEffect(() => {
    if (galleryIndex === null) return;
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") setGalleryIndex((index) => index === null ? null : (index + 1) % gallery.length);
      if (event.key === "ArrowLeft") setGalleryIndex((index) => index === null ? null : (index - 1 + gallery.length) % gallery.length);
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [galleryIndex, gallery.length]);
  if (!path) return <ErrorBox error="Identificador de jogo inválido." />;
  if (query.loading && !game) return <Loading />;
  if (query.error && !game) return <>
    <GameReturn fallback="Explorar jogos" />
    <ErrorBox error={query.error} retry={query.retry} />
  </>;
  if (!game) return <Loading />;

  const artworks = [game.banner, ...(game.images ? horizontalImages(game.images).map(i => i.url) : [...game.artworks, ...gallery])].filter((url): url is string => !!url && url !== game.cover);
  const mayRefreshMedia = online && query.data && !query.limited && !game.limited && query.data.video === undefined;
  const platform = game.platformOptions?.[0]?.name ?? game.platforms[0];
  const video = game.video;
  const showTechnicalInfo = () => {
    const panel = document.getElementById("game-technical") as HTMLDetailsElement | null;
    if (!panel) return;
    panel.open = true;
    panel.querySelector("summary")?.focus({ preventScroll: true });
    panel.scrollIntoView({ block: "start" });
  };

  const refreshGame = () => invalidateQueries("/catalog/games/" + externalId, "/catalog/personal", "/collection", "/game-lists/", "/recommendations");
  const savePersonal = async (patch: Partial<CatalogGame["personal"]>, experience?: "played" | "finished") => {
    return run("favorite" in patch ? "favorite" : "library", patch, async () => {
      await api("/catalog/games/" + externalId + "/state", "PATCH", {
        ...patch,
        ...(experience ? { experience } : {}),
      });
      if (experience === "finished") notify("Jogo finalizado!", "celebrate");
      if (experience === "played") notify("Jogo marcado como jogado");
    });
  };
  const rate = (score: number) => {
    const previous = activePersonal.rating;
    return run("rating", { rating: previous === score ? null : score }, async () => {
      await api("/catalog/games/" + externalId + "/rating", previous === score ? "DELETE" : "PUT", previous === score ? undefined : { score });
      refreshGame();
    });
  };

  return (
    <>
      <article className="external-game-detail game-detail-layout">
        <section className="external-game-hero">
          <GameLandscape key={artworks.join("|")} landscape={artworks} cover={game.cover} />
          <div className="hero-shade" aria-hidden="true" />
          <GameReturn className="game-detail-back" fallback="Explorar jogos"><Icon name="arrow" width="20" height="20" /></GameReturn>
          <div className="hero-info">
            <div className="external-cover"><GameCover cover={game.cover} fallbackCover={artworks[0]} title={game.title} priority /></div>
            <div className="game-detail-heading">
              <small className="eyebrow">IGDB</small>
              <h1>{game.title}</h1>
              <p>{game.year ?? "Ano indisponível"}{game.category ? " · " + game.category : ""}</p>
              {(platform || game.genres[0]) && <div className="game-detail-chips">
                {platform && <span><Icon name="game" width="16" height="16" />{platform}</span>}
                {[...new Set(game.genres)].slice(0, 2).map(genre => <span key={genre}>{genre}</span>)}
                {game.platforms.length > 1 && <button type="button" aria-label={"Ver todas (" + game.platforms.length + ")"} onClick={showTechnicalInfo}>+{game.platforms.length - 1}</button>}
              </div>}
            </div>
          </div>
        </section>
        {game.synopsis && <section className="card prose game-synopsis"><h2>Sobre o jogo</h2><small className="muted">Texto da IGDB no idioma original</small><p>{game.synopsis.slice(0, 240)}{game.synopsis.length > 240 ? "…" : ""}</p>{(game.synopsis.length > 240 || game.storyline) && <details><summary>Ler mais</summary>{game.synopsis.length > 240 && <p>{game.synopsis.slice(240)}</p>}{game.storyline && <><h3>História</h3><p>{game.storyline}</p></>}</details>}</section>}
        {currentCycle.data && typeof currentCycle.data.title === "string" && (currentCycle.data.externalId === externalId || (currentCycle.data.year === game.year && normalizeCatalogTerm(currentCycle.data.title) === normalizeCatalogTerm(game.title))) && <aside className="game-month-context"><strong>Este é o jogo do mês</strong><p>Seu progresso no Clube: {({new:"Não comecei",playing:"Jogando",tried:"Experimentei",finished:"Zerei",skip:"Não vou participar"} as Record<string,string>)[currentCycle.data.myProgress ?? "new"] ?? "Sem registro"}{currentCycle.data.myRating != null ? " · Nota " + currentCycle.data.myRating + "/5" : " · Sem nota do mês"}</p><a href={"#/ciclo/" + currentCycle.data.id}>Ver participação no jogo do mês →</a></aside>}
        <section className="card game-nomination"><h2><Icon name="game" /> No Clube</h2>
          {game.year && game.year > (game.maxYear ?? 2006) && <p className="muted">Fora do recorte de exploração. A elegibilidade para o sorteio depende da compatibilidade.</p>}
          <NominateGame inspect game={{ provider: "igdb", id: externalId, title: game.title, year: game.year, platform: game.platforms[0], platformIds: game.platformIds, drawParent: game.drawParent ?? (game.category?.toLowerCase() === "port" ? game.parent?.id : undefined) }} /></section>
        {video && <GameVideo key={video.id} video={video} candidates={game.videos} online={online} />}
        <div className="game-action-toolbar">

          <div className="game-icon-actions" aria-label="Ações do jogo">
            <button type="button" className="icon-button secondary game-favorite-action" aria-label="Favoritar jogo" title="Favoritar jogo"
              aria-pressed={activePersonal.favorite} aria-busy={busy("favorite")} disabled={busy("favorite") || !privateData}
              onClick={() => void savePersonal({ favorite: !activePersonal.favorite })}><Icon name="heart" /><span>{activePersonal.favorite ? "Favorito" : "Favoritar"}</span></button>
            <button type="button" className="icon-button secondary game-save-action" aria-label="Salvar em Quero jogar" title="Salvar em Quero jogar"
              aria-pressed={(activePersonal.wishlist || activePersonal.status === "want")} aria-busy={busy("library")} disabled={busy("library") || !privateData}
              onClick={() => void savePersonal({ wishlist: !(activePersonal.wishlist || activePersonal.status === "want"), ...(activePersonal.status === "want" ? { status: null } : {}) })}><Icon name="bookmark" /><span>Quero jogar</span></button>
            <GameShare game={{ provider: "igdb", id: externalId, title: game.title }} showLabel />
            <Suspense fallback={null}><AddToGameList game={{ provider: "igdb", game: externalId, title: game.title, cover: game.cover ?? null }} /></Suspense>
          </div>
        </div>
        <ErrorBox error={error} />
        <section className="personal-game-card" aria-label="Biblioteca pessoal">
          {privateQuery.loading && !privateData && <p role="status">Carregando seus registros pessoais…</p>}
          <ErrorBox error={privateQuery.error} retry={privateQuery.retry} />
          <label className="game-progress-select"><span><Icon name="game" />Seu progresso</span>
            <select aria-label="Seu progresso pessoal" value={activePersonal.status ?? ""} aria-busy={busy("library")} disabled={busy("library") || !privateData} onChange={event => { const status = event.target.value || null; void savePersonal({ status }, status === "played" || status === "finished" ? status : undefined); }}>
              <option value="">Sem registro pessoal</option>{personalStatuses.map(status => <option key={status} value={status}>{personalStatusNames[status]}</option>)}
            </select>
          </label>
          <div className="personal-rating">
            <div><span className="game-rating-symbol" aria-hidden="true"><Icon name="star" /></span><div><strong>Sua avaliação</strong><small className="muted">Nota pessoal, independente da nota do jogo do mês</small></div></div>
            <div className="star-picker" role="group" aria-label="Sua avaliação pessoal de uma a cinco estrelas">
              {[1,2,3,4,5].map((score) => <button key={score} type="button" aria-label={"Avaliar com " + score + (score === 1 ? " estrela" : " estrelas")} aria-pressed={activePersonal.rating === score} className={activePersonal.rating !== null && score <= activePersonal.rating ? "star active" : "star"} aria-busy={busy("rating")} disabled={busy("rating") || !privateData} onClick={() => void rate(score)}><Icon name="star" /></button>)}
              {activePersonal.rating !== null && <button className="text-button" type="button" aria-busy={busy("rating")} disabled={busy("rating") || !privateData} onClick={() => void rate(activePersonal.rating!)}>Remover nota</button>}
            </div>
          </div>
        </section>
        <GameResult provider="igdb" id={externalId}/>
        {online && game.media?.diagnostic && game.media.status === "retry" && <p className="muted small" role="status">
          {game.media.diagnostic.includes("unverified") || game.media.diagnostic === "youtube_key_missing"
            ? "A busca automática de vídeos aguarda verificação da configuração pelo administrador."
            : game.media.diagnostic === "youtube_budget_exhausted"
              ? "O limite diário de busca de vídeos foi atingido. A busca será retomada após a renovação do limite."
              : "A busca automática de vídeos está temporariamente indisponível. Tente atualizar a mídia mais tarde."}
        </p>}
        {online && (!video || mayRefreshMedia) && <div className="game-media-update">
          {mayRefreshMedia && <button type="button" className="text-button" disabled={query.refreshing} onClick={query.retry}>
            <Icon name="reload" width="16" height="16" /> {query.refreshing ? "Atualizando mídia…" : "Atualizar mídia"}
          </button>}
          {!video && <a className="text-button" href={youtubeSearch(game.title, platform, game.year)} target="_blank" rel="noopener noreferrer">Buscar vídeo no YouTube</a>}
          {query.refreshError && <small role="status">A mídia não pôde ser atualizada agora. Tente novamente.</small>}
        </div>}
          {!!game.experiences?.length && <div className="card experience-history"><strong>Histórico de experiências</strong>{game.experiences.map((experience) => <div className="list-row" key={experience.id}><span>{experience.status === "finished" ? "Zerei" : "Já joguei"} · {experienceDates(experience.occurred)}</span><button className="text-button" aria-label="Remover registro de experiência" onClick={async () => { await api("/catalog/games/" + externalId + "/experiences/" + experience.id, "DELETE"); refreshGame(); }}>Remover</button></div>)}</div>}
        <section className="card club-rating-summary">
          <div><strong>Avaliações dos integrantes</strong><span>{game.ratingAverage == null ? "—" : Number(game.ratingAverage).toFixed(1) + " / 5"}</span><small>{game.ratingCount ?? 0} {(game.ratingCount ?? 0) === 1 ? "avaliação" : "avaliações"}</small></div>
          <div><strong>Nota de usuários IGDB</strong><span>{game.externalRating == null ? "—" : Math.round(game.externalRating) + " / 100"}</span><small>{game.externalRatingCount} avaliações externas</small></div>
          <div><strong>Nota da crítica IGDB</strong><span>{game.criticRating == null ? "—" : Math.round(game.criticRating) + " / 100"}</span><small>{game.criticRatingCount} avaliações externas</small></div>
        </section>
        {online && (query.limited || game.limited) && <p className="muted small" role="status">
          Ficha parcial da IGDB: imagens, créditos ou outros detalhes podem estar ausentes. <button className="text-button" onClick={query.retry}>Atualizar detalhes</button>
        </p>}
        {query.error && privateData && <p role="status" className="muted">Informações da IGDB indisponíveis. Seus registros continuam disponíveis.</p>}
        {!online && <p className="muted small" role="status">Sem conexão · ficha da IGDB armazenada.</p>}
        {!!game.clubCycles?.length && <section className="card">
          <h2>Participação do clube</h2>
          {game.clubCycles.map((entry) => <a className="list-row" href={"#/ciclo/" + entry.id} key={entry.id}>
            <span>{entry.month}</span><span>{entry.played} experimentaram · {entry.finished} zeraram</span>
          </a>)}
        </section>}
        <section className="card game-review-section"><div className="row between"><div><small className="eyebrow">COMUNIDADE</small><h2>Resenhas dos integrantes</h2><p className="muted">{game.reviewCount ?? 0} {(game.reviewCount ?? 0) === 1 ? "resenha" : "resenhas"}</p></div><button className="secondary" disabled={!privateData} onClick={() => { setReviewScore(review ? review.score : activePersonal.rating); setReviewOpen(true); }}>{review ? "Editar sua resenha" : "Escrever resenha"}</button></div>
          {review && <div className="review-owner-actions"><span>Sua resenha{review.score ? " · " + "★".repeat(review.score) : ""}</span><button className="text-button" onClick={() => setReviewDelete(true)}>Excluir</button></div>}
          {privateData && <Feed emptyMessage="Ainda não há resenhas deste jogo. Conte como foi sua experiência." filter={"provider=igdb&externalGame=" + externalId + "&reviewsOnly=1"} />}
        </section>
        <details id="game-technical" className="card game-quick-info"><summary>Informações técnicas</summary>
          {game.release && <p><strong>Lançamento</strong><span>{new Date(game.release + "T00:00:00Z").toLocaleDateString("pt-BR", { dateStyle: "long", timeZone: "UTC" })}</span></p>}
          {game.platforms.length > 0 && <p><strong>Plataformas</strong><span>{game.platforms.join(" · ")}</span></p>}
          {game.genres.length > 0 && <p><strong>Gêneros</strong><span>{game.genres.join(" · ")}</span></p>}
          {game.themes.length > 0 && <p><strong>Temas</strong><span>{game.themes.map(theme => ({Action:"Ação",Fantasy:"Fantasia",Science_fiction:"Ficção científica",Horror:"Terror"} as Record<string,string>)[theme] ?? theme).join(" · ")}</span></p>}
          {game.developers.length > 0 && <p><strong>Desenvolvedora</strong><span>{game.developers.join(", ")}</span></p>}
          {game.publishers.length > 0 && <p><strong>Distribuidora</strong><span>{game.publishers.join(", ")}</span></p>}
          {game.franchises.length > 0 && <p><strong>Franquia</strong><span>{game.franchises.join(", ")}</span></p>}
          {game.modes.length > 0 && <p><strong>Modos de jogo</strong><span>{game.modes.join(" · ")}</span></p>}
          {game.parent && <p><strong>Versão relacionada</strong><a href={"#/jogo/igdb-" + game.parent.id}>{game.parent.name}</a></p>}
          {game.source && <p><strong>Fonte</strong><a href={game.source} target="_blank" rel="noreferrer">Ver ficha na IGDB ↗</a></p>}
        </details>
        {game.alternatives.length > 0 && <section className="card"><h2>Títulos alternativos</h2><p>{game.alternatives.join(" · ")}</p></section>}
        {gallery.length > 0 && <details className="card game-gallery-section"><summary>Capturas de tela · {gallery.length}</summary><div className="game-gallery-strip">{gallery.map((src, index) => <button key={src} aria-label={"Ampliar captura " + (index + 1)} onClick={() => setGalleryIndex(index)}><img src={src} crossOrigin="anonymous" loading="lazy" alt={"Captura de tela de " + game.title + " · " + (index + 1)} referrerPolicy="no-referrer" /></button>)}</div></details>}
        {game.similar.length > 0 && <section className="card related-games"><h2>Jogos semelhantes na IGDB</h2><div className="related-game-grid">{game.similar.map((related) => <div className="explore-game" key={related.id}>
          <a className="explore-game-link" href={"#/jogo/igdb-" + related.id} onClick={() => rememberCatalogGame(related)}><div className="explore-cover"><GameCover cover={related.cover} title={related.title} /></div><strong>{related.title}</strong><small>{related.year} · {related.platforms.slice(0, 2).join(" · ")}</small></a>
          {related.year > (game.maxYear ?? 2006) && <small className="muted">Fora do recorte de exploração</small>}
          <a className="text-button" href={"#/jogo/igdb-" + related.id} onClick={() => rememberCatalogGame(related)}>Ver elegibilidade</a>
        </div>)}</div></section>}
      </article>
      {reviewOpen && <Modal title={review ? "Editar sua resenha" : "Escrever resenha"} close={() => setReviewOpen(false)}><ActionForm label={review ? "Salvar resenha" : "Publicar resenha"} done={() => { setReviewOpen(false); refreshGame(); notify("Resenha salva para o clube"); }} submit={async (form) => {
        const input = { body: form.get("body"), spoiler: form.has("spoiler"), score: form.get("score") ? Number(form.get("score")) : null };
        if (review) {
          const result = await api<{ id: number }>("/catalog/reviews/" + review.post, "PATCH", input);
          announceFeedPost(review.post);
          return result;
        }
        const result = await api<{ id: number; post: number }>("/catalog/games/" + externalId + "/reviews", "POST", input);
        announceFeedPost(result.post);
        return result;
      }}><TextArea label="Sua resenha" name="body" required defaultValue={review?.body ?? ""} placeholder="Conte como foi sua experiência com o jogo…" /><fieldset><legend>Nota desta resenha (opcional)</legend><p className="muted small">Começa com sua nota pessoal. Alterar aqui muda apenas a nota da resenha.</p><input type="hidden" name="score" value={reviewScore ?? ""} /><div className="star-picker" role="group" aria-label="Nota da resenha">{[1,2,3,4,5].map(score => <button type="button" key={score} className={reviewScore != null && score <= reviewScore ? "star active" : "star"} aria-label={score + " de 5 na resenha"} aria-pressed={reviewScore === score} onClick={() => setReviewScore(reviewScore === score ? null : score)}><Icon name="star" /></button>)}<button type="button" className="text-button" onClick={() => setReviewScore(null)}>Sem nota</button></div></fieldset><label className="check"><input type="checkbox" name="spoiler" defaultChecked={!!review?.spoiler} />Contém spoilers</label></ActionForm></Modal>}
      {review && reviewDelete && <Modal title="Excluir sua resenha?" close={() => setReviewDelete(false)}><p>A resenha, as curtidas e os comentários associados serão removidos.</p><ActionForm label="Excluir resenha" done={() => { setReviewDelete(false); refreshGame(); notify("Resenha excluída"); }} submit={() => api("/catalog/reviews/" + review.post, "DELETE")} /></Modal>}
      {galleryIndex !== null && <Modal title={"Captura " + (galleryIndex + 1) + " de " + gallery.length} close={() => setGalleryIndex(null)}><div className="game-lightbox"><img src={gallery[galleryIndex].replace("t_screenshot_med/", "t_screenshot_huge/")} crossOrigin="anonymous" alt={"Captura de tela de " + game.title} referrerPolicy="no-referrer" /></div><div className="row between"><button className="secondary" onClick={() => setGalleryIndex((galleryIndex - 1 + gallery.length) % gallery.length)}>Anterior</button><button className="secondary" onClick={() => setGalleryIndex((galleryIndex + 1) % gallery.length)}>Próxima</button></div></Modal>}
    </>
  );
}
