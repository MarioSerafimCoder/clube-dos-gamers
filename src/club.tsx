import { useState } from "react";
import { date, useQuery, type ClubMonth, type Meeting } from "./api";
import { useClub } from "./context";
import { Avatar, Empty, ErrorBox, Icon, Loading } from "./ui";
import { MeetingPlanner } from "./meetings";
import { MonthlyNominations, NominationPicker } from "./nomination";

const clubLinks = [
  ["calendario", "calendar", "Calendário"],
  ["memorias", "photo", "Memórias"],
] as const;
const attendanceLabels = { yes: "Vou", maybe: "Talvez", no: "Não vou" };

export function ClubPage() {
  const { people, version, member } = useClub();
  const month = useQuery<ClubMonth>("/club/month", version);
  const settings = useQuery<{ key: string; value: string }[]>("/settings", version);
  const welcome = settings.data?.find((item) => item.key === "welcome")?.value;
  const [planner, setPlanner] = useState(false);
  const [nominate, setNominate] = useState(false);
  const poll = month.data?.poll;
  const draw = month.data?.draw;
  const monthLabel = new Intl.DateTimeFormat("pt-BR", {
    month: "long", year: "numeric", timeZone: "America/Fortaleza",
  }).format(new Date());

  const members = (items: typeof people) => <div className="club-members-grid">{items.map((person) =>
    <a className="club-member" href={"#/perfil/" + person.id} key={person.id}>
      <Avatar person={person} still />
      <span><strong>{person.name}</strong>{person.nickname && <small>@{person.nickname}</small>}</span>
      <Icon name="arrow" width="14" height="14" />
    </a>)}</div>;

  return <>
    <header className="club-page-heading"><h1>Clube</h1><p className="muted">{monthLabel}</p></header>
    <ErrorBox error={month.error} retry={month.retry} />
    {month.loading && !month.data && <Loading label="Carregando atividades do mês" />}
    {month.data && <>
      {month.data.cycle && <section className="card club-activity" aria-labelledby="club-current-game">
        <div className="club-activity-heading"><span className="club-hub-icon"><Icon name="game" /></span><h2 id="club-current-game">Jogo do mês</h2></div>
        <a href={"#/ciclo/" + month.data.cycle.id}>{month.data.cycle.title}</a>
      </section>}
      <section className="card club-activity" aria-labelledby="club-meeting">
        <div className="club-activity-heading"><span className="club-hub-icon"><Icon name="calendar" /></span><h2 id="club-meeting">Encontro do mês</h2></div>
        {month.data.meeting ? <MeetingStatus meeting={month.data.meeting} /> :
          <p className="muted">A data do encontro ainda está em aberto.</p>}
        <div className="club-activity-actions">
          {month.data.meeting && <a className="button primary" href={"#/encontro/" + month.data.meeting.id +
            (month.data.meeting.planning ? "?disponibilidade=1" : "")}>
            {month.data.meeting.planning ? "Registrar disponibilidade" : !month.data.meeting.myAttendance && month.data.meeting.starts > Date.now() / 1000 ? "Confirmar presença" : "Ver encontro"}
          </a>}
          {!month.data.meeting && member.role === "admin" && <button className="primary" onClick={() => setPlanner(true)}>Propor datas</button>}
          <a className="text-button" href="#/encontros">Todos os encontros <Icon name="arrow" width="14" height="14" /></a>
        </div>
      </section>
      <section className="card club-activity" aria-labelledby="club-next-game">
        <div className="club-activity-heading"><span className="club-hub-icon"><Icon name="game" /></span><h2 id="club-next-game">Próximo jogo</h2></div>
        {poll ? <>
          <p><strong>{poll.title}</strong></p>
          <p className="muted">Indicações e votos até {date(poll.closes)}. Sorteio após o encerramento.</p>
          <p className="muted">{poll.myNominations ?? 0}/3 indicações utilizadas · {poll.nominations ?? 0} candidaturas · {poll.votes ?? 0} votos</p>
        </> : <p className="muted">As indicações estão encerradas.</p>}
        <div className="club-activity-actions">
          {poll && <button className="primary" onClick={() => setNominate(true)}>Indicar um jogo</button>}
          <a className="button secondary" href="#/jogos/votacoes">{poll ? "Votar ou alterar voto" : "Ver votações"}</a>
        </div>
        {draw && <div className="club-draw-status">
          <strong>{draw.winnerTitle ? "Último resultado" : "Último sorteio"}</strong>
          <p className="muted">{draw.winnerTitle ?? (draw.draw_state === "needs_admin"
            ? "Sem candidaturas. Aguardando escolha da administração."
            : "Resultado pendente.")}</p>
        </div>}
      </section>
    </>}
    <section className="card club-members-section" aria-labelledby="club-members">
      <div className="row between"><h2 id="club-members">Integrantes</h2><span className="muted">{people.length}</span></div>
      {people.length ? members(people.slice(0, 6)) : <Empty>Os integrantes aprovados aparecerão aqui.</Empty>}
      {people.length > 6 && <details><summary>Ver todos os integrantes</summary>{members(people.slice(6))}</details>}
    </section>
    <section className="club-more" aria-label="Mais do clube">
      {clubLinks.map(([route, icon, label]) => <a className="card club-link" href={"#/" + route} key={route}>
        <Icon name={icon} /><span>{label}</span><Icon name="arrow" width="14" height="14" />
      </a>)}
    </section>
    {welcome && <section className="card"><h2>Recado do clube</h2><p className="prose">{welcome}</p></section>}
    {planner && <MeetingPlanner close={() => setPlanner(false)} />}
    {nominate && <MonthlyNominations><NominationPicker close={() => setNominate(false)} /></MonthlyNominations>}
  </>;
}

function MeetingStatus({ meeting }: { meeting: Meeting }) {
  const past = meeting.starts < Date.now() / 1000;
  return <>
    <p><strong>{meeting.title}</strong></p>
    {meeting.planning ? <p className="muted">
      Disponibilidade aberta · {meeting.slotCount ?? 0} opções de data
    </p> : <>
      <p className="muted">{date(meeting.starts)} · {meeting.location}</p>
      <p className="muted">{past ? "Realizado" : "Confirmado"}{meeting.myAttendance ? " · Sua resposta: " + attendanceLabels[meeting.myAttendance] : ""}</p>
    </>}
  </>;
}
