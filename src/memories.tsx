import { lazy, Suspense, useRef, useState, useMemo } from "react";
import type { Memory, MemoryAlbum, MemoryOptions } from "../shared/memories";
import { api, date, imageUrl, invalidateQueries, useQuery, type Person } from "./api";
import { useClub } from "./context";
import { ActionForm, Empty, ErrorBox, Field, Loading, Modal, TextArea } from "./ui";

const RetrospectiveSummary = lazy(() => import("./retrospective"));
type Page = { items: Memory[]; next: number | null };
type AlbumEdit = MemoryAlbum & { images: { image: number; featured: number }[] };
export default function MemoriesPage({ selected }: { selected?: string }) {
  const { member, notify } = useClub();
  const [group, setGroup] = useState<"month" | "game" | "meeting">("month");
  const [filters, setFilters] = useState("");
  const [pageId, setPageId] = useState<number>();
  const [photo, setPhoto] = useState<number>();
  const [edit, setEdit] = useState<"new" | "edit">();
  const [remove, setRemove] = useState(false);
  const touch = useRef<number | undefined>(undefined);
  const [filterOpen, setFilterOpen] = useState(false);
  const directory = useQuery<Person[]>(filterOpen || photo !== undefined ? "/members" : null);
  const people = directory.data ?? [];
  const peopleById = useMemo(() => new Map(directory.data?.map(person => [person.id, person])), [directory.data]);
  const directoryStatus = directory.error ? <ErrorBox error={directory.error} retry={directory.retry} /> : directory.loading ? <Loading label="Carregando integrantes" /> : !people.length ? <p>Nenhum integrante disponível.</p> : null;
  const options = useQuery<MemoryOptions>("/memories/options");
  const params = new URLSearchParams(filters);
  if (selected) params.set("album", selected);
  if (pageId) params.set("before", String(pageId));
  const page = useQuery<Page>("/memories?" + params);
  const album = useQuery<AlbumEdit>(selected ? "/memories/albums/" + selected : null);
  const photos = useQuery<Page>(edit ? "/memories" : null);
  const items = page.data?.items ?? [];
  const groups = new Map<string, { item: Memory; index: number }[]>();
  const months = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", month: "long", year: "numeric" });
  items.forEach((item, index) => {
    const label = selected ? "" : group === "month" ? months.format(item.created * 1000) :
      group === "game" ? item.gameTitle ?? "Sem jogo vinculado" : item.meetingTitle ?? "Sem encontro vinculado";
    const entries = groups.get(label) ?? [];
    entries.push({ item, index });
    groups.set(label, entries);
  });
  const current = photo !== undefined ? items[photo] : undefined;
  const person = (id: string) => peopleById.get(id)?.name;
  const participants = current ? (JSON.parse(current.participants) as string[]).map(person).filter(Boolean) : [];
  const refresh = () => invalidateQueries("/memories", "/memories/options", "/memories/albums/" + selected);

  return <>
    <h1>{album.data?.title ?? "Memórias do clube"}</h1>

    {album.data?.description && <p>{album.data.description}</p>}
    {selected ? <div className="row journal-actions">
      <a href="#/memorias">Voltar à galeria</a>
      {album.data?.owner === member.id && <>
        <button className="secondary" onClick={() => setEdit("edit")}>Editar álbum</button>
        <button className="text-button" onClick={() => setRemove(true)}>Excluir álbum</button>
      </>}
    </div> : <details className="card">
      <summary>Álbuns</summary>
      <button className="secondary" onClick={() => setEdit("new")}>Criar álbum</button>
      {options.data?.albums.map((entry) => <div className="list-row row" key={entry.id}>
        {entry.cover && <img className="memory-thumb" src={imageUrl(entry.cover)} loading="lazy" alt="" />}
        <a href={"#/memorias/" + entry.id}>{entry.title}</a>
      </div>)}
      {options.data?.meetings.length ? <details><summary>Álbuns de encontros</summary>
        {options.data.meetings.map((entry) => <div className="list-row row" key={entry.id}>
          {entry.cover && <img className="memory-thumb" src={imageUrl(entry.cover)} loading="lazy" alt="" />}
          <button className="text-button" onClick={() => { setFilters("meeting=" + entry.id); setPageId(undefined); }}>{entry.title}</button>
        </div>)}
      </details> : null}
    </details>}
    {!selected && <div className="row journal-actions">
      <button className="secondary" onClick={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        setFilterOpen(true);
      }}>Filtrar fotos{filters ? " · filtros ativos" : ""}</button>
      {filters && <button className="text-button" onClick={() => { setFilters(""); setPageId(undefined); }}>Limpar filtros</button>}
    </div>}
    {filterOpen && <Modal title="Filtrar fotos" close={() => setFilterOpen(false)} className="filter-dialog" footer={
      <><button type="button" className="secondary" onClick={() => { setFilters(""); setPageId(undefined); setGroup("month"); setFilterOpen(false); }}>Limpar filtros</button>
      <button type="submit" form="memory-filters" className="primary">Aplicar filtros</button></>
    }>
      {directoryStatus}
      <form id="memory-filters" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const filter = new URLSearchParams();
      for (const key of ["period", "meeting", "game", "member", "special"]) {
        const value = key === "member" && !directory.data ? params.get(key) : data.get(key);
        if (value) filter.set(key, String(value));
      }
      const grouping = data.get("group");
      if (grouping === "month" || grouping === "game" || grouping === "meeting") setGroup(grouping);
      setFilters(filter.toString()); setPageId(undefined); setFilterOpen(false);
    }}>
      <label>Agrupar fotos por<select name="group" defaultValue={group}>
        <option value="month">Mês</option><option value="game">Jogo</option><option value="meeting">Encontro</option>
      </select></label>
        <div className="form-grid">
          <Field name="period" defaultValue={params.get("period") ?? ""} label="Ano ou mês (AAAA ou AAAA-MM)" pattern={"[0-9]{4}(-[0-9]{2})?"} />
          <label>Encontro<select name="meeting" defaultValue={params.get("meeting") ?? ""}>
            <option value="">Todos</option>{options.data?.meetings.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
          </select></label>
          <label>Jogo<select name="game" defaultValue={params.get("game") ?? ""}>
            <option value="">Todos</option>{options.data?.games.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
          </select></label>
          <label>Integrante<select key={directory.data ? "ready" : "waiting"} name="member" disabled={directory.loading || !!directory.error} defaultValue={params.get("member") ?? ""}>
            <option value="">Todos</option>{people.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select></label>
        </div>
        <label className="check"><input type="checkbox" name="special" defaultChecked={params.has("special")} value="1" /> Só registros destacados</label>
      </form>
    </Modal>}
    <ErrorBox error={options.error} retry={options.retry} /><ErrorBox error={page.error} retry={page.retry} /><ErrorBox error={album.error} retry={album.retry} />
    {page.loading && <Loading />}
    {!page.error && !page.loading && page.data && !items.length && <Empty icon="photo" action={filters ? undefined :
      selected ? <a className="button secondary" href="#/memorias">Ver galeria</a> :
        <a className="button secondary" href="#/encontros">Ver encontros</a>}>
      {filters ? "Nenhuma foto corresponde aos filtros." : "As fotos publicadas no feed ou em encontros aparecem aqui."}</Empty>}
    {[...groups].map(([label, entries]) => <section key={label} aria-label={label || "Fotografias do álbum"}>
      {label && <h3>{label}</h3>}
      <div className="memory-grid">
      {entries.map(({ item, index }) => <button className="memory-tile" key={item.id} onClick={() => setPhoto(index)}>
        <img src={imageUrl(item.id)} loading="lazy" alt={item.caption || item.meetingTitle || "Memória do clube"} />
        <small>{item.featured ? "Destaque · " : ""}{date(item.created)}</small>
      </button>)}
      </div>
    </section>)}
    <div className="row journal-actions">
      {pageId && <button className="text-button" onClick={() => setPageId(undefined)}>Voltar ao início da galeria</button>}
      {page.data?.next && <button className="secondary" onClick={() => setPageId(page.data!.next!)}>Mais fotos</button>}
    </div>
    {!selected && <Suspense fallback={null}><RetrospectiveSummary scope="club" /></Suspense>}
    {current && <Modal title="Foto do clube" close={() => setPhoto(undefined)}>
      <img className="memory-full" src={imageUrl(current.id)} alt={current.caption || "Memória do clube"}
        onTouchStart={(event) => { touch.current = event.touches[0]?.clientX; }}
        onTouchEnd={(event) => {
          const from = touch.current, to = event.changedTouches[0]?.clientX;
          if (photo !== undefined && from !== undefined && to !== undefined && Math.abs(from - to) >= 50)
            setPhoto(Math.max(0, Math.min(items.length - 1, photo + (from > to ? 1 : -1))));
          touch.current = undefined;
        }} />
      {directoryStatus}
      {current.caption && <p className="prose">{current.caption}</p>}
      {person(current.author) && <p>Publicado por <strong>{person(current.author)}</strong></p>}
      {participants.length > 0 && <p>Participantes: {participants.join(", ")}</p>}
      <p>{[current.gameTitle, current.meetingTitle].filter(Boolean).join(" · ")}</p>
      <div className="row journal-actions">
        <button className="secondary" disabled={!photo} onClick={() => setPhoto((old) => old! - 1)}>Anterior</button>
        <button className="secondary" disabled={photo === items.length - 1} onClick={() => setPhoto((old) => old! + 1)}>Próxima</button>
        <a href={"#/?post=" + current.post}>Abrir publicação</a>
      </div>
    </Modal>}
    {edit && <Modal title={edit === "edit" ? "Editar álbum" : "Criar álbum"} close={() => setEdit(undefined)}>
      <ActionForm label="Salvar álbum" submit={async (data) => {
        const visible = new Set(photos.data?.items.map((item) => item.id));
        const prior = edit === "edit" ? album.data?.images ?? [] : [];
        const images = [...new Set([...data.getAll("images").map(Number), ...prior.filter((item) => !visible.has(item.image)).map((item) => item.image)])];
        const selectedFeatured = Number(data.get("featured")) || prior.find((item) => item.featured)?.image;
        const input = {
          title: data.get("title"), description: data.get("description"), images,
          featured: selectedFeatured && images.includes(selectedFeatured) ? selectedFeatured : null,
        };
        const row = await api<{ id: number }>("/memories/albums" + (edit === "edit" ? "/" + selected : ""), edit === "edit" ? "PUT" : "POST", input);
        refresh();
        if (!selected) location.hash = "/memorias/" + row.id;
      }} done={() => { setEdit(undefined); notify("Álbum salvo"); }}>
        <Field name="title" label="Nome do álbum" maxLength={80} required defaultValue={edit === "edit" ? album.data?.title : undefined} />
        <TextArea name="description" label="Descrição" defaultValue={edit === "edit" ? album.data?.description : undefined} />
        {photos.loading && <Loading />}
        <fieldset><legend>Fotos recentes da galeria</legend>
          {photos.data?.items.map((item) => <label className="check" key={item.id}>
            <input type="checkbox" name="images" value={item.id} defaultChecked={edit === "edit" && album.data?.images.some((old) => old.image === item.id)} />
            <img className="memory-thumb" src={imageUrl(item.id)} loading="lazy" alt="" /> {item.caption.slice(0, 35) || "Foto " + item.id}
          </label>)}
        </fieldset>
        <label>Foto em destaque<select name="featured">
          <option value="">Automática</option>
          {photos.data?.items.map((item) => <option key={item.id} value={item.id}>{item.caption.slice(0, 35) || "Foto " + item.id}</option>)}
        </select></label>
      </ActionForm>
    </Modal>}
    {remove && <Modal title="Excluir álbum?" close={() => setRemove(false)}>
      <ActionForm label="Excluir álbum" submit={() => api("/memories/albums/" + selected, "DELETE")}
        done={() => { refresh(); location.hash = "/memorias"; notify("Álbum excluído"); }} />
    </Modal>}
  </>;
}
