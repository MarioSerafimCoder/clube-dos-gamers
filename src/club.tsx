import { lazy, Suspense, useState } from "react";
import { cyclePhaseLabels, meetingDate, relativeDate, json, readCachedQuery, useQuery, type ClubMonth, type GameDetails, type Meeting, type MeetingFull } from "./api";
import { useClub } from "./context";
import { Avatar, Empty, ErrorBox, Icon, Loading } from "./ui";
import { GameMedia } from "./game-media";
import { MeetingPlanner } from "./meetings";
import { MonthlyNominations, NominationPicker } from "./nomination";

const clubLinks = [
  ["calendario", "calendar", "Calendário"],
  ["memorias", "photo", "Memórias"],
] as const;
const attendanceLabels = { yes: "Vou", maybe: "Talvez", no: "Não vou" };
const CollectibleAlbum = lazy(() => import("./collectible-album"));

export function ClubPage() {
  const { people, version, member } = useClub();
  const month = useQuery<ClubMonth>("/club/month", version);
  const settings = useQuery<{ key: string; value: string }[]>("/settings", version);
  const welcome = settings.data?.find((item) => item.key === "welcome")?.value;
  const [planner, setPlanner] = useState(false);
  const [allMembers, setAllMembers] = useState(false);
  const [nominate, setNominate] = useState(false);
  const [albumOpen, setAlbumOpen] = useState(false);
  const currentPoll = month.data?.poll;
  const poll = currentPoll && currentPoll.closes > Date.now() / 1000 ? currentPoll : null;
  const meeting = month.data?.meeting;
  const answered = meeting?.planning ? !!meeting.myAvailability : !!meeting?.myAttendance;
  const pendingMeeting = meeting && !answered && (meeting.planning || meeting.phase === "scheduled");
  const canNominate = (poll?.myNominations ?? 0) < 3;
  const pendingPoll = poll && poll.closes > Date.now() / 1000 && canNominate;
  const meetingLive = meeting?.phase === "in_progress";
  const showCheckins = meetingLive || meeting?.phase === "completed";
  const count = showCheckins ? meeting?.checkedIn : meeting?.intentions;
  const confirmed = meeting && readCachedQuery<MeetingFull>("/meetings/" + meeting.id, true)?.attendance.filter(item => showCheckins ? item.verified : item.status === "yes");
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

  const meetingCard = <section className="card club-activity" data-priority={meetingFirst && (pendingMeeting || meetingLive) ? "true" : undefined} aria-labelledby="club-meeting">
        <div className="club-activity-heading"><span className="club-hub-icon"><Icon name="calendar" /></span><h2 id="club-meeting">Encontro do mês</h2></div>
        {meeting ? <MeetingStatus meeting={meeting} /> :
          <p className="muted">A data do encontro ainda será definida.</p>}
        {typeof count === "number" && !meeting?.planning && <div className="club-confirmed-members">
          {!!confirmed?.length && <div className="month-player-avatars">{confirmed.slice(0, 5).map(item => <Avatar key={item.member} person={people.find(person => person.id === item.member)} initialsOnly />)}</div>}
          <p>{count} {showCheckins ? count === 1 ? "presença validada" : "presenças validadas" : count === 1 ? "intenção de comparecer" : "intenções de comparecer"}</p>
        </div>}
        <div className="club-activity-actions">
          {meeting && <a className={"button " + (meetingFirst ? "primary" : "secondary")} href={"#/encontro/" + meeting.id +
            (meeting.planning ? "?disponibilidade=1" : "")}>
            {meetingLive ? "Acompanhar encontro" : answered ? "Ver minha resposta" : meeting.planning ? "Escolher datas" : !meeting.myAttendance && meeting.starts > Date.now() / 1000 ? "Confirmar intenção" : "Ver encontro"}
          </a>}
          {!meeting && member.role === "admin" && <button className="primary" onClick={() => setPlanner(true)}>Propor datas</button>}
          {meetingLive && <button className="secondary" onClick={() => setAlbumOpen(true)}>Minha coleção de cartas</button>}
          <a className="text-button" href="#/encontros">Todos os encontros <Icon name="arrow" width="14" height="14" /></a>
        </div>
      </section>;
  const pollCard = <section className="card club-activity" data-priority={!!pendingPoll && !meetingFirst ? "true" : undefined} aria-labelledby="club-next-game">
        <div className="club-activity-heading"><span className="club-hub-icon"><Icon name="game" /></span><h2 id="club-next-game">Escolha do mês</h2></div>
        {poll ? <>
          <p><strong>{poll.title}</strong></p>
          <p className="club-deadline"><Icon name="clock" /> Sorteio {relativeDate(poll.closes)} · {meetingDate(poll.closes)}</p>
          <div className="nomination-slots" aria-hidden="true">{[1, 2, 3].map(slot => <span key={slot} data-filled={slot <= (poll.myNominations ?? 0)}><Icon name={slot <= (poll.myNominations ?? 0) ? "check" : "plus"} /></span>)}</div>
          <p className="muted">Minhas indicações {poll.myNominations ?? 0}/3 · {poll.nominations ?? 0} {poll.nominations === 1 ? "jogo indicado" : "jogos indicados"}
            {typeof poll.nominatingMembers === "number" && <> · {poll.nominatingMembers} {poll.nominatingMembers === 1 ? "integrante" : "integrantes"}</>}</p>
        </> : <p className="muted">As indicações estão encerradas.</p>}
        <div className="club-activity-actions">
          {poll && <button className={!meetingFirst && canNominate ? "primary" : "secondary"} onClick={() => setNominate(true)}>{canNominate ? "Indicar um jogo" : "Gerenciar minhas 3 indicações"}</button>}
          <a className="text-button" href="#/jogos/votacoes">Ver indicações e resultados</a>
        </div>
        {draw && <div className="club-draw-status">
          <strong>{draw.winnerTitle ? "Último resultado" : "Último sorteio"}</strong>
          <p className="muted">{draw.winnerTitle ?? (draw.draw_state === "needs_admin"
            ? draw.contingencyTitle ? "Jogo escolhido pela administração: " + draw.contingencyTitle : "Nenhum jogo elegível. Aguardando a administração."
            : "Resultado pendente.")}</p>
        </div>}
      </section>;

  const current = month.data?.cycle;
  const otherCycles = month.data?.openCycles?.filter(cycle => cycle.id !== current?.id) ?? [];
  const gameCard = current && <section className="card club-activity" aria-labelledby="club-current-game">
    <div className="club-activity-heading"><span className="club-hub-icon"><Icon name="game" /></span><h2 id="club-current-game">Jogo do mês</h2></div>
    <a className="club-current-game" href={"#/ciclo/" + current.id}>
      <GameMedia platform={current.platform} title={current.title} cover={json<GameDetails>(current.details, {}).cover} />
      <span><strong>{current.title}</strong><small>{current.platform} · {current.year}</small><span>Acompanhar jogo <Icon name="arrow" width="14" height="14" /></span></span>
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

      {!!otherCycles.length && <section className="card">
        <h2>Outros meses em andamento</h2>
        {otherCycles.map((cycle) => <div className="list-row" key={cycle.id}>
          <a href={"#/ciclo/" + cycle.id}><strong>{cycle.title}</strong><small>{new Intl.DateTimeFormat("pt-BR", {month: "short", year: "numeric", timeZone: "UTC"}).format(new Date(cycle.month + "-01T00:00:00Z"))} · {cyclePhaseLabels[cycle.phase]}</small></a>
          {cycle.meeting && <a className="text-button" href={"#/encontro/" + cycle.meeting}>Ver encontro</a>}
        </div>)}
      </section>}
    </>}
    <section className="club-more" aria-label="Mais do clube">
      {clubLinks.map(([route, icon, label]) => <a className="card club-link" href={"#/" + route} key={route}>
        <Icon name={icon} /><span>{label}</span><Icon name="arrow" width="14" height="14" />
      </a>)}
    </section>
    <section className="card club-members-section" aria-labelledby="club-members">
      <div className="row between"><h2 id="club-members">Integrantes</h2><span className="muted">{people.length}</span></div>
      {people.length ? members(people.slice(0, 6)) : <Empty>Os integrantes aprovados aparecerão aqui.</Empty>}
      {people.length > 6 && <details onToggle={event => setAllMembers(event.currentTarget.open)}><summary>Ver todos os integrantes</summary>{allMembers && members(people.slice(6))}</details>}
    </section>
    {welcome && <section className="card"><h2>Recado do clube</h2><p className="prose">{welcome}</p></section>}
    {planner && <MeetingPlanner close={() => setPlanner(false)} />}
    {nominate && <MonthlyNominations><NominationPicker close={() => setNominate(false)} /></MonthlyNominations>}
    {albumOpen && <Suspense fallback={<Loading />}><CollectibleAlbum close={() => setAlbumOpen(false)} /></Suspense>}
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
      <p className="muted">{meeting.phase === "completed" || meeting.phase === "historical" ? "Encontro realizado" : meeting.phase === "in_progress" ? "Encontro em andamento" : meeting.phase === "cancelled" ? "Encontro cancelado" : meeting.phase === "postponed" ? "Encontro adiado" : past && meeting.phase === "scheduled" ? "Encontro confirmado · aguardando início" : "Encontro confirmado"}{meeting.myAttendance ? " · Sua intenção: " + attendanceLabels[meeting.myAttendance] : ""}</p>
    </>}
  </>;
}
