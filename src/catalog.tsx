import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { api, invalidateQueries, useQuery, type CatalogFilters, type CatalogGame, type CatalogPage, type Cycle, type Game } from "./api";
import { useClub } from "./context";
import { ActionForm, Empty, ErrorBox, GameCover, Icon, Loading, Modal, TextArea } from "./ui";
import { fetchCatalog, readCatalog, rememberCatalogGame, useCatalogOnline, useCatalogQuery } from "./catalog-cache";
import { normalizeCatalogTerm } from "../shared/catalog-cache";
import { Feed } from "./feed";
import { announceFeedPost } from "./feed-events";
import { NominateGame } from "./nomination";
import { GameQuickActions } from "./game-quick-actions";
import { GameShare } from "./game-share";
const AddToGameList = lazy(() => import("./game-lists").then((module) => ({ default: module.AddToGameList })));

type ExplorerState = {
  search: string;
  platforms: number[];
  genres: number[];
  themes: number[];
  decade: string;
  year: string;
  from: string;
  to: string;
  sort: string;
  savedVersion: number;
};
const explorerKey = "club-games-explorer";
const defaultExplorerState: ExplorerState = {
  search: "", platforms: [], genres: [], themes: [], decade: "", year: "", from: "", to: "", sort: "auto", savedVersion: 2,
};
export function clearCatalogNavigation(member: string) {
  try { for (const key of Object.keys(localStorage)) if (key.startsWith(explorerKey + ":" + member + ":")) localStorage.removeItem(key); } catch { /* Optional storage. */ }
}
function readExplorerState(key: string): ExplorerState {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return defaultExplorerState;
    const parsed: Partial<ExplorerState> = JSON.parse(saved);
    return {
      ...defaultExplorerState,
      ...parsed,
      sort: parsed.savedVersion !== 2 && parsed.sort === "popular" ? "auto" : parsed.sort ?? "auto",
      savedVersion: 2,
    };
  } catch {
    return defaultExplorerState;
  }
}
const toggleId = (values: number[], id: number) =>
  values.includes(id) ? values.filter((value) => value !== id) : [...values, id];

