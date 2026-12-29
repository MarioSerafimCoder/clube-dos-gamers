import { useNavigationState } from "./navigation-state";
import { lazy, Suspense, useState } from "react";
import type { CollectionItem, CollectionPage } from "../shared/collection";
import type { GameList } from "../shared/game-lists";
import { useQuery, type CatalogGame } from "./api";
import { useCatalogQuery } from "./catalog-cache";
import { useClub } from "./context";
import { Empty, ErrorBox, GameCover, Loading } from "./ui";
import { MonthlyNominations, NominateGame } from "./nomination";
import { GameQuickActions } from "./game-quick-actions";

const CollectibleAlbum = lazy(() => import("./collectible-album"));
const filters = { all: "Todos", want: "Quero jogar", favorite: "Favoritos" };
export default function Collection({ memberId }: { memberId: string }) {
  const { member } = useClub();
  const own = memberId === member.id;
  const [cardsOpen, setCardsOpen] = useState(false);
  const [filter, setFilter] = useNavigationState("collection:" + memberId + ":filter", "all"),
    [pages, setPages] = useNavigationState<number[]>("collection:" + memberId + ":pages", []);
  const first = useQuery<CollectionPage>(own ? "/collection?filter=all" : null);
  const before = pages.at(-1);
  const showFirst = filter === "all" && before === undefined;
  const page = useQuery<CollectionPage>(own && !showFirst
    ? "/collection?filter=" + filter + "&counts=0" + (before === undefined ? "" : "&before=" + before)
    : null);
  const query = showFirst ? first : page;
  const [listPages, setListPages] = useNavigationState<number[]>("collection:" + memberId + ":list-pages", []);
  const listFilter = new URLSearchParams(own ? {} : { scope: "club", owner: memberId });
  const listCursor = listPages.at(-1);
  if (listCursor) listFilter.set("before", String(listCursor));
  const lists = useQuery<{ items: GameList[]; next: number | null }>("/game-lists" + (listFilter.size ? "?" + listFilter : ""));
  return <>
    <div className="row between collection-heading">
      <h2>{own ? "Meus jogos" : "Listas compartilhadas"}</h2>
      {own && <a className="text-button" href="#/listas">Listas</a>}
    </div>
    {own && <>
      <button className="secondary" onClick={() => setCardsOpen(true)}>Cartas</button>
      {cardsOpen && <Suspense fallback={<Loading />}><CollectibleAlbum close={() => setCardsOpen(false)} /></Suspense>}
      <div className="tabs collection-filters" role="group" aria-label="Filtros do acervo">{Object.entries(filters).map(([value, label]) => <button key={value} aria-pressed={filter === value} onClick={() => { setFilter(value); setPages([]); }}>{label}{first.data?.counts ? " " + (first.data.counts[value] ?? 0) : ""}</button>)}</div>
      {!showFirst && <ErrorBox error={first.error && "Todos: " + first.error} retry={first.retry} />}
      <ErrorBox error={query.error} retry={query.retry} />{query.loading && <Loading />}
      <MonthlyNominations><div className="game-grid collection-grid">{query.data?.items.map((game) => <CollectionCard key={game.provider + ":" + game.id} game={game}
        known={first.data?.items.find(item => item.provider === game.provider && item.id === game.id)} />)}</div></MonthlyNominations>
      {!query.loading && !query.error && query.data && !query.data.items.length &&
        <Empty action={<a className="button secondary" href="#/jogos/explorar">Explorar jogos</a>}>{filter === "all" ? "Seus jogos aparecerão aqui." : "Nenhum jogo neste filtro."}</Empty>}
      <div className="row between">{pages.length > 0 && <button onClick={() => setPages((values) => values.slice(0, -1))}>Anterior</button>}{query.data?.next && <button onClick={() => setPages((values) => [...values, query.data!.next!])}>Próximos jogos</button>}</div>
    </>}
    <ErrorBox error={lists.error} retry={lists.retry} />
    {lists.data?.items.map((list) => <a className="list-row" key={list.id} href={"#/listas/" + list.id}>{list.name} · {list.count} jogos</a>)}
    <div className="row between">
      {listPages.length > 0 && <button onClick={() => setListPages(values => values.slice(0, -1))}>Listas anteriores</button>}
      {lists.data?.next && <button onClick={() => setListPages(values => [...values, lists.data!.next!])}>Próximas listas</button>}
    </div>
    {!own && !lists.loading && !lists.error && !lists.data?.items.length && <Empty>Este integrante ainda não compartilhou listas.</Empty>}
  </>;
}

function CollectionCard({ game, known }: { game: CollectionItem; known?: CollectionItem }) {
  // A filtered page can lack optional metadata after an upstream failure. Reuse
  // the first page and the public catalog cache without another network request.
  const cover = game.cover || known?.cover;
  const cached = useCatalogQuery<CatalogGame>(!cover && game.provider === "igdb" ? "/catalog/games/" + game.id : null, true);
  const title = game.cover ? game.title : known?.cover ? known.title : cached.data?.title ?? game.title;
  const href = game.cycle ? "#/ciclo/" + game.cycle : "#/jogo/" + (game.provider === "igdb" ? "igdb-" : "") + game.id;
  const status = ({ want: "Quero jogar", playing: "Jogando", played: "Já joguei", finished: "Zerei", paused: "Pausado", abandoned: "Abandonei" } as Record<string, string>)[game.status ?? ""];
  return <article className="card collection-game">
    <a className="collection-artwork" href={href} aria-label={"Ver " + title}>
      <GameCover title={title} cover={cover || cached.data?.cover} />
      <span className="collection-caption">{status && <small>{status}</small>}<strong>{title}</strong></span>
    </a>
    <div className="collection-controls">
      <GameQuickActions rating={game.provider === "igdb" || !!game.cycle} ratingDialog title={title} provider={game.provider} id={game.id} cycle={game.cycle ?? undefined} personal={{ status: game.status, wishlist: !!game.wishlist, favorite: !!game.favorite, rating: game.rating }} />
      <div className="collection-secondary">
        <NominateGame game={{ provider: game.provider, id: game.id, title }} compact />
        {game.review && <a href={"#/?post=" + game.review}>Minha resenha</a>}
      </div>
    </div>
  </article>;
}
