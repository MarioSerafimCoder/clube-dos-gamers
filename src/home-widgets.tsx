import { lazy, Suspense, useState } from "react";
import type { ClubMonth, Meeting, MeetingFull, Notice, Person, Poll } from "./api";
import { api, date, invalidateQueries, useQuery } from "./api";
import { useClub } from "./context";
import { Avatar, Loading } from "./ui";
import { CurrentGame } from "./current-game";
const PollCard = lazy(() => import("./poll-card").then((module) => ({ default: module.PollCard })));
const PlayingNow = lazy(() => import("./social").then((module) => ({ default: module.PlayingNow })));
const MeetingPlanner = lazy(() => import("./meetings").then((module) => ({ default: module.MeetingPlanner })));

export function MonthlyClubCards() {
  const { version, member } = useClub();
  const query = useQuery<ClubMonth>("/club/month", version, true);
  if (query.loading && !query.data) return <Loading label="Carregando o mês do clube" />;
  if (query.error) return <section className="monthly-club-cards"><p className="card">As atividades mensais não carregaram.</p></section>;
  const month = query.data;
  if (!month) return null;
  const poll = month.poll;
  return <section className="monthly-club-cards" aria-label="Atividades do mês">
    <div className="monthly-club-game"><CurrentGame compact current={month.cycle} /></div>
    {poll ? <Suspense fallback={<Loading label="Carregando votação" />}><PollCard poll={poll} compact /></Suspense> : <section className="card monthly-club-poll">
      <small className="eyebrow">PRÓXIMO SORTEIO</small><h2>Escolha o próximo jogo</h2>
      <p className="muted">As indicações ainda não estão abertas.</p><a className="button secondary" href="#/jogos/votacoes">Ver votações</a>
    </section>}
    <MonthlyMeetingCard meeting={month.meeting} version={version} isAdmin={member.role === "admin"} />
  </section>;
}

function MonthlyMeetingCard({ meeting, version, isAdmin }: { meeting: Meeting | null; version: number; isAdmin: boolean }) {
  const { member, notify } = useClub();
  const planning = Boolean(meeting?.planning);
  const details = useQuery<MeetingFull>(planning && meeting ? "/meetings/" + meeting.id : null, version);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  if (!meeting) return <section className="card monthly-club-meeting">
    <small className="eyebrow">ENCONTRO DO MÊS</small><h2>Organize o próximo encontro</h2>
    <p className="muted">Definam juntos a melhor data e horário.</p>
    {isAdmin ? <Suspense fallback={null}><MeetingPlanner compact /></Suspense> : <a className="button secondary" href="#/clube">Ver central do clube</a>}
  </section>;
  if (!planning) return <section className="card monthly-club-meeting">
    <small className="eyebrow">ENCONTRO CONFIRMADO</small><h2>{meeting.title}</h2>
    <p>{meeting.location} · {date(meeting.starts)}</p>
    <div className="choices compact-choices">{[["yes", "Vou"], ["maybe", "Talvez"], ["no", "Não vou"]].map(([status, label]) =>
      <button key={status} className={meeting.myAttendance === status ? "confirmed" : "secondary"} disabled={busy}
        aria-pressed={meeting.myAttendance === status} onClick={async () => {
          setBusy(true); setError("");
          try { await api(`/meetings/${meeting.id}/attendance`, "PUT", { status }); invalidateQueries("/club/month", "/meetings"); notify("Presença atualizada"); }
          catch (cause) { setError((cause as Error).message); }
          finally { setBusy(false); }
        }}>{label}</button> )}</div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <a className="text-button" href={"#/encontro/" + meeting.id}>Detalhes do encontro →</a>
  </section>;
  const slots = details.data?.slots ?? [];
  const totals = new Map<number, number>();
  for (const slot of slots) if (slot.member) totals.set(slot.id, (totals.get(slot.id) ?? 0) + 1);
  const selected = new Set(slots.filter((slot) => slot.member === member.id).map((slot) => slot.id));
  const highest = Math.max(0, ...totals.values());
  return <section className="card monthly-club-meeting">
    <small className="eyebrow">DISPONIBILIDADE · {meeting.planning_month}</small><h2>Qual data funciona para você?</h2>
    {details.loading && !details.data && <Loading />}
    {slots.slice(0, 3).map((slot) => <button key={slot.id} className={"availability compact-availability " + (selected.has(slot.id) ? "confirmed" : "secondary")}
      disabled={busy} aria-pressed={selected.has(slot.id)} onClick={async () => {
        setBusy(true); setError("");
        try { await api(`/slots/${slot.id}/availability`, selected.has(slot.id) ? "DELETE" : "PUT"); invalidateQueries(`/meetings/${meeting.id}`, "/club/month"); notify("Disponibilidade atualizada"); }
        catch (cause) { setError((cause as Error).message); }
        finally { setBusy(false); }
      }}><span>{date(slot.starts)}</span><span>{totals.get(slot.id) ?? 0} disponíveis{highest > 0 && totals.get(slot.id) === highest ? " · mais votada" : ""}</span></button>)}
    {details.data && !slots.length && <p className="muted">O administrador ainda está cadastrando opções.</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <a className="text-button" href={"#/encontro/" + meeting.id}>Ver enquete completa →</a>
    {isAdmin && <a className="text-button" href={"#/encontro/" + meeting.id}>Confirmar data, horário e local →</a>}
  </section>;
}

export function HomeSidebar() {
  const { version } = useClub();
  const people = useQuery<Person[]>("/members", version),
    settings = useQuery<{ key: string; value: string }[]>("/settings", version);
  const welcome = settings.data?.find((item) => item.key === "welcome")?.value;
  return <>
    <section className="card">
      <div className="row between"><h3>Gente do clube</h3><span className="badge">{people.data?.length ?? "…"}</span></div>
      {(people.data ?? []).slice(0, 5).map((person) => <a className="member-link row" href={"#/perfil/" + person.id} key={person.id}>
        <Avatar person={person} still /><div><strong>{person.name}</strong><small>{person.nickname ? "@" + person.nickname : "Integrante do clube"}</small></div>
      </a>)}
      {(people.data?.length ?? 0) > 5 && <details><summary>Ver todos os integrantes</summary>{people.data!.slice(5).map((person) => <a className="member-link row" key={person.id} href={"#/perfil/" + person.id}><Avatar person={person} still />{person.name}</a>)}</details>}
      {!people.loading && !people.data?.length && <a href="#/clube">Conheça os integrantes do clube →</a>}
    </section>
    {welcome && <section className="card"><small className="eyebrow">RECADO DO CLUBE</small><p className="prose">{welcome}</p></section>}
  </>;
}

export function HomeHighlights() {
  return <section className="home-highlights" aria-label="Atividade social do clube">
    <Suspense fallback={null}><PlayingNow /></Suspense>
  </section>;
}
