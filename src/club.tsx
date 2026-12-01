import { useQuery, type Meeting, type Poll } from "./api";
import { useClub } from "./context";
import { usePaged } from "./paged";
import { Avatar, Empty, ErrorBox, Icon, Loading } from "./ui";
import { CurrentGame } from "./current-game";
import { MeetingPlanner } from "./meetings";

export function ClubPage() {
  const { people, version, member } = useClub();
  const meetings = usePaged<Meeting>("/meetings", version);
  const polls = useQuery<Poll[]>("/polls", version);
  const plan = meetings.data.find((item) => item.planning);
  const upcoming = meetings.data.filter((item) => item.starts >= Date.now() / 1000)
    .sort((a, b) => a.starts - b.starts);
  const activePolls = polls.data?.filter((poll) => poll.closes > Date.now() / 1000).length ?? 0;

  return <>
    <header className="club-page-heading">
      <small className="eyebrow">NOSSO ESPAÇO</small>
      <h1>O Clube</h1>
      <p className="muted">Encontros, jogos e histórias feitas em conjunto.</p>
    </header>
    <CurrentGame compact />
    {member.role === "admin" && <section className="card club-planner">
      <small className="eyebrow">PLANEJAMENTO MENSAL</small><h2>Encontro do clube</h2>
      <p className="muted">Cadastre opções para os integrantes marcarem quando podem participar. O local fica em branco até a confirmação.</p>
      <MeetingPlanner compact />
    </section>}
    <ErrorBox error={meetings.error ?? polls.error} retry={meetings.error ? meetings.retry : polls.retry} />
    {(meetings.loading || polls.loading) && <Loading />}
    <section className="club-hub-grid" aria-label="Áreas do clube">
      <a className="club-hub-card club-hub-feature" href={plan ? "#/encontro/" + plan.id : upcoming[0] ? "#/encontro/" + upcoming[0].id : "#/encontros"}>
        <span className="club-hub-icon"><Icon name="calendar" /></span>
        <span><small>{plan ? "DISPONIBILIDADE" : "ENCONTRO DO MÊS"}</small><strong>{plan?.title ?? upcoming[0]?.title ?? "Organize a próxima partida"}</strong><span className="muted">{plan ? `${plan.availabilityCount ?? 0} escolhas · ${plan.planning_month}` : upcoming[0] ? new Date(upcoming[0].starts * 1000).toLocaleString("pt-BR", { dateStyle: "medium", timeStyle: "short" }) : "Veja datas e confirme presença"}</span></span>
        <span className="club-hub-arrow" aria-hidden="true">→</span>
      </a>
      <a className="club-hub-card" href="#/jogos/votacoes">
        <span className="club-hub-icon"><Icon name="check" /></span>
        <span><small>VOTAÇÕES</small><strong>{activePolls ? `${activePolls} votação${activePolls === 1 ? "" : "ões"} aberta${activePolls === 1 ? "" : "s"}` : "Escolha o próximo jogo"}</strong><span className="muted">Indique e vote nos jogos do clube</span></span>
        <span className="club-hub-arrow" aria-hidden="true">→</span>
      </a>
    </section>
    <details className="club-secondary-links"><summary>Mais do clube</summary>
      <div className="club-hub-grid">
        <a className="club-hub-card" href="#/calendario"><span className="club-hub-icon"><Icon name="calendar" /></span><span><small>CALENDÁRIO</small><strong>Agenda do clube</strong><span className="muted">Datas e exportação</span></span><span className="club-hub-arrow" aria-hidden="true">→</span></a>
        <a className="club-hub-card" href="#/desafios"><span className="club-hub-icon"><Icon name="game" /></span><span><small>DESAFIOS</small><strong>Jogue junto</strong><span className="muted">Metas individuais e coletivas</span></span><span className="club-hub-arrow" aria-hidden="true">→</span></a>
        <a className="club-hub-card" href="#/memorias"><span className="club-hub-icon"><Icon name="photo" /></span><span><small>MEMÓRIAS</small><strong>Galeria do clube</strong><span className="muted">Fotos e lembranças dos encontros</span></span><span className="club-hub-arrow" aria-hidden="true">→</span></a>
      </div>
    </details>

    <section className="club-members-section">
      <div className="row between"><div><small className="eyebrow">QUEM FAZ PARTE</small><h2>Integrantes</h2></div><span className="muted">{people.length}</span></div>
      {people.length ? <div className="club-members-grid">{people.map((person) => <a className="club-member" href={"#/perfil/" + person.id} key={person.id}>
        <Avatar person={person} /><span><strong>{person.name}</strong><small>{person.nickname ? "@" + person.nickname : "Integrante do clube"}</small></span><span aria-hidden="true">→</span>
      </a>)}</div> : <Empty>Os integrantes aprovados aparecerão aqui.</Empty>}
    </section>
    <section className="club-hub-footer">
      <a href="#/encontros">Todos os encontros</a><a href="#/memorias">Memórias</a><a href="#/jogos/votacoes">Votações</a>
    </section>
  </>;
}
