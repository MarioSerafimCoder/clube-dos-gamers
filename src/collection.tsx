import { useState } from "react";
import type { CollectionPage } from "../shared/collection";
import type { GameList } from "../shared/game-lists";
import { useQuery } from "./api";
import { useClub } from "./context";
import { Empty, ErrorBox, GameCover, Loading } from "./ui";
import { MonthlyNominations, NominateGame } from "./nomination";
import { GameShare } from "./game-share";
import { GameQuickActions } from "./game-quick-actions";

const filters = { all: "Todos", want: "Quero jogar", favorite: "Favoritos", playing: "Jogando", played: "Já joguei", finished: "Zerei", rated: "Avaliações", reviewed: "Resenhas" };
export default function Collection({ memberId }: { memberId: string }) {
  const { member } = useClub();
  const own = memberId === member.id;
  const [filter, setFilter] = useState("all"), [pages, setPages] = useState<number[]>([]);
  const query = useQuery<CollectionPage>(own ? "/collection?filter=" + filter + (pages.length ? "&before=" + pages.at(-1) : "") : null);
  const lists = useQuery<{ items: GameList[] }>(own ? "/game-lists" : "/game-lists?scope=club&owner=" + encodeURIComponent(memberId));
  return <>
    <h2>{own ? "Meu acervo" : "Listas compartilhadas"}</h2>
    {own && <>
      <div className="tabs" role="group" aria-label="Filtros do acervo">{Object.entries(filters).map(([value, label]) => <button key={value} aria-pressed={filter === value} onClick={() => { setFilter(value); setPages([]); }}>{label} {query.data?.counts[value] ?? 0}</button>)}</div>
      <ErrorBox error={query.error} retry={query.retry} />{query.loading && <Loading />}
      <MonthlyNominations><div className="game-grid">{query.data?.items.map((game) => <article className="collection-game" key={game.provider + ":" + game.id}>
        <a href={game.cycle ? "#/ciclo/" + game.cycle : "#/jogo/" + (game.provider === "igdb" ? "igdb-" : "") + game.id}><GameCover title={game.title} cover={game.cover ?? undefined} /><strong>{game.title}</strong></a>
        <GameQuickActions rating={game.provider === "igdb" || !!game.cycle} provider={game.provider} id={game.id} cycle={game.cycle ?? undefined} personal={{ status: game.status, wishlist: !!game.wishlist, favorite: !!game.favorite, rating: game.rating }} />
        <NominateGame game={{ provider: game.provider, id: game.id, title: game.title }} compact />
        <GameShare game={{ provider: game.provider, id: game.id, title: game.title }} />
        {game.review && <a href={"#/?post=" + game.review}>Minha resenha</a>}
      </article>)}</div></MonthlyNominations>
      {!query.loading && !query.data?.items.length && <Empty>Nenhum jogo neste filtro.</Empty>}
      <div className="row between">{pages.length > 0 && <button onClick={() => setPages((values) => values.slice(0, -1))}>Anterior</button>}{query.data?.next && <button onClick={() => setPages((values) => [...values, query.data!.next!])}>Próximos jogos</button>}</div>
    </>}
    <ErrorBox error={lists.error} retry={lists.retry} />
    {own && <a className="secondary" href="#/listas">Minhas listas</a>}
    {lists.data?.items.map((list) => <a className="list-row" key={list.id} href={"#/listas/" + list.id}>{list.name} · {list.count} jogos</a>)}
    {!own && !lists.loading && !lists.data?.items.length && <Empty>Este integrante ainda não compartilhou listas.</Empty>}
  </>;
}
