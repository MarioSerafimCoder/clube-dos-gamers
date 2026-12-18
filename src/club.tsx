import { useState } from "react";
import { cyclePhaseLabels, date, meetingDate, json, useQuery, type ClubMonth, type GameDetails, type Meeting } from "./api";
import { useClub } from "./context";
import { Avatar, Empty, ErrorBox, GameCover, Icon, Loading } from "./ui";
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
  const [allMembers, setAllMembers] = useState(false);
  const [nominate, setNominate] = useState(false);
  const currentPoll = month.data?.poll;
  const poll = currentPoll && currentPoll.closes > Date.now() / 1000 ? currentPoll : null;
  const meeting = month.data?.meeting;
  const answered = meeting?.planning ? !!meeting.myAvailability : !!meeting?.myAttendance;
  const pendingMeeting = meeting && !answered && (meeting.planning || meeting.starts > Date.now() / 1000);
  const canNominate = (poll?.myNominations ?? 0) < 3;
  const pendingPoll = poll && poll.closes > Date.now() / 1000 && canNominate;
  const meetingLive = meeting?.phase === "in_progress";
  const meetingFirst = meetingLive || (!!pendingMeeting && (!pendingPoll || (!meeting.planning && meeting.starts <= poll.closes)));
  const draw = month.data?.draw;
  const monthLabel = new Intl.DateTimeFormat("pt-BR", {
    month: "long", year: "numeric", timeZone: "America/Fortaleza",
  }).format(new Date());

  const members = (items: typeof people) => <div className="club-members-grid">{items.map((person) =>
    <a className="club-member" href={"#/perfil/" + person.id} key={person.id}>
      <Avatar person={person} />
      <span><strong className="member-display-name">{person.name}</strong>{person.nickname && <small>@{person.nickname}</small>}</span>
      <Icon name="arrow" width="14" height="14" />
    </a>)}</div>;

  const meetingCard = <section className="card club-activity" aria-labelledby="club-meeting">
        <div className="club-activity-heading"><span className="club-hub-icon"><Icon name="calendar" /></span><h2 id="club-meeting">Encontro do mês</h2></div>
        {meeting ? <MeetingStatus meeting={meeting} /> :
          <p className="muted">A data do encontro ainda está em aberto.</p>}
        <div className="club-activity-actions">
          {meeting && <a className={"button " + (meetingFirst ? "primary" : "secondary")} href={"#/encontro/" + meeting.id +
            (meeting.planning ? "?disponibilidade=1" : "")}>
            {meetingLive ? "Acompanhar encontro" : answered ? "Ver minha resposta" : meeting.planning ? "Registrar disponibilidade" : !meeting.myAttendance && meeting.starts > Date.now() / 1000 ? "Confirmar presença" : "Ver encontro"}
          </a>}
          {!meeting && member.role === "admin" && <button className="primary" onClick={() => setPlanner(true)}>Propor datas</button>}
          <a className="text-button" href="#/encontros">Todos os encontros <Icon name="arrow" width="14" height="14" /></a>
        </div>
      </section>;
  const pollCard = <section className="card club-activity" aria-labelledby="club-next-game">
        <div className="club-activity-heading"><span className="club-hub-icon"><Icon name="game" /></span><h2 id="club-next-game">Escolha do mês</h2></div>
        {poll ? <>
          <p><strong>{poll.title}</strong></p>
          <p className="muted">Indicações abertas · Sorteio em {date(poll.closes)}</p>
          <p className="muted">{poll.myNominations ?? 0}/3 indicações utilizadas · {poll.nominations ?? 0} candidaturas</p>
        </> : <p className="muted">As indicações estão encerradas.</p>}
        <div className="club-activity-actions">
          {poll && <button className={!meetingFirst && canNominate ? "primary" : "secondary"} onClick={() => setNominate(true)}>{canNominate ? "Indicar um jogo" : "Gerenciar minhas 3 indicações"}</button>}
          <a className="text-button" href="#/jogos/votacoes">Ver indicações e resultados</a>
        </div>
        {draw && <div className="club-draw-status">
          <strong>{draw.winnerTitle ? "Último resultado" : "Último sorteio"}</strong>
          <p className="muted">{draw.winnerTitle ?? (draw.draw_state === "needs_admin"
            ? draw.contingencyTitle ? "Ciclo de contingência: " + draw.contingencyTitle : "Sem candidaturas elegíveis. Aguardando a administração."
            : "Resultado pendente.")}</p>
        </div>}
      </section>;

  const current = month.data?.cycle;
  const gameCard = current && <section className="card club-activity" aria-labelledby="club-current-game">
    <div className="club-activity-heading"><span className="club-hub-icon"><Icon name="game" /></span><h2 id="club-current-game">Jogo do mês</h2></div>
    <a className="club-current-game" href={"#/ciclo/" + current.id}>
      <GameCover title={current.title} cover={json<GameDetails>(current.details, {}).cover} />
      <span><strong>{current.title}</strong><small>{current.platform} · {current.year}</small><span>Acompanhar o ciclo <Icon name="arrow" width="14" height="14" /></span></span>
    </a>
  </section>;

  return <>
    <header className="club-page-heading"><h1>Clube</h1><p className="muted">{monthLabel}</p></header>
    <ErrorBox error={month.error} retry={month.retry} />
    {month.loading && !month.data && <Loading label="Carregando atividades do mês" />}
    {month.data && <>
      {!meetingFirst && pendingPoll && pollCard}
      {meetingCard}
      {(meetingFirst || !pendingPoll) && pollCard}
      {gameCard}

      {!!month.data.openCycles?.length && <section className="card">
        <h2>Ciclos abertos</h2>
        {month.data.openCycles.map((cycle) => <div className="list-row" key={cycle.id}>
          <a href={"#/ciclo/" + cycle.id}><strong>{cycle.title}</strong><small>{cycle.month} · {cyclePhaseLabels[cycle.phase]}</small></a>
          {cycle.meeting && <a className="text-button" href={"#/encontro/" + cycle.meeting}>Ver encontro</a>}
        </div>)}
      </section>}
    </>}
    <section className="card club-members-section" aria-labelledby="club-members">
      <div className="row between"><h2 id="club-members">Integrantes</h2><span className="muted">{people.length}</span></div>
      {people.length ? members(people.slice(0, 6)) : <Empty>Os integrantes aprovados aparecerão aqui.</Empty>}
      {people.length > 6 && <details onToggle={event => setAllMembers(event.currentTarget.open)}><summary>Ver todos os integrantes</summary>{allMembers && members(people.slice(6))}</details>}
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
      {meeting.myAvailability ? "Disponibilidade registrada" : "Disponibilidade aberta"} · {meeting.slotCount ?? 0} opções de data
    </p> : <>
      <p className="muted">{meetingDate(meeting.starts)} · {meeting.location}</p>
      <p className="muted">{meeting.phase === "completed" ? "Realizado" : meeting.phase === "in_progress" ? "Em andamento" : past ? "Horário previsto passou" : "Confirmado"}{meeting.myAttendance ? " · Sua resposta: " + attendanceLabels[meeting.myAttendance] : ""}</p>
    </>}
  </>;
}
