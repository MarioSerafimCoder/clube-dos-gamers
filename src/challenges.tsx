import { useEffect, useState } from "react";
import { challengeKinds, type Challenge, type ChallengeParticipant } from "../shared/challenges";
import { journalStatusNames, type JournalEntry } from "../shared/journal";
import { api, date, imageUrl, invalidateQueries, useQuery } from "./api";
import { useClub } from "./context";
import { ActionForm, Empty, ErrorBox, Field, Loading, Modal, TextArea } from "./ui";

const statuses = { scheduled: "Agendado", active: "Em andamento", expired: "Expirado",
  completed: "Concluído", cancelled: "Cancelado" };
const replies = { invited: "Convite pendente", accepted: "Confirmou participação", declined: "Recusou" };
type Detail = Challenge & { participants: ChallengeParticipant[] };
function localInput(unix: number) {
  const value = new Date(unix * 1000);
  return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
const unix = (value: FormDataEntryValue | null) => Math.floor(new Date(String(value)).getTime() / 1000);

const minutes = (s: number) => Math.max(1, Math.round(s / 60));
const durationText = (s: number) => s < 3600 ? minutes(s) + " min" :
  Math.floor(s / 3600) + " h " + Math.floor(s % 3600 / 60) + " min";

function SessionEvidence({ id, close }: { id: number; close: () => void }) {
  const session = useQuery<JournalEntry>("/journal/" + id);
  return <Modal title="Sessão compartilhada" close={close}>
    <ErrorBox error={session.error} retry={session.retry} />
    {session.loading && <Loading />}
    {session.data && <SessionEvidenceDetails entry={session.data} />}
  </Modal>;
}

function SessionEvidenceDetails({ entry }: { entry: JournalEntry }) {
  const { member, people } = useClub();
  return <article className="journal-entry">
    <small>{date(entry.started)} · {entry.duration ? durationText(entry.duration) : "Em andamento"}</small>
    <h3>{entry.title}</h3>
    {entry.owner !== member.id && <p className="muted">{people.find((person) => person.id === entry.owner)?.name ?? "Integrante do clube"}</p>}
    <p>{[entry.platform, entry.genre, journalStatusNames[entry.status], entry.rating ? entry.rating + "/5" : ""].filter(Boolean).join(" · ")}</p>
    {entry.progress !== null && <progress value={entry.progress} max={100} aria-label="Progresso do jogo" />}
    {entry.objective && <p>{entry.objective}</p>}
    {entry.experience && <p className="prose">{entry.experience}</p>}
    {entry.remarks && <p className="prose">{entry.remarks}</p>}
    {!!entry.images.length && <div className="journal-images">{entry.images.map((id) => (
      <a key={id} href={imageUrl(id)} target="_blank" rel="noreferrer"><img src={imageUrl(id)} loading="lazy" alt="Captura da sessão" /></a>
    ))}</div>}
  </article>;
}

export default function Challenges({ selected, quickNew = false }: { selected?: string; quickNew?: boolean }) {
  const { member, games, people, notify } = useClub();
  const entry = useQuery<Detail>(selected ? "/challenges/" + selected : null);
  const [pages, setPages] = useState<number[]>([]);
  const list = useQuery<Challenge[]>(selected ? null : "/challenges" + (pages.length ? "?before=" + pages.at(-1) : ""));
  const [newChallenge, create] = useState(false);
  useEffect(() => { if (quickNew && !selected) create(true); }, [quickNew, selected]);
  const [session, setSession] = useState<number>();
  const [reportOpen, report] = useState(false);
  const [cancelOpen, cancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const evidence = useQuery<{ items: JournalEntry[] }>(reportOpen ? "/journal" : null);
  const [started] = useState(() => Math.floor(Date.now() / 60000) * 60);
  const value = entry.data;
  const self = value?.participants.find((entry) => entry.member === member.id);
  const canReport = value?.status === "active" && value.participation === "accepted";

  const refresh = () => invalidateQueries("/challenges", "/notifications", "/progression", ...(selected ? ["/challenges/" + selected] : []));
  async function setAction(action: string, data: object, message: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/challenges/" + selected + "/" + action, "PUT", data);
      refresh();
      notify(message, action === "confirm" ? "celebrate" : undefined);
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  return <>
    <h1>{value?.title ?? "Desafios"}</h1>
    <ErrorBox error={error || (selected ? entry.error : list.error)} retry={selected ? entry.retry : list.retry} />
    {selected ? <>
      <a href="#/desafios" className="text-button">Voltar aos desafios</a>
      {entry.loading && <Loading />}
      {value && <section className="card">
        <p>{statuses[value.status]} · {challengeKinds[value.kind]}{value.gameTitle && " · " + value.gameTitle}</p>
        <p className="muted">{date(value.starts)} até {date(value.ends)}</p>
        <h2>Objetivo</h2><p className="prose">{value.objective}</p>
        {value.rules && <><h2>Regras</h2><p className="prose">{value.rules}</p></>}
        <div className="row journal-actions">
          {value.participation === "invited" && ["active", "scheduled"].includes(value.status) && <>
            <button className="primary" disabled={busy} onClick={() => void setAction("invite", { accept: true }, "Convite aceito")}>Aceitar convite</button>
            <button className="secondary" disabled={busy} onClick={() => void setAction("invite", { accept: false }, "Convite recusado")}>Recusar</button>
          </>}
          {canReport && !self?.confirmedBy && <button className="primary" onClick={() => report(true)}>Registrar progresso</button>}
          {value.owner === member.id && ["active", "scheduled"].includes(value.status) &&
            !value.participants.some((participant) => participant.confirmedBy) &&
            <button className="text-button" onClick={() => cancel(true)}>Cancelar desafio</button>}
        </div>
        {!!value.participants.length && <h2>Participantes</h2>}
        {value.participants.map((participant) => <article className="journey-item" key={participant.member}>
          <strong>{people.find((person) => person.id === participant.member)?.name ?? "Integrante do clube"}</strong>
          <small>{replies[participant.status]}</small>
          {participant.progress !== null && <>
            <progress value={participant.progress} max={100} aria-label="Progresso informado" />
            <small>{participant.progress}% · {participant.confirmedBy ? "Confirmado por outro integrante" : "Autodeclarado"}</small>
            {participant.summary && <p className="prose">{participant.summary}</p>}
            {participant.evidence && <button type="button" className="text-button" onClick={() => setSession(participant.evidence ?? undefined)}>Ver sessão compartilhada</button>}
            {canReport && participant.member !== member.id && participant.progress === 100 && !participant.confirmedBy &&
              <button className="secondary" disabled={busy} onClick={() => void setAction("confirm", { member: participant.member }, "Resultado confirmado")}>Confirmar resultado</button>}
          </>}
        </article>)}
      </section>}
    </> : <>
      <button className="primary" onClick={() => create(true)}>Criar desafio</button>
      {list.loading && <Loading />}
      {list.data && !list.data.length && <Empty icon="game">Convide alguém para uma partida ou comece um desafio individual.</Empty>}
      {list.data?.map((item) => <article key={item.id} className="card">
        <small>{item.participation === "invited" ? "Convite pendente" : statuses[item.status]} · Até {date(item.ends)}</small>
        <h2><a href={"#/desafios/" + item.id}>{item.title}</a></h2>
        <p>{item.objective}</p>
      </article>)}
      {pages.length > 0 && <button className="secondary" onClick={() => setPages(pages.slice(0, -1))}>Página anterior</button>}
      {list.data?.length === 30 && <button className="secondary" onClick={() => setPages([...pages, list.data!.at(-1)!.id])}>Mais desafios</button>}
    </>}
    {newChallenge && <Modal title="Novo desafio" close={() => create(false)}>
      <ActionForm label="Criar desafio" submit={async (data) => {
        const row = await api<{ id: number }>("/challenges", "POST", {
          title: data.get("title"), kind: data.get("kind"), game: Number(data.get("game")) || null,
          objective: data.get("objective"), rules: data.get("rules"), starts: unix(data.get("starts")),
          ends: unix(data.get("ends")), invites: data.getAll("invites"),
        });
        refresh();
        location.hash = "/desafios/" + row.id;
      }}>
        <Field name="title" label="Título" maxLength={100} required />
        <label>Tipo<select name="kind" defaultValue="schedule">
          {Object.entries(challengeKinds).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
        </select></label>
        <label>Jogo<select name="game" defaultValue="">
          <option value="">Sem jogo específico</option>
          {games.map((game) => <option key={game.id} value={game.id}>{game.title}</option>)}
        </select></label>
        <TextArea name="objective" label="Objetivo" required />
        <TextArea name="rules" label="Regras" />
        <Field name="starts" label="Início" type="datetime-local" defaultValue={localInput(started)} required />
        <Field name="ends" label="Prazo" type="datetime-local" defaultValue={localInput(started + 7 * 86400)} required />
        <fieldset><legend>Convidar até cinco integrantes</legend>
          {people.filter((person) => person.id !== member.id).map((person) => <label key={person.id} className="check">
            <input name="invites" type="checkbox" value={person.id} /> {person.name}
          </label>)}
        </fieldset>
      </ActionForm>
    </Modal>}
    {session !== undefined && <SessionEvidence id={session} close={() => setSession(undefined)} />}
    {reportOpen && <Modal title="Registrar progresso" close={() => report(false)}>
      <ActionForm label="Salvar progresso" submit={(data) => api("/challenges/" + selected + "/report", "PUT", {
        progress: Number(data.get("progress")), summary: data.get("summary"), evidence: Number(data.get("evidence")) || null,
      })} done={() => { report(false); refresh(); notify("Progresso registrado"); }}>
        <Field name="progress" label="Progresso em porcentagem" type="number" min={0} max={100} defaultValue={self?.progress ?? 0} required />
        <TextArea name="summary" label="Resultado" defaultValue={self?.summary ?? ""} />
        <label>Evidência opcional
          <select name="evidence" defaultValue={self?.evidence ?? ""}>
            <option value="">Sem sessão vinculada</option>
            {evidence.data?.items.filter((item) => item.shared).map((item) => <option key={item.id} value={item.id}>{item.title} · {date(item.started)}</option>)}
          </select>
        </label>
        <p className="muted">Selecione uma sessão que você já compartilhou com o clube.</p>
      </ActionForm>
    </Modal>}
    {cancelOpen && <Modal title="Cancelar desafio?" close={() => cancel(false)}>
      <ActionForm label="Cancelar desafio" submit={() => api("/challenges/" + selected + "/cancel", "PUT")}
        done={() => { cancel(false); refresh(); notify("Desafio cancelado"); }} />
    </Modal>}
  </>;
}