export function CatalogExplorer() {
  const online = useCatalogOnline();
  const { version, member } = useClub();
  const navigationKey = explorerKey + ":" + member.id + ":";
  const [saved] = useState(() => readExplorerState(navigationKey + "filters"));
  const [search, setSearch] = useState(saved.search);
  const [term, setTerm] = useState(normalizeCatalogTerm(saved.search).length >= 2 ? normalizeCatalogTerm(saved.search) : "");
  const [platforms, setPlatforms] = useState(saved.platforms);
  const [genres, setGenres] = useState(saved.genres);
  const [themes, setThemes] = useState(saved.themes);
  const [decade, setDecade] = useState(saved.decade);
  const [year, setYear] = useState(saved.year);
  const [from, setFrom] = useState(saved.from);
  const [to, setTo] = useState(saved.to);
  const [sort, setSort] = useState(saved.sort);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [older, setOlder] = useState<CatalogGame[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageError, setPageError] = useState("");
  const sentinel = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const speculation = useRef<{ path: string; promise: Promise<CatalogPage> } | undefined>(undefined);
  const loadedOffsets = useRef<string[]>([]);
  const [restoring, setRestoring] = useState(true);
  const config = useCatalogQuery<{ enabled: boolean; maxYear: number }>("/catalog");
  const filterQuery = useCatalogQuery<CatalogFilters>(config.data?.enabled ? "/catalog/filters" : null);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(normalizeCatalogTerm(search).length >= 2 ? normalizeCatalogTerm(search) : ""), 400);
    return () => clearTimeout(timer);
  }, [search]);
  const params = new URLSearchParams();
  if (term) params.set("q", term);
  if (platforms.length) params.set("platforms", [...platforms].sort((a,b) => a-b).join(","));
  if (genres.length) params.set("genres", [...genres].sort((a,b) => a-b).join(","));
  if (themes.length) params.set("themes", [...themes].sort((a,b) => a-b).join(","));
  if (decade) params.set("decade", decade);
  if (year) params.set("year", year);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (sort !== "auto") params.set("sort", sort);
  const path = !config.loading ? "/catalog/explore?" + params.toString() + "&offset=0" : null;
  const results = useCatalogQuery<CatalogPage>(path, !config.data?.enabled);
  const pageKey = navigationKey + "position";
  useEffect(() => {
    try { localStorage.setItem(navigationKey + "filters", JSON.stringify({ search, platforms, genres, themes, decade, year, from, to, sort, savedVersion: 2 })); } catch { /* Optional storage. */ }
  }, [navigationKey, search, platforms, genres, themes, decade, year, from, to, sort]);
  useEffect(() => {
    setOlder([]);
    setNext(null);
    setLoadingMore(false);
    setPageError("");
    setRestoring(true);
    loadedOffsets.current = [];
    if (!path) return;
    let active = true;
    async function restore(key: string) {
      try {
        const saved = JSON.parse(localStorage.getItem(pageKey) ?? "null") as { path: string; offsets: string[]; scroll: number } | null;
        if (saved?.path !== key) return;
        for (const offset of saved.offsets.slice(0, 7)) {
          const hit = await readCatalog<CatalogPage>(key.replace("offset=0", "offset=" + offset));
          if (!active || !hit) break;
          loadedOffsets.current.push(offset);
          setOlder(current => [...current, ...hit.data.items]);
          setNext(hit.data.next);
        }
        if (active) requestAnimationFrame(() => requestAnimationFrame(() => { if (active) window.scrollTo(0, saved.scroll); }));
      } catch { /* Optional storage. */ }
      finally { if (active) setRestoring(false); }
    }
    void restore(path);
    return () => { active = false; request.current?.abort(); request.current = null; };
  }, [path, pageKey]);
  useEffect(() => {
    if (!restoring && !loadedOffsets.current.length) setNext(results.data?.next ?? null);
  }, [results.data, restoring]);
  const loadMore = async () => {
    if (!config.data?.enabled || !path || !next || request.current || restoring) return;
    const controller = new AbortController();
    request.current = controller;
    setLoadingMore(true);
    setPageError("");
    try {
      const target = path.replace("offset=0", "offset=" + next);
      const cached = await readCatalog<CatalogPage>(target);
      controller.signal.throwIfAborted();
      const pending = speculation.current;
      const retrieve = () => fetchCatalog<CatalogPage>(target, controller.signal);
      const page = cached && (cached.fresh || !navigator.onLine) ? cached.data
        : await (pending?.path === target ? pending.promise.catch(retrieve) : retrieve()).catch(error => {
          if (cached && (!(error instanceof Error) || error.name !== "AbortError")) return cached.data;
          throw error;
        });
      if (controller.signal.aborted) return;
      setOlder((current) => {
        const seen = new Set([...(results.data?.items ?? []), ...current].map((game) => game.id));
        return [...current, ...page.items.filter((game) => !seen.has(game.id))];
      });
      loadedOffsets.current.push(next);
      setNext(page.next);
      savePosition();
    } catch (error) {
      if ((error as Error).name !== "AbortError") setPageError((error as Error).message);
    } finally {
      if (request.current === controller) { request.current = null; setLoadingMore(false); }
    }
  };
  // At most one speculative page per visit and only on a suitable connection.
  const prefetched = useRef<string | null>(null);
  useEffect(() => {
    if (!config.data?.enabled || !path || !next || restoring || !results.data?.items.length || !sentinel.current || !navigator.onLine || prefetched.current === path) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (!connection || connection.saveData || connection.effectiveType !== "4g" || typeof IntersectionObserver === "undefined") return;
    const controller = new AbortController();
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        prefetched.current = path;
        observer.disconnect();
        const target = path.replace("offset=0", "offset=" + next);
        const promise = readCatalog<CatalogPage>(target).then(hit => hit?.fresh ? hit.data : fetchCatalog<CatalogPage>(target, controller.signal));
        speculation.current = { path: target, promise };
        void promise.catch(() => {});
      }
    }, { rootMargin: "280px" });
    observer.observe(sentinel.current);
    return () => {
      observer.disconnect();
      controller.abort();
      speculation.current = undefined;
    };
  }, [next, path, restoring, results.data, config.data?.enabled]);
  function savePosition() {
    try { localStorage.setItem(pageKey, JSON.stringify({ path, offsets: loadedOffsets.current.slice(0, 7), scroll: window.scrollY })); } catch { /* Optional storage. */ }
  }
  useEffect(() => {
    if (!path || restoring) return;
    window.addEventListener("pagehide", savePosition);
    return () => window.removeEventListener("pagehide", savePosition);
  }, [path, pageKey, restoring]);
  const unique = new Map<number, CatalogGame>();
  for (const game of [...(results.data?.items ?? []), ...older]) unique.set(game.id, game);
  const items = [...unique.values()];
  const ids = items.slice(0, 192).map(game => game.id).sort((a,b) => a-b).join(",");
  const states = useQuery<Record<string, CatalogGame["personal"] & { clubCycle?: number | null }>>(ids && online ? "/catalog/personal?ids=" + ids : null, version);
  const activeCount = platforms.length + genres.length + themes.length + Number(!!(decade || year || from || to));
  const clear = () => {
    setPlatforms([]); setGenres([]); setThemes([]); setDecade(""); setYear(""); setFrom(""); setTo(""); setSearch(""); setSort("auto");
  };
  const maxYear = config.data?.maxYear ?? 2006;
  if (config.loading || (!config.data?.enabled && results.loading)) return <Loading />;
  if (config.error && !items.length) return <><ErrorBox error="Não foi possível consultar a IGDB." retry={config.retry} /><a className="secondary" href="#/jogos/acervo">Ver acervo do clube</a></>;
  if (!config.data?.enabled && !items.length) return <><p className="muted">A exploração da IGDB ainda não está configurada.</p><a className="secondary" href="#/jogos/acervo">Ver acervo do clube</a></>;
  const options = filterQuery.data;
  return (
    <section className="game-explorer" aria-label="Explorar jogos">
      <div className="explorer-heading">
        <div>
          <small className="eyebrow">CATÁLOGO IGDB</small>
          <h2>Encontre um jogo</h2>
        </div>
        <button className="secondary filter-toggle" onClick={() => setFiltersOpen(true)}>
          Filtros{activeCount ? ` · ${activeCount}` : ""}
        </button>
      </div>
      <div className="explorer-search">
        <label>
          Buscar jogos
          <input type="search" value={search} maxLength={70} placeholder="Título original ou alternativo" onChange={(event) => setSearch(event.target.value)} />
        </label>
        {search && <button className="text-button" type="button" onClick={() => setSearch("")}>Limpar busca</button>}
      </div>
      <div className="explorer-sort">
        <label>Ordenar
          <select value={term && sort === "popular" ? "auto" : sort} onChange={(event) => setSort(event.target.value)}>
            <option value="auto">{term ? "Relevância da busca" : "Mais avaliados · padrão"}</option>
            {!term && <option value="popular">Popularidade · visitas IGDB</option>}
            <option value="rating">Melhores avaliações IGDB</option>
            <option value="rated">Mais avaliados na IGDB</option>
            <option value="newest">Lançamentos mais recentes</option>
            <option value="oldest">Lançamentos mais antigos</option>
            <option value="az">Ordem alfabética A–Z</option>
            <option value="za">Ordem alfabética Z–A</option>
          </select>
        </label>
      </div>
      {(platforms.length > 0 || genres.length > 0 || themes.length > 0 || decade || year || from || to) && (
        <div className="filter-chips" aria-label="Filtros ativos">
          {[...platforms.map((id) => ({ id, kind: "platform", label: options?.platforms.find((value) => value.id === id)?.name ?? "Console" })),
            ...genres.map((id) => ({ id, kind: "genre", label: options?.genres.find((value) => value.id === id)?.name ?? "Gênero" })),
            ...themes.map((id) => ({ id, kind: "theme", label: options?.themes.find((value) => value.id === id)?.name ?? "Tema" }))]
            .map((filter) => <button key={filter.kind + filter.id} onClick={() => {
              if (filter.kind === "platform") setPlatforms((items) => items.filter((id) => id !== filter.id));
              else if (filter.kind === "genre") setGenres((items) => items.filter((id) => id !== filter.id));
              else setThemes((items) => items.filter((id) => id !== filter.id));
            }}>{filter.label} ×</button>)}
          {(decade || year || from || to) && <button onClick={() => { setDecade(""); setYear(""); setFrom(""); setTo(""); }}>{year || (from || to ? `${from || "1970"}–${to || maxYear}` : decade + "s")} ×</button>}
          <button className="text-button" onClick={clear}>Limpar filtros</button>
        </div>
      )}
      {filterQuery.error && <ErrorBox error={filterQuery.error} retry={filterQuery.retry} />}
      <ErrorBox error={results.error && "A IGDB está temporariamente indisponível."} retry={results.retry} />
      {results.error && !items.length && <a className="secondary" href="#/jogos/acervo">Ver acervo do clube</a>}
      <p className="muted small">Lançamentos até {maxYear} · Metadados e imagens da IGDB</p>
      {!online && <p className="muted small" role="status">Sem conexão · exibindo jogos armazenados.</p>}
      {results.loading && !results.data ? <div className="game-grid explore-grid" aria-label="Carregando jogos">
        {Array.from({ length: 12 }, (_, index) => <div className="game-skeleton" key={index}><div className="skeleton" /><div className="skeleton title" /></div>)}
      </div> : items.length ? <div className="game-grid explore-grid">
        {items.map((game, index) => { const personal = online ? states.data?.[game.id] : undefined; return <div className="explore-game game-list-card" key={game.id}>
          <a className="explore-game-link" href={"#/jogo/igdb-" + game.id} onClick={() => { rememberCatalogGame(game); savePosition(); }}>
            <div className="explore-cover"><GameCover cover={game.cover} title={game.title} priority={index < 3} />
              <span className="game-markers">{personal?.favorite && <span className="favorite-mark" aria-label="Favorito">♥</span>}{personal?.status && <span className="status-mark">{personal?.status === "finished" ? "Zerado" : personal?.status === "playing" ? "Jogando" : personal?.status === "want" ? "Quero jogar" : personal?.status === "played" ? "Já joguei" : personal?.status === "paused" ? "Em pausa" : "Abandonei"}</span>}</span>
            </div>
          </a>
          <GameQuickActions id={game.id} personal={personal ?? undefined} />
          <a className="explore-game-link game-card-copy" href={"#/jogo/igdb-" + game.id} onClick={() => { rememberCatalogGame(game); savePosition(); }}>
            <strong>{game.title}</strong>
            {personal?.clubCycle && <span className="badge">Jogo do clube</span>}
            <small>{game.year ?? "Ano indisponível"}{game.platforms[0] ? " · " + (options?.platforms.find((platform) => game.platformIds.includes(platform.id))?.name ?? game.platforms[0]) : ""}</small>
          </a>
          <NominateGame game={{ provider: "igdb", id: game.id, title: game.title, year: game.year, platform: game.platforms[0] }} compact />
        </div>; })}
      </div> : !results.loading && !results.error ? <Empty>{next ? "Nenhum jogo neste trecho do ranking. Continue para os próximos resultados." : term ? "Nenhum jogo encontrado com esta busca e estes filtros." : "Não encontramos jogos para estes filtros."}</Empty> : null}
      <div ref={sentinel} aria-hidden="true" />
      <ErrorBox error={pageError} />
      {next && config.data?.enabled && <button className="secondary wide" onClick={() => void loadMore()} disabled={loadingMore}>{loadingMore ? "Carregando…" : "Carregar mais jogos"}</button>}
      {!next && items.length > 0 && <p className="muted small end-of-catalog">Fim destes resultados.</p>}
      {filtersOpen && <Modal title="Filtrar jogos" close={() => setFiltersOpen(false)} className="filter-dialog">
        {!options && <Loading />}
        <div className="filter-sheet">
          <details open><summary>Consoles</summary><div className="filter-options">{options?.platforms.map((item) => <label className="check" key={item.id}><input type="checkbox" checked={platforms.includes(item.id)} onChange={() => setPlatforms((values) => toggleId(values, item.id))} />{item.name}</label>)}</div></details>
          <details><summary>Gêneros</summary><div className="filter-options">{options?.genres.map((item) => <label className="check" key={item.id}><input type="checkbox" checked={genres.includes(item.id)} onChange={() => setGenres((values) => toggleId(values, item.id))} />{item.name}</label>)}</div></details>
          <details><summary>Temas</summary><div className="filter-options">{options?.themes.map((item) => <label className="check" key={item.id}><input type="checkbox" checked={themes.includes(item.id)} onChange={() => setThemes((values) => toggleId(values, item.id))} />{item.name}</label>)}</div></details>
          <label>Década<select value={decade} onChange={(event) => { setDecade(event.target.value); setYear(""); setFrom(""); setTo(""); }}><option value="">Todas</option>{[1970, 1980, 1990, 2000].map((value) => <option value={value} key={value}>{value}s</option>)}</select></label>
          <label>Ano específico<select value={year} onChange={(event) => { setYear(event.target.value); setDecade(""); setFrom(""); setTo(""); }}><option value="">Qualquer ano</option>{Array.from({ length: Math.max(0, maxYear - 1969) }, (_, index) => 1970 + index).map((value) => <option value={value} key={value}>{value}</option>)}</select></label>
          <fieldset className="year-range"><legend>Intervalo personalizado</legend><label>De<input type="number" min={1970} max={maxYear} value={from} onChange={(event) => { setFrom(event.target.value); setDecade(""); setYear(""); }} /></label><label>Até<input type="number" min={1970} max={maxYear} value={to} onChange={(event) => { setTo(event.target.value); setDecade(""); setYear(""); }} /></label></fieldset>
          <div className="row between"><button className="text-button" onClick={clear}>Limpar tudo</button><button className="primary" onClick={() => setFiltersOpen(false)}>Ver jogos</button></div>
        </div>
      </Modal>}
    </section>
  );
}

