import { useEffect, useState } from "react";
import { journalStatuses, journalStatusNames, type JournalEntry, type JournalStats } from "../shared/journal";
import { api, date, imageUrl, invalidateQueries, useQuery } from "./api";
import { useClub } from "./context";
import { upload } from "./images";
import { ActionForm, Empty, ErrorBox, Field, Loading, Modal, TextArea } from "./ui";

type SessionPage = { items: JournalEntry[]; next: string | null };
const now = () => Math.floor(Date.now() / 1000);
const dateInput = (seconds: number) => {
  const d = new Date(seconds * 1000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const minutes = (s: number) => Math.max(1, Math.round(s / 60));
const durationText = (s: number) => s < 3600 ? minutes(s) + " min" :
  Math.floor(s / 3600) + " h " + Math.floor(s % 3600 / 60) + " min";

export default function Journal({ selected, gameId, quickNew = false }: { selected?: string; gameId?: string; quickNew?: boolean }) {
  const { member, notify, people } = useClub();
  const [scope, setScope] = useState<"mine" | "club">("mine");
  const [cursors, setCursors] = useState<string[]>([]);
  const [editor, setEditor] = useState<"manual" | "timer" | JournalEntry | null>(null);
  const [remove, setRemove] = useState<JournalEntry>();
  const linked = useQuery<JournalEntry>(selected ? "/journal/" + selected : null);
  const base = "/journal?scope=" + scope;
  const page = useQuery<SessionPage>(selected ? null : base + (cursors.length ? "&before=" + cursors.at(-1) : ""));
  const timer = useQuery<JournalEntry | null>(selected ? null : "/journal/timer");
  const stats = useQuery<JournalStats>(scope === "mine" && !selected ? "/journal/stats" : null);
  const externalId = Number(gameId);
  const quickAdd = Number.isSafeInteger(externalId) && externalId > 0 ? externalId : undefined;
  useEffect(() => { if (quickAdd && !selected) setEditor("manual"); }, [quickAdd, selected]);
  useEffect(() => { if (quickNew && !selected) setEditor("manual"); }, [quickNew, selected]);

  function update(message: string) {
    invalidateQueries("/journal", "/journal/timer", "/journal/stats", ...([remove?.id, typeof editor === "object" && editor?.id]
      .filter(Boolean).map((id) => "/journal/" + id)));
    notify(message);
    setEditor(null);
    setRemove(undefined);
  }

  function card(entry: JournalEntry) {
    return <article className="card journal-entry" key={entry.id}>
      <small>{date(entry.started)} · {entry.duration ? durationText(entry.duration) : "Em andamento"}</small>
      <h2>{entry.title}</h2>
      {entry.owner !== member.id && <p className="muted">{people.find((person) => person.id === entry.owner)?.name ?? "Integrante do clube"}</p>}
      <p>{[entry.platform, entry.genre, journalStatusNames[entry.status], entry.rating ? entry.rating + "/5" : ""].filter(Boolean).join(" · ")}</p>
      {entry.progress !== null && <progress value={entry.progress} max={100} aria-label="Progresso do jogo" />}
      {entry.objective && <p>{entry.objective}</p>}
      {entry.experience && <p className="prose">{entry.experience}</p>}
      {entry.remarks && <p className="prose">{entry.remarks}</p>}
      {!!entry.images.length && <div className="journal-images">{entry.images.map((id) => (
        <a key={id} href={imageUrl(id)} target="_blank" rel="noreferrer"><img src={imageUrl(id)} loading="lazy" alt="Captura da sessão" /></a>
      ))}</div>}
      <div className="row journal-actions">
        {entry.shared && <a href={"#/diario/" + entry.id}>Ver sessão compartilhada</a>}
        {entry.owner === member.id && <>
          <small>{entry.shared ? "Compartilhada com o clube" : "Privada"}</small>
          <button type="button" className="text-button" onClick={() => setEditor(entry)}>{entry.duration === null ? "Encerrar sessão" : "Editar"}</button>
          <button type="button" className="text-button" onClick={() => setRemove(entry)}>Excluir</button>
        </>}
      </div>
    </article>;
  }

  return <>
    <h1>Diário gamer</h1>
    {selected ? <>
      <a className="text-button" href="#/diario">Voltar ao diário</a>
      <ErrorBox error={linked.error} retry={linked.retry} />
      {linked.loading && <Loading />}
      {linked.data && card(linked.data)}
    </> : <>
      <div className="tabs">
        <button type="button" aria-pressed={scope === "mine"} onClick={() => { setScope("mine"); setCursors([]); }}>Minhas sessões</button>
        <button type="button" aria-pressed={scope === "club"} onClick={() => { setScope("club"); setCursors([]); }}>Compartilhadas</button>
      </div>
      {scope === "mine" && <>
        <section className="card">
          <div className="row journal-actions">
            <button type="button" className="primary" onClick={() => setEditor("manual")}>Registrar sessão</button>
            {!timer.data && <button type="button" className="secondary" onClick={() => setEditor("timer")}>Iniciar agora</button>}
            {timer.data && <button type="button" className="secondary" onClick={() => setEditor(timer.data!)}>Encerrar {timer.data.title}</button>}
          </div>
          <ErrorBox error={timer.error ?? stats.error} retry={timer.error ? timer.retry : stats.retry} />
          {!!stats.data?.sessions && <details>
            <summary>Estatísticas</summary>
            <p>{durationText(stats.data.seconds)} · {stats.data.sessions} sessões em {stats.data.days} dias</p>
            <p>{stats.data.played} jogos experimentados · {stats.data.finished} finalizados</p>
            {stats.data.platforms.length > 0 && <p>Consoles · {stats.data.platforms.map(({ label, seconds }) => label + " (" + durationText(seconds) + ")").join(" · ")}</p>}
            {stats.data.genres.length > 0 && <p>Gêneros · {stats.data.genres.map(({ label, seconds }) => label + " (" + durationText(seconds) + ")").join(" · ")}</p>}
          </details>}
        </section>
      </>}
      <ErrorBox error={page.error} retry={page.retry} />
      {page.loading && <Loading />}
      {page.data && !page.data.items.length && <Empty icon="game">{scope === "mine" ? "Registre sua primeira sessão de jogo." : "Nenhum integrante compartilhou uma sessão."}</Empty>}
      {page.data?.items.map(card)}
      <div className="row journal-actions">
        {cursors.length > 0 && <button type="button" className="secondary" onClick={() => setCursors((before) => before.slice(0, -1))}>Página anterior</button>}
        {page.data?.next && <button type="button" className="secondary" disabled={page.loading}
          onClick={() => setCursors((before) => [...before, page.data!.next!])}>Mais sessões</button>}
      </div>
    </>}
    {editor && <JournalEditor value={editor} externalId={quickAdd} close={() => setEditor(null)} done={update} />}
    {remove && <Modal title="Excluir registro?" close={() => setRemove(undefined)}>
      <p>A sessão e seus dados sairão do diário.</p>
      <ActionForm label="Excluir sessão" submit={() => api("/journal/" + remove.id, "DELETE")} done={() => {
        update("Sessão excluída");
        if (selected) location.hash = "/diario";
      }} />
    </Modal>}
  </>;
}

function JournalEditor({ value, externalId, close, done }: {
  value: "manual" | "timer" | JournalEntry;
  externalId?: number;
  close: () => void;
  done: (message: string) => void;
}) {
  const { games } = useClub();
  const item = typeof value === "object" ? value : undefined;
  const timer = value === "timer";
  const [opened] = useState(now);
  const [localId, setLocalId] = useState(item?.game ?? 0);
  const [title, setTitle] = useState(item?.title ?? new URLSearchParams(location.hash.split("?")[1]).get("titulo")?.slice(0, 120) ?? "");
  const [platform, setPlatform] = useState(item?.platform ?? "");
  const [genre, setGenre] = useState(item?.genre ?? "");
  const elapsed = item && item.duration === null ? opened - item.started : 0;
  const defaultMinutes = item?.duration ? minutes(item.duration) : elapsed > 0 && elapsed <= 86400 ? minutes(elapsed) : item ? undefined : 30;
  function selectGame(id: number) {
    setLocalId(id);
    const game = games.find((game) => game.id === id);
    if (game) {
      setTitle(game.title);
      setPlatform(game.platform);
      setGenre(game.genre);
    }
  }
  return <Modal title={timer ? "Iniciar sessão" : item ? "Editar sessão" : "Registrar sessão"} close={close}>
    {elapsed > 86400 && <p>Esta sessão ficou aberta por mais de um dia. Informe a duração real.</p>}
    <ActionForm label={timer ? "Iniciar" : "Salvar sessão"} submit={async (data) => {
      const optionalNumber = (name: string) => data.get(name) ? Number(data.get(name)) : null;
      const keeping = data.getAll("keeping").map(Number);
      const files = data.getAll("images").filter((file) => file instanceof File && file.size > 0);
      if (keeping.length + files.length > 4) throw new Error("Escolha até quatro capturas");
      for (const file of files) {
        const image = await upload(file);
        if (image) keeping.push(image);
      }
      const input = {
        game: localId || null, externalId: localId ? null : item?.externalId ?? externalId ?? null, title, platform, genre,
        started: timer ? now() : Math.floor(new Date(String(data.get("started"))).getTime() / 1000),
        duration: timer ? null : Number(data.get("minutes")) * 60, status: data.get("status") ?? "playing",
        progress: optionalNumber("progress"), rating: optionalNumber("rating"),
        objective: data.get("objective") ?? "", experience: data.get("experience") ?? "", remarks: data.get("remarks") ?? "",
        shared: data.has("shared"), images: keeping,
      };
      await api(item ? "/journal/" + item.id : "/journal", item ? "PUT" : "POST", item ? { ...input, revision: item.revision } : input);
    }} done={() => done(timer ? "Sessão iniciada" : "Sessão salva")}>
      <label>Ficha do clube
        <select value={localId} onChange={(event) => selectGame(Number(event.currentTarget.value))}>
          <option value={0}>{item?.externalId || externalId ? "Ficha IGDB" : "Preencher manualmente"}</option>
          {games.map((game) => <option key={game.id} value={game.id}>{game.title}</option>)}
        </select>
      </label>
      <Field name="title" label="Jogo" value={title} onChange={(event) => setTitle(event.currentTarget.value)} maxLength={120} required />
      <Field name="platform" label="Plataforma" value={platform} onChange={(event) => setPlatform(event.currentTarget.value)} maxLength={120} />
      <Field name="genre" label="Gênero" value={genre} onChange={(event) => setGenre(event.currentTarget.value)} maxLength={120} />
      {!timer && <>
        <Field name="started" label="Início da sessão" type="datetime-local" defaultValue={dateInput(item?.started ?? opened - 1800)} required />
        <Field name="minutes" label="Duração em minutos" type="number" min={1} max={1440} defaultValue={defaultMinutes} required />
        <label>Estado do jogo
          <select name="status" defaultValue={item?.status ?? "played"}>{journalStatuses.map((status) => (
            <option key={status} value={status}>{journalStatusNames[status]}</option>
          ))}</select>
        </label>
        <Field name="progress" label="Progresso em porcentagem" type="number" min={0} max={100} defaultValue={item?.progress ?? ""} />
        <Field name="objective" label="Capítulo, fase ou objetivo" maxLength={120} defaultValue={item?.objective} />
        <Field name="rating" label="Nota de 1 a 5" type="number" min={1} max={5} defaultValue={item?.rating ?? ""} />
        <TextArea name="experience" label="Como foi jogar?" defaultValue={item?.experience} />
        <TextArea name="remarks" label="Observações" defaultValue={item?.remarks} />
        {item?.images.map((image, index) => <label className="check" key={image}>
          <input type="checkbox" name="keeping" value={image} defaultChecked /> Manter captura {index + 1}
        </label>)}
        <Field type="file" name="images" label="Capturas de tela" accept="image/*" multiple />
        <label className="check">
          <input type="checkbox" name="shared" defaultChecked={item?.shared} /> Compartilhar a sessão com o clube
        </label>
      </>}
    </ActionForm>
  </Modal>;
}
