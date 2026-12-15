import { MoreGames } from "./game-options";
import { useEffect, useRef, useState } from "react";
import type { GameList, GameListDetail, GameListInput, GameListItem } from "../shared/game-lists";
import { api, date, invalidateQueries, useQuery } from "./api";
import { useClub } from "./context";
import { ActionForm, Empty, ErrorBox, Field, GameCover, Icon, Loading, Modal, TextArea } from "./ui";

type ListPage = { items: GameList[]; next: number | null };
type ListGame = Omit<GameListItem, "id">;
const gameLink = (item: GameListItem) => "#/jogo/" + (item.provider === "igdb" ? "igdb-" : "") + item.game;
const refresh = (id?: number | string) => invalidateQueries("/game-lists", "/collection", ...(id ? ["/game-lists/" + id] : []));

export function AddToGameList({ game, iconOnly = false }: { game: ListGame; iconOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <button className={iconOnly ? "icon-button secondary" : "secondary"} aria-haspopup="dialog"
      aria-label="Adicionar a uma lista" title="Adicionar a uma lista" onClick={() => setOpen(true)}>
      {iconOnly ? <Icon name="plus" /> : "Adicionar a uma lista"}
    </button>
    {open && <Modal title="Adicionar a uma lista" close={() => setOpen(false)}>
      <GameListPicker game={game} done={() => setOpen(false)} />
    </Modal>}
  </>;
}

function GameListPicker({ game, done }: { game: ListGame; done: () => void }) {
  const query = useQuery<ListPage>("/game-lists");
  const { notify } = useClub();
  const [more, setMore] = useState<ListPage>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const next = more ? more.next : query.data?.next;
  const options = [...(query.data?.items ?? []), ...(more?.items ?? [])];
  const lists = [...new Map(options.map((list) => [list.id, list])).values()];

  async function loadMore() {
    if (next == null || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const page = await api<ListPage>("/game-lists?before=" + next, "GET", undefined, controller.signal);
      if (!controller.signal.aborted) {
        setMore((previous) => ({ items: [...(previous?.items ?? []), ...page.items], next: page.next }));
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError((failure as Error).message);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <>
    <ErrorBox error={query.error} retry={query.retry} />
    {query.loading && <Loading />}
    {lists.length > 0 && <ActionForm label="Adicionar jogo" submit={async (form) => {
        const id = Number(form.get("list"));
        await api("/game-lists/" + id + "/items", "POST", game);
        refresh(id);
      }} done={() => { done(); notify("Jogo adicionado à lista"); }}>
        <label>Minha lista<select name="list" required>
          <option value="">Selecione</option>
          {lists.map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}
        </select></label>
      </ActionForm>}
    <ErrorBox error={error} />
    {next != null && <button type="button" className="secondary" disabled={busy} onClick={() => void loadMore()}>
      {busy ? "Carregando…" : "Carregar mais listas"}
    </button>}
    {query.data && !lists.length && <a className="secondary" href="#/listas/novo">Criar minha primeira lista</a>}
  </>;
}
export default function GameLists({ selected }: { selected?: string }) {
  const { member, people, notify } = useClub();
  const creating = selected === "novo";
  const listId = selected && !creating ? selected : undefined;
  const [scope, setScope] = useState<"mine" | "club">("mine");
  const [before, setBefore] = useState<number[]>([]);
  const [edit, setEdit] = useState(creating);
  const [remove, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const listParams = new URLSearchParams();
  if (scope === "club") listParams.set("scope", scope);
  if (before.length) listParams.set("before", String(before.at(-1)));
  const page = useQuery<ListPage>(listId ? null : "/game-lists" + (listParams.size ? "?" + listParams : ""));
  const current = useQuery<GameListDetail>(listId ? "/game-lists/" + listId : null);
  const own = current.data?.owner === member.id;
  const { games } = useClub();

  async function mutate(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true); setError("");
    try { await action(); refresh(listId); }
    catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  return <>
    <h1>{current.data?.name ?? "Listas de jogos"}</h1>
    <ErrorBox error={error} />
    {listId ? <>
      <a className="text-button" href="#/listas">Voltar às listas</a>
      <ErrorBox error={current.error} retry={current.retry} />
      {current.loading && <Loading />}
      {current.data && <section className="card">
        <p>{current.data.description}</p>
        <p className="muted">{people.find((person) => person.id === current.data!.owner)?.name ?? "Integrante do clube"} · {date(current.data.created)}</p>
        <p>{current.data.shared ? "Compartilhada com o clube" : "Privada"} · {current.data.ordered ? "Ordem personalizada" : "Ordem alfabética"}</p>
        {own && <div className="row journal-actions">
          <button className="secondary" onClick={() => setEdit(true)}>Editar lista</button>
          <button className="text-button" onClick={() => setRemove(true)}>Excluir lista</button>
        </div>}
        {own && !!games.length && <ActionForm label="Adicionar jogo do clube" submit={async (form) => {
          const game = games.find((game) => game.id === Number(form.get("clubGame")));
          if (!game) throw new Error("Escolha um jogo");
          await api("/game-lists/" + listId + "/items", "POST", { provider: "club", game: game.id, title: game.title, cover: null });
        }} done={() => refresh(listId)}>
          <label>Jogo do clube<select name="clubGame" required>
            <option value="">Selecione</option>
            {games.map((game) => <option key={game.id} value={game.id}>{game.title}</option>)}
          </select></label>
          <MoreGames />
        </ActionForm>}
        {!current.data.items.length && <Empty icon="game">Adicione um jogo à lista pela ficha dele ou pelo acervo do clube.</Empty>}
        {current.data.items.map((item, index, items) => <article className="list-row row between" key={item.id}>
          <div><a href={gameLink(item)}>{item.title}</a>
            {!!item.favorite && <span className="badge">Seu favorito</span>}
            {!!item.saved && <span className="badge">No seu Quero jogar</span>}
          </div>
          {own && <div className="row">
            {current.data!.ordered && [-1, 1].map((move) => <button key={move} className="icon-button"
              aria-label={(move < 0 ? "Subir " : "Descer ") + item.title}
              disabled={busy || index + move < 0 || index + move >= items.length}
              onClick={() => void mutate(() => {
                const ids = items.map(({ id }) => id);
                [ids[index], ids[index + move]] = [ids[index + move], ids[index]];
                return api("/game-lists/" + listId + "/order", "PUT", { items: ids });
              })}>{move < 0 ? "↑" : "↓"}</button>)}
            <button className="text-button" disabled={busy} aria-label={"Remover " + item.title}
              onClick={() => void mutate(() => api("/game-lists/" + listId + "/items/" + item.id, "DELETE"))}>Remover</button>
          </div>}
        </article>)}
      </section>}
    </> : <>
      <div className="tabs">
        <button aria-pressed={scope === "mine"} onClick={() => { setBefore([]); setScope("mine"); }}>Minhas listas</button>
        <button aria-pressed={scope === "club"} onClick={() => { setBefore([]); setScope("club"); }}>Listas do clube</button>
        <button className="primary" onClick={() => setEdit(true)}>Nova lista</button>
      </div>
      <ErrorBox error={page.error} retry={page.retry} />
      {page.loading && <Loading />}
      {!page.loading && !page.error && !page.data?.items.length && <Empty icon="game">Nenhuma lista nesta seção.</Empty>}
      {page.data?.items.map((list) => <article className="card" key={list.id}>
        {!!list.covers.length && <div className="list-covers">{list.covers.map((cover, index) =>
          <GameCover key={cover + index} cover={cover} title="" />
        )}</div>}
        <h2><a href={"#/listas/" + list.id}>{list.name}</a></h2>
        <p>{list.description}</p>
        <small>{list.count} jogos · {list.shared ? "Compartilhada" : "Privada"}</small>
      </article>)}
      {before.length > 0 && <button className="secondary" onClick={() => setBefore(before.slice(0, -1))}>Página anterior</button>}
      {page.data?.next && <button className="secondary" onClick={() => setBefore([...before, page.data!.next!])}>Mais listas</button>}
    </>}
    {edit && <Modal title={listId ? "Editar lista" : "Criar lista"} close={() => setEdit(false)}>
      <ActionForm label="Salvar lista" submit={async (form) => {
        const input: GameListInput = {
          name: String(form.get("name")), description: String(form.get("description")),
          ordered: form.has("ordered"), shared: form.has("shared"),
        };
        if (listId) await api("/game-lists/" + listId, "PUT", { ...input, revision: current.data?.revision });
        else {
          const result = await api<{ id: number }>("/game-lists", "POST", input);
          location.hash = "/listas/" + result.id;
        }
      }} done={() => { refresh(listId); setEdit(false); notify("Lista salva"); }}>
        <Field name="name" label="Nome da lista" maxLength={80} defaultValue={current.data?.name} required />
        <TextArea name="description" label="Descrição" defaultValue={current.data?.description} />
        <label className="check"><input type="checkbox" name="ordered" defaultChecked={current.data?.ordered ?? true} /> Manter ordem personalizada</label>
        <label className="check"><input type="checkbox" name="shared" defaultChecked={current.data?.shared} /> Compartilhar com o clube</label>
      </ActionForm>
    </Modal>}
    {remove && <Modal title="Excluir lista?" close={() => setRemove(false)}>
      <ActionForm label="Excluir lista" submit={() => api("/game-lists/" + listId, "DELETE")} done={() => {
        refresh(listId); location.hash = "/listas"; notify("Lista excluída");
      }} />
    </Modal>}
  </>;
}