interface CatalogEntry {
  id: number;
  title: string;
  year?: number;
  cover?: string;
  platforms: string[];
  genres: string[];
  developers: string[];
  publishers: string[];
  synopsis?: string;
  source?: string;
  category?: string;
}

export function CatalogSearch({ onImport }: { onImport?: (game: Game) => void }) {
  const config = useCatalogQuery<{ enabled: boolean; maxYear: number }>("/catalog");
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [platform, setPlatform] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [imported, setImported] = useState<Game | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);
  const platforms = useCatalogQuery<{ id: number; name: string }[]>(
    config.data?.enabled && term.length >= 2 ? "/catalog/platforms" : null,
  );
  const results = useCatalogQuery<CatalogEntry[]>(config.data?.enabled && term.length >= 2
    ? "/catalog/search?q=" + encodeURIComponent(term) + (platform ? "&platform=" + platform : "")
    : null);
  const details = useCatalogQuery<CatalogEntry>(selected ? "/catalog/games/" + selected : null);
  const game = details.data?.id === selected ? details.data : undefined;
  if (config.loading) return <Loading />;
  if (config.error) return <ErrorBox error={config.error} retry={config.retry} />;
  if (!config.data?.enabled)
    return <p className="muted">IGDB ainda não configurada. O catálogo do clube continua disponível.</p>;
  return (
    <section>
      <label>
        Buscar na IGDB
        <input type="search" maxLength={70} value={search}
          onChange={(e) => { setSearch(e.target.value); setSelected(null); setImported(null); }} />
      </label>
      {!!platforms.data?.length && <label>
        Plataforma
        <select value={platform} onChange={(e) => { setPlatform(e.target.value); setSelected(null); }}>
          <option value="">Todas</option>
          {platforms.data.map((p) => <option value={p.id} key={p.id}>{p.name}</option>)}
        </select>
      </label>}
      <p className="muted">Lançamentos até {config.data.maxYear} · Dados e imagens da IGDB</p>
      <ErrorBox error={results.error && "A IGDB está temporariamente indisponível."} retry={results.retry} />
      {term.length >= 2 && results.loading && <Loading />}
      {!results.loading && results.data?.length === 0 && <p>Nenhum jogo encontrado.</p>}
      {!selected && results.data?.map((entry) => (
        <article className="row card" key={entry.id}>
          <div className="catalog-thumb"><GameCover cover={entry.cover} title={entry.title} /></div>
          <div className="catalog-search-result"><button type="button" className="text-button" onClick={() => { setImported(null); setSelected(entry.id); }}>
              <strong>{entry.title}</strong><br />{entry.year} {entry.platforms.slice(0, 3).join(" · ")}
            </button></div>
        </article>
      ))}
      {selected && <button type="button" className="text-button" onClick={() => setSelected(null)}>Voltar aos resultados</button>}
      <ErrorBox error={details.error} retry={details.retry} />
      {selected && details.loading && <Loading />}
      {game && <article className="card">
        <h3>{game.title}</h3>
        <p>{[game.year, game.category, ...game.platforms, ...game.genres].filter(Boolean).join(" · ")}</p>
        {game.developers.length > 0 && <p>Desenvolvimento · {game.developers.join(", ")}</p>}
        {game.publishers.length > 0 && <p>Distribuição · {game.publishers.join(", ")}</p>}
        {game.synopsis && <p>{game.synopsis}</p>}
        {game.source && <p><a href={game.source} target="_blank" rel="noreferrer">Ver ficha na IGDB</a></p>}
        {imported ? <p role="status">Jogo disponível no catálogo do clube.</p> : (
          <ActionForm label={onImport ? "Importar e selecionar" : "Confirmar importação"}
            submit={async () => {
              const { id } = await api<{id: number}>("/catalog/import", "POST", { externalId: game.id });
              const local = await api<Game>("/games/" + id);
              setImported(local);
              invalidateQueries("/games");
              onImport?.(local);
            }} />
        )}
      </article>}
    </section>
  );
}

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
  const [personal, setPersonal] = useState<CatalogGame["personal"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewScore, setReviewScore] = useState<number | null>(null);
  const currentCycle = useQuery<Cycle>(online ? "/cycles/current" : null);
  const [reviewDelete, setReviewDelete] = useState(false);
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);
  const privateData = online ? privateQuery.data : undefined;
  const game = (query.data || privateData) && {
    id: externalId, title: "Jogo IGDB #" + externalId,
    artworks: [], screenshots: [], alternatives: [], platforms: [], genres: [], themes: [],
    developers: [], publishers: [], franchises: [], modes: [], similar: [],
    externalRatingCount: 0, criticRatingCount: 0,
    ...query.data, ...privateData,
  };
  useEffect(() => setPersonal(privateData?.personal ?? null), [path, privateData]);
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
    <a className="back" href="#/jogos">← Explorar jogos</a>
    <ErrorBox error={query.error} retry={query.retry} />
  </>;
  if (!game) return <Loading />;

  const refreshGame = () => invalidateQueries("/catalog/games/" + externalId, "/catalog/personal", "/collection", "/game-lists/", "/recommendations");
  const savePersonal = async (patch: Partial<CatalogGame["personal"]>, experience?: "played" | "finished") => {
    if (busy) return;
    const next = { ...activePersonal, ...patch };
    setPersonal(next);
    setBusy(true); setError("");
    try {
      await api("/catalog/games/" + externalId + "/state", "PATCH", {
        ...patch,
        ...(experience ? { experience } : {}),
      });
      if (experience === "finished") notify("Jogo finalizado!", "celebrate");
      refreshGame();
    } catch (exception) {
      setPersonal(game.personal ?? null);
      setError((exception as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const rate = async (score: number) => {
    setBusy(true); setError("");
    const previous = activePersonal.rating;
    setPersonal({ ...activePersonal, rating: previous === score ? null : score });
    try {
      await api("/catalog/games/" + externalId + "/rating", previous === score ? "DELETE" : "PUT", previous === score ? undefined : { score });
      refreshGame();
    } catch (exception) {
      setPersonal(game.personal ?? null);
      setError((exception as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <a className="back" href="#/jogos">← Explorar jogos</a>
      <article className="external-game-detail">
        <section className="external-game-hero">
          {game.artworks[0] ? <img src={game.artworks[0]} crossOrigin="anonymous" alt={"Arte promocional de " + game.title} fetchPriority="high" referrerPolicy="no-referrer" /> : <div className="hero-placeholder"><Icon name="game" width="52" height="52" /><span>Clube dos Gamers</span></div>}
          <div className="hero-shade" />
          <div className="hero-info">
            <div className="external-cover"><GameCover cover={game.cover} title={game.title} priority /></div>
            <div><small className="eyebrow">FICHA DA IGDB</small><h1>{game.title}</h1><p>{game.year ?? "Ano indisponível"}{game.category ? " · " + game.category : ""}</p>
              {!!game.platforms.length && <p>{game.platforms.slice(0, 2).join(" · ")} {game.platforms.length > 2 && <button type="button" className="text-button" onClick={() => { const panel = document.getElementById("game-technical") as HTMLDetailsElement; panel.open = true; panel.scrollIntoView({ block: "start" }); }}>Ver todas ({game.platforms.length})</button>}</p>}
            </div>
          </div>
        </section>
        <div className="game-action-toolbar">

          <div className="game-icon-actions" aria-label="Ações do jogo">
            <button type="button" className="icon-button secondary game-favorite-action" aria-label="Favoritar jogo" title="Favoritar jogo"
              aria-pressed={activePersonal.favorite} disabled={busy || !privateData}
              onClick={() => void savePersonal({ favorite: !activePersonal.favorite })}><Icon name="heart" /><span>{activePersonal.favorite ? "Favorito" : "Favoritar"}</span></button>
            <button type="button" className="icon-button secondary game-save-action" aria-label="Salvar em Quero jogar" title="Salvar em Quero jogar"
              aria-pressed={(activePersonal.wishlist || activePersonal.status === "want")} disabled={busy || !privateData}
              onClick={() => void savePersonal({ wishlist: !(activePersonal.wishlist || activePersonal.status === "want"), ...(activePersonal.status === "want" ? { status: null } : {}) })}><Icon name="bookmark" /><span>Quero jogar</span></button>
            <GameShare game={{ provider: "igdb", id: externalId, title: game.title }} showLabel />
            <Suspense fallback={null}><AddToGameList game={{ provider: "igdb", game: externalId, title: game.title, cover: game.cover ?? null }} /></Suspense>
          </div>
        </div>
        <ErrorBox error={error} />
        <section className="card personal-game-card">
          {privateQuery.loading && !privateData && <p role="status">Carregando seus registros pessoais…</p>}
          <ErrorBox error={privateQuery.error} retry={privateQuery.retry} />
          <label className="game-progress-select">Seu progresso pessoal
            <select aria-label="Seu progresso pessoal" value={activePersonal.status ?? ""} disabled={busy || !privateData} onChange={event => { const status = event.target.value || null; void savePersonal({ status }, status === "played" || status === "finished" ? status : undefined); }}>
              <option value="">Sem registro pessoal</option>{personalStatuses.map(status => <option key={status} value={status}>{personalStatusNames[status]}</option>)}
            </select>
          </label>
          <p className="muted small">Biblioteca pessoal. O progresso e a nota do jogo do mês são registros separados.</p>

          <div className="personal-rating">
            <div><strong>Sua avaliação</strong><small className="muted">Pessoal · não altera a avaliação do jogo do mês</small></div>
            <div className="star-picker" role="group" aria-label="Sua avaliação pessoal de uma a cinco estrelas">
              {[1,2,3,4,5].map((score) => <button key={score} type="button" aria-label={"Avaliar com " + score + (score === 1 ? " estrela" : " estrelas")} aria-pressed={activePersonal.rating === score} className={activePersonal.rating !== null && score <= activePersonal.rating ? "star active" : "star"} disabled={busy || !privateData} onClick={() => void rate(score)}>★</button>)}
              {activePersonal.rating !== null && <button className="text-button" type="button" disabled={busy || !privateData} onClick={() => void rate(activePersonal.rating!)}>Remover nota</button>}
            </div>
          </div>
          {currentCycle.data && typeof currentCycle.data.title === "string" && (currentCycle.data.externalId === externalId || (currentCycle.data.year === game.year && normalizeCatalogTerm(currentCycle.data.title) === normalizeCatalogTerm(game.title))) && <aside className="game-month-context"><strong>Este é o jogo do mês</strong><p>Seu progresso no Clube: {({new:"Não comecei",playing:"Jogando",tried:"Experimentei",finished:"Zerei",skip:"Não vou participar"} as Record<string,string>)[currentCycle.data.myProgress ?? "new"] ?? "Sem registro"}{currentCycle.data.myRating != null ? " · Nota " + currentCycle.data.myRating + "/5" : " · Sem nota do mês"}</p><a href={"#/ciclo/" + currentCycle.data.id}>Ver participação no jogo do mês →</a></aside>}
          {!!game.experiences?.length && <div className="experience-history"><strong>Histórico de experiências</strong>{game.experiences.map((experience) => <div className="list-row" key={experience.id}><span>{experience.status === "finished" ? "Zerei" : "Já joguei"} · {experienceDates(experience.occurred)}</span><button className="text-button" aria-label="Remover registro de experiência" onClick={async () => { await api("/catalog/games/" + externalId + "/experiences/" + experience.id, "DELETE"); refreshGame(); }}>Remover</button></div>)}</div>}
        </section>
        <section className="card club-rating-summary">
          <div><strong>Avaliações dos integrantes</strong><span>{game.ratingAverage == null ? "—" : Number(game.ratingAverage).toFixed(1) + " / 5"}</span><small>{game.ratingCount ?? 0} {(game.ratingCount ?? 0) === 1 ? "avaliação" : "avaliações"}</small></div>
          <div><strong>Nota de usuários IGDB</strong><span>{game.externalRating == null ? "—" : Math.round(game.externalRating) + " / 100"}</span><small>{game.externalRatingCount} avaliações externas</small></div>
          <div><strong>Nota da crítica IGDB</strong><span>{game.criticRating == null ? "—" : Math.round(game.criticRating) + " / 100"}</span><small>{game.criticRatingCount} avaliações externas</small></div>
        </section>
        {game.synopsis && <section className="card prose game-synopsis"><h2>Sobre o jogo</h2><small className="muted">Texto da IGDB no idioma original</small><p>{game.synopsis.slice(0, 240)}{game.synopsis.length > 240 ? "…" : ""}</p>{(game.synopsis.length > 240 || game.storyline) && <details><summary>Ler mais</summary>{game.synopsis.length > 240 && <p>{game.synopsis.slice(240)}</p>}{game.storyline && <><h3>História</h3><p>{game.storyline}</p></>}</details>}</section>}
        {online && (query.limited || game.limited) && <p className="muted small" role="status">
          Ficha parcial da IGDB: imagens, créditos ou outros detalhes podem estar ausentes. <button className="text-button" onClick={query.retry}>Atualizar detalhes</button>
        </p>}
        {query.error && privateData && <p role="status" className="muted">Informações da IGDB indisponíveis. Seus registros continuam disponíveis.</p>}
        {!online && <p className="muted small" role="status">Sem conexão · ficha da IGDB armazenada.</p>}
        <section className="card game-nomination"><h2>No Clube</h2><NominateGame game={{ provider: "igdb", id: externalId, title: game.title, year: game.year, platform: game.platforms[0] }} /></section>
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
        {game.similar.length > 0 && <section className="card related-games"><h2>Jogos semelhantes na IGDB</h2><div className="related-game-grid">{game.similar.map((related) => <div className="explore-game" key={related.id}><a className="explore-game-link" href={"#/jogo/igdb-" + related.id} onClick={() => rememberCatalogGame(related)}><div className="explore-cover"><GameCover cover={related.cover} title={related.title} /></div><strong>{related.title}</strong><small>{related.year} · {related.platforms.slice(0, 2).join(" · ")}</small></a><NominateGame game={{ provider: "igdb", id: related.id, title: related.title, year: related.year, platform: related.platforms[0] }} compact /></div>)}</div></section>}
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
      }}><TextArea label="Sua resenha" name="body" required defaultValue={review?.body ?? ""} placeholder="Conte como foi sua experiência com o jogo…" /><fieldset><legend>Nota desta resenha (opcional)</legend><p className="muted small">Começa com sua nota pessoal. Alterar aqui muda apenas a nota da resenha.</p><input type="hidden" name="score" value={reviewScore ?? ""} /><div className="star-picker" role="group" aria-label="Nota da resenha">{[1,2,3,4,5].map(score => <button type="button" key={score} className={reviewScore != null && score <= reviewScore ? "star active" : "star"} aria-label={score + " de 5 na resenha"} aria-pressed={reviewScore === score} onClick={() => setReviewScore(reviewScore === score ? null : score)}>★</button>)}<button type="button" className="text-button" onClick={() => setReviewScore(null)}>Sem nota</button></div></fieldset><label className="check"><input type="checkbox" name="spoiler" defaultChecked={!!review?.spoiler} />Contém spoilers</label></ActionForm></Modal>}
      {review && reviewDelete && <Modal title="Excluir sua resenha?" close={() => setReviewDelete(false)}><p>A resenha, as curtidas e os comentários associados serão removidos.</p><ActionForm label="Excluir resenha" done={() => { setReviewDelete(false); refreshGame(); notify("Resenha excluída"); }} submit={() => api("/catalog/reviews/" + review.post, "DELETE")} /></Modal>}
      {galleryIndex !== null && <Modal title={"Captura " + (galleryIndex + 1) + " de " + gallery.length} close={() => setGalleryIndex(null)}><div className="game-lightbox"><img src={gallery[galleryIndex].replace("t_screenshot_med/", "t_screenshot_huge/")} crossOrigin="anonymous" alt={"Captura de tela de " + game.title} referrerPolicy="no-referrer" /></div><div className="row between"><button className="secondary" onClick={() => setGalleryIndex((galleryIndex - 1 + gallery.length) % gallery.length)}>Anterior</button><button className="secondary" onClick={() => setGalleryIndex((galleryIndex + 1) % gallery.length)}>Próxima</button></div></Modal>}
    </>
  );
}
