import { useEffect, useLayoutEffect, useRef, useState } from "react";
export { clearCatalogNavigation } from "./navigation-state";
import { api, invalidateQueries, readCachedQuery, useQuery, json, type Cycle, type GameDetails, type CatalogFilters, type CatalogGame, type CatalogPage, type Game } from "./api";
import { GameMedia } from "./game-media";
import { useClub } from "./context";
import { ActionForm, Empty, ErrorBox, GameCover, Loading, Modal } from "./ui";
import { fetchCatalog, prefetchCatalogPage, readCatalog, rememberCatalogGame, useCatalogOnline, useCatalogQuery } from "./catalog-cache";
import { prefetch } from "./prefetch";
import { normalizeCatalogTerm } from "../shared/catalog-cache";
import { NominateGame } from "./nomination";
import { GameQuickActions } from "./game-quick-actions";
import "./catalog-cards.css";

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
  const [draft, setDraft] = useState<Pick<ExplorerState, "platforms" | "genres" | "themes" | "decade" | "year" | "from" | "to">>();
  const [older, setOlder] = useState<CatalogGame[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageError, setPageError] = useState("");
  const sentinel = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const speculation = useRef<{ path: string; promise: Promise<CatalogPage | undefined> } | undefined>(undefined);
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
  const hydrated = useRef<string | null>(null);
  useEffect(() => {
    try { localStorage.setItem(navigationKey + "filters", JSON.stringify({ search, platforms, genres, themes, decade, year, from, to, sort, savedVersion: 2 })); } catch { /* Optional storage. */ }
  }, [navigationKey, search, platforms, genres, themes, decade, year, from, to, sort]);
  useEffect(() => {
    const retained = hydrated.current === path;
    setLoadingMore(false);
    if (!retained) {
      setOlder([]); setNext(null); setLoadingMore(false); setPageError("");
      setRestoring(true); loadedOffsets.current = [];
    }
    if (!path) return;
    let active = true;
    async function restore(key: string) {
      try {
        const saved = JSON.parse(localStorage.getItem(pageKey) ?? "null") as { path: string; offsets: string[]; scroll: number } | null;
        if (saved?.path !== key) { if (active) window.scrollTo(0, 0); return; }
        const offsets = retained ? [] : saved.offsets.slice(0, 7);
        const hits = await Promise.all(offsets.map(offset => readCatalog<CatalogPage>(key.replace("offset=0", "offset=" + offset))));
        if (!active) return;
        const restored: CatalogGame[] = [];
        for (const [index, hit] of hits.entries()) {
          if (!hit) break;
          loadedOffsets.current.push(offsets[index]);
          restored.push(...hit.data.items);
          setNext(hit.data.next);
        }
        if (restored.length) setOlder(current => [...current, ...restored]);
        if (active) requestAnimationFrame(() => requestAnimationFrame(() => { if (active) window.scrollTo(0, saved.scroll); }));
      } catch { /* Optional storage. */ }
      finally { if (active) { hydrated.current = key; setRestoring(false); } }
    }
    void restore(path);
    return () => { active = false; request.current?.abort(); request.current = null; setLoadingMore(false); };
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
      prefetch.claim("catalog:" + target);
      const cached = await readCatalog<CatalogPage>(target);
      controller.signal.throwIfAborted();
      const pending = speculation.current;
      const retrieve = () => fetchCatalog<CatalogPage>(target, controller.signal);
      const page = cached && (cached.fresh || !navigator.onLine) ? cached.data
        : await (pending?.path === target ? pending.promise.catch(() => undefined).then(value => value ?? retrieve()) : retrieve()).catch(error => {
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
        const promise = prefetchCatalogPage(target, controller.signal);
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
  useLayoutEffect(() => {
    if (!path || restoring) return;
    window.addEventListener("pagehide", savePosition);
    return () => { savePosition(); window.removeEventListener("pagehide", savePosition); };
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
  const cachedArchive = readCachedQuery<Cycle[]>("/archive") ?? [];
  const unavailable = !items.length && (config.error || !config.data?.enabled || !!results.error);
  if (unavailable) return <section className="card catalog-unavailable">
    <h2>Catálogo temporariamente indisponível</h2>
    <p>Explore os jogos já escolhidos pelo clube enquanto a busca estiver indisponível.</p>
    <div className="row journal-actions">
      <a className="button primary" href="#/jogos/acervo">Ver acervo do clube</a>
      {(config.error || results.error) && <button type="button" className="secondary" onClick={config.error ? config.retry : results.retry}>Tentar novamente</button>}
    </div>
    {!!cachedArchive.length && <div className="catalog-fallback-games">
      <h3>Últimos jogos da estante</h3>
      {cachedArchive.slice(0, 6).map(game => <a key={game.id} href={"#/ciclo/" + game.id} className="club-current-game">
        <GameMedia title={game.title} platform={game.platform} cover={json<GameDetails>(game.details, {}).cover} allowProxy={false} />
        <span><strong>{game.title}</strong><small>{game.platform} · {game.year}</small></span>
      </a>)}
    </div>}
  </section>;
  const options = filterQuery.data;
  return (
    <section className="game-explorer" aria-label="Explorar jogos">
      <div className="explorer-heading">
        <div>
          <small className="eyebrow">CATÁLOGO IGDB</small>
          <h2>Encontre um jogo</h2>
        </div>
        <button className="secondary filter-toggle" onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setDraft({ platforms, genres, themes, decade, year, from, to });
        }}>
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
      <ErrorBox error={results.error && "Não foi possível buscar novos jogos."} retry={results.retry} />
      {results.error && !items.length && <a className="button secondary" href="#/jogos/acervo">Ver acervo do clube</a>}
      <p className="muted small">Lançamentos até {maxYear} · Metadados e imagens da IGDB</p>
      {!online && <p className="muted small" role="status">Sem conexão · exibindo jogos armazenados.</p>}
      {results.loading && !results.data ? <div className="game-grid explore-grid catalog-grid" aria-label="Carregando jogos" aria-busy="true">
        {Array.from({ length: 12 }, (_, index) => <div className="game-skeleton catalog-game" key={index} aria-hidden="true">
          <div className="skeleton catalog-skeleton-cover" /><div className="catalog-card-body">
            <div className="skeleton title" /><div className="skeleton catalog-skeleton-meta" /><div className="skeleton catalog-skeleton-tags" />
            <div className="catalog-card-footer"><div className="skeleton catalog-skeleton-action" /></div>
          </div>
        </div>)}
      </div> : items.length ? <div className="game-grid explore-grid catalog-grid">
        {items.map((game, index) => {
          const personal = online ? states.data?.[game.id] : undefined;
          const platform = options?.platforms.find((platform) => game.platformIds?.includes(platform.id))?.name ?? game.platformOptions?.[0]?.name ?? game.platforms[0];
          const genre = [...new Set(game.genreOptions?.map(option => option.name) ?? game.genres ??
            options?.genres.filter(option => game.genreIds?.includes(option.id)).map(option => option.name) ?? [])].slice(0, 2).join(" · ");
          const rating = typeof game.externalRating === "number" && Number.isFinite(game.externalRating) && game.externalRating >= 0 && game.externalRating <= 100
            ? (game.externalRating / 10).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : null;
          return <div className="explore-game catalog-game" key={game.id}>
            <div className="explore-cover catalog-artwork">
              <a className="explore-game-link catalog-cover-link" aria-label={game.title} href={"#/jogo/igdb-" + game.id} onClick={() => { rememberCatalogGame(game); savePosition(); }}>
                <GameCover cover={game.cover} title={game.title} priority={index < 3} />
                {rating !== null && <span className="catalog-rating" aria-label={"Avaliação IGDB: " + rating + " de 10"} title="Avaliação dos usuários da IGDB · escala de 0 a 10"><span aria-hidden="true">★</span> {rating}</span>}
              </a>
              <GameQuickActions id={game.id} personal={personal ?? undefined} />
            </div>
            <div className="catalog-card-body">
              <a className="explore-game-link game-card-copy" href={"#/jogo/igdb-" + game.id} onClick={() => { rememberCatalogGame(game); savePosition(); }}>
                <strong title={game.title}>{game.title}</strong>
                <small title={platform}>{game.year ?? "Ano indisponível"}{platform ? " · " + platform : ""}</small>
              </a>
              {(platform || genre) && <div className="catalog-tags" aria-label="Plataforma e gêneros">
                {platform && <span title={platform}>{platform}</span>}{genre && <span title={genre}>{genre}</span>}
              </div>}
              {(personal?.status || personal?.clubCycle) && <div className="catalog-progress">
                {personal?.status && <span>{personal.status === "finished" ? "Zerado" : personal.status === "playing" ? "Jogando" : personal.status === "want" ? "Quero jogar" : personal.status === "played" ? "Já joguei" : personal.status === "paused" ? "Em pausa" : "Abandonei"}</span>}
                {personal?.clubCycle && <span>Jogo do clube</span>}
              </div>}
              <div className="catalog-card-footer"><NominateGame game={{ provider: "igdb", id: game.id, title: game.title, year: game.year, platform: game.platforms[0] }} compact catalogCard /></div>
            </div>
          </div>;
        })}
      </div> : !results.loading && !results.error ? <Empty>{next ? "Nenhum jogo neste trecho do ranking. Continue para os próximos resultados." : term ? "Nenhum jogo encontrado com esta busca e estes filtros." : "Não encontramos jogos para estes filtros."}</Empty> : null}
      <div ref={sentinel} aria-hidden="true" />
      <ErrorBox error={pageError} />
      {next && config.data?.enabled && <button className="secondary wide" onClick={() => void loadMore()} disabled={loadingMore}>{loadingMore ? "Carregando…" : "Carregar mais jogos"}</button>}
      {!next && items.length > 0 && <p className="muted small end-of-catalog">Fim destes resultados.</p>}
      {draft && <Modal title="Filtrar jogos" close={() => setDraft(undefined)} className="filter-dialog" footer={
        <><button className="secondary" onClick={() => setDraft(defaultExplorerState)}>Limpar filtros</button>
        <button className="primary" onClick={() => {
          setPlatforms(draft.platforms); setGenres(draft.genres); setThemes(draft.themes);
          setDecade(draft.decade); setYear(draft.year); setFrom(draft.from); setTo(draft.to);
          setDraft(undefined);
        }}>Aplicar filtros</button></>
      }>
        {!options && <Loading />}
        <div className="filter-sheet">
          <details open><summary>Consoles</summary><div className="filter-options">{options?.platforms.map((item) => <label className="check" key={item.id}><input type="checkbox" checked={draft.platforms.includes(item.id)} onChange={() => setDraft({ ...draft, platforms: toggleId(draft.platforms, item.id) })} />{item.name}</label>)}</div></details>
          <details><summary>Gêneros</summary><div className="filter-options">{options?.genres.map((item) => <label className="check" key={item.id}><input type="checkbox" checked={draft.genres.includes(item.id)} onChange={() => setDraft({ ...draft, genres: toggleId(draft.genres, item.id) })} />{item.name}</label>)}</div></details>
          <details><summary>Temas</summary><div className="filter-options">{options?.themes.map((item) => <label className="check" key={item.id}><input type="checkbox" checked={draft.themes.includes(item.id)} onChange={() => setDraft({ ...draft, themes: toggleId(draft.themes, item.id) })} />{item.name}</label>)}</div></details>
          <label>Década<select value={draft.decade} onChange={(event) => { setDraft({ ...draft, decade: event.target.value, year: "", from: "", to: "" }); }}><option value="">Todas</option>{[1970, 1980, 1990, 2000].map((value) => <option value={value} key={value}>{value}s</option>)}</select></label>
          <label>Ano específico<select value={draft.year} onChange={(event) => { setDraft({ ...draft, year: event.target.value, decade: "", from: "", to: "" }); }}><option value="">Qualquer ano</option>{Array.from({ length: Math.max(0, maxYear - 1969) }, (_, index) => 1970 + index).map((value) => <option value={value} key={value}>{value}</option>)}</select></label>
          <fieldset className="year-range"><legend>Intervalo personalizado</legend><label>De<input type="number" min={1970} max={maxYear} value={draft.from} onChange={(event) => { setDraft({ ...draft, from: event.target.value, decade: "", year: "" }); }} /></label><label>Até<input type="number" min={1970} max={maxYear} value={draft.to} onChange={(event) => { setDraft({ ...draft, to: event.target.value, decade: "", year: "" }); }} /></label></fieldset>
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
