import "./meeting-planner.css";
import { useState, type FormEvent } from "react";
import { api, meetingDate, invalidateQueries, useQuery, type Meeting, type MeetingFull, type OpenCycle } from "./api";
import { useClub } from "./context";
import {
  ActionForm,
  Avatar,
  Empty,
  ErrorBox,
  Field,
  Icon,
  Loading,
  Modal,
  TextArea,
} from "./ui";
import { usePaged } from "./paged";
import { Lobby } from "./lobby";
import { refreshMeeting, useMeetingSync } from "./meeting-sync";
import { Scan } from "./credential-qr";
import { Feed } from "./feed";

const meetingLabels: Record<NonNullable<Meeting["phase"]>, string> = {
  historical: "Encontro histórico", planning: "Em planejamento", scheduled: "Confirmado",
  in_progress: "Em andamento", completed: "Encerrado", postponed: "Adiado", cancelled: "Cancelado",
};
const absenceLabels = { present: "Presença validada", absent: "Ausência", excused: "Ausência justificada", excluded: "Dispensado da contagem" };
const intentionLabels: Record<string, string> = { yes: "Vou", maybe: "Talvez", no: "Não vou" };
type Absence = { member: string; name: string; result: keyof typeof absenceLabels; total: number };

function MeetingAdministration({ meeting }: { meeting: MeetingFull }) {
  const { people, notify, peopleById } = useClub();
  const key = "/meetings/" + meeting.id;
  const path = "/admin" + key;
  const completed = meeting.phase === "completed";
  const absences = useQuery<Absence[]>(completed ? path + "/absences" : null);
  const [manualMember, setManualMember] = useState<string>();
  const [correction, setCorrection] = useState<Absence | null>(null);
  const [transition, setTransition] = useState<string | null>(null);
  const summary = useQuery<{present:number;absent:number;contributions:number;done:number;pending:number;published:number}>(transition === "completed" ? path + "/summary" : null);
  const done = () => {
    refreshMeeting(meeting);
    invalidateQueries("/admin/absences", path + "/absences");
    setTransition(null);
    setCorrection(null);
    notify("Encontro atualizado");
  };
  const started = meeting.starts <= Date.now() / 1000;
  const scheduled = meeting.phase === "scheduled";
  const live = meeting.phase === "in_progress";
  const canCancel = scheduled || (live && !meeting.scorePublished) || meeting.phase === "planning" || meeting.phase === "postponed";

  return <section className="card meeting-admin">
    <h2>Administração do encontro</h2>
    <div className="club-activity-actions">
      {scheduled && started && <button className="primary" onClick={() => setTransition("in_progress")}>Iniciar encontro</button>}
      {live && (!meeting.cycle || meeting.scoreRevision) && <button className="primary" onClick={() => setTransition("completed")}>Encerrar encontro</button>}
      {(canCancel || scheduled) && <details><summary>Outras ações</summary>
        {scheduled && !meeting.attendance.some(a => a.verified) && <button className="secondary" onClick={() => setTransition("postponed")}>Adiar encontro</button>}
        {canCancel && <button className="secondary" onClick={() => setTransition("cancelled")}>Cancelar encontro</button>}
      </details>}
      {meeting.phase === "postponed" && <a href="#/admin">Reagendar na administração</a>}
    </div>
    {live && <ActionForm label="Validar presença" done={done}
      submit={async data => {
        const selected=String(data.get("member"));
        await api(key + "/attended","PUT",{member:selected});
        setManualMember(selected);
      }}>
      <label>Integrante presente<select name="member" required>
        <option value="">Selecionar integrante</option>
        {people.filter(p => !meeting.attendance.some(a => a.member === p.id && a.verified)).map(p =>
          <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <small>O progresso registrado no ciclo define quem é jogador.</small>
    </ActionForm>}
    {live && manualMember && meeting.attendance.some(a=>a.verified && a.member===manualMember) &&
      meeting.contributions.filter(c=>c.member===manualMember && !c.validated).map(c=>
        <div className="list-row" key={c.id}><span>{c.item}</span><button className="secondary" onClick={async()=>{
          try { await api("/admin/contributions/"+c.id+"/validate","PUT",{}); done(); } catch(e) {notify((e as Error).message);}
        }}>Validar contribuição</button></div>)}
    {live && <details><summary>Corrigir presença</summary>{meeting.attendance.filter(a=>a.verified).map(a=><button className="text-button" key={a.member} onClick={async()=>{
      const reason=prompt("Motivo da correção de presença");
      if(!reason?.trim()) return;
      try { await api(path+"/revoke","PUT",{member:a.member,reason}); done(); }
      catch(e){notify((e as Error).message);}
    }}>Revogar presença · {peopleById.get(a.member)?.name}</button>)}</details>}
    {completed && <>
      <h3>Presenças e ausências</h3>
      <ErrorBox error={absences.error} retry={absences.retry} />
      {absences.loading && <Loading />}
      {absences.data?.map(row => <div key={row.member} className="list-row">
        <span><strong className="member-display-name">{row.name}</strong><small>{absenceLabels[row.result]} · {row.total} ausências acumuladas
          {row.total >= 3 && " · Revisar desligamento"}</small></span>
        <button className="secondary" onClick={() => setCorrection(row)}>Corrigir</button>
      </div>)}
    </>}
    {transition && <Modal title={meetingLabels[transition as NonNullable<Meeting["phase"]>]} close={() => setTransition(null)}>
      <ActionForm label="Confirmar" done={done}
        submit={data => api(path + "/phase", "PUT", { phase: transition, reason: data.get("reason") })}>
        {transition === "completed" && <>
          <ErrorBox error={summary.error} retry={summary.retry} />
          {summary.loading && <Loading />}
          {summary.data && <div className="meeting-counters">
            <span><strong>{summary.data.present}</strong> Presenças</span>
            <span><strong>{summary.data.absent}</strong> Ausências previstas</span>
            <span><strong>{summary.data.contributions}</strong> Contribuições</span>
            <span><strong>{summary.data.done}</strong> Avaliações concluídas</span>
            <span><strong>{summary.data.pending}</strong> Avaliações pendentes</span>
            <span><strong>{summary.data.published ? "Publicado" : "Pendente"}</strong> Final Score</span>
          </div>}
          <p>{meeting.cycle && !meeting.scorePublished ? "Os jogadores terão até 24 horas para concluir as avaliações pendentes. " : ""}O encerramento registra as ausências dos integrantes elegíveis sem presença validada.</p>
        </>}
        <TextArea label="Motivo" name="reason" required />
      </ActionForm>
    </Modal>}
    {correction && <Modal title={"Corrigir presença de " + correction.name} close={() => setCorrection(null)}>
      <ActionForm label="Salvar correção" done={done}
        submit={data => api(path + "/absences/" + correction.member, "PUT", { result: data.get("result"), reason: data.get("reason") })}>
        <label>Registro<select name="result" defaultValue={correction.result}>
          {Object.entries(absenceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <TextArea label="Motivo" name="reason" required />
      </ActionForm>
    </Modal>}
  </section>;
}
export function DateBadge({ starts }: { starts: number }) {
  const d = new Date(starts * 1000);
  const zone = "America/Fortaleza";
  return (
    <span className="date-badge">
      <small>
        {d.toLocaleDateString("pt-BR", { month: "short", timeZone: zone }).replace(".", "")}
      </small>
      <strong>{d.toLocaleDateString("pt-BR", { day: "numeric", timeZone: zone })}</strong>
      <small>
        {d.toLocaleDateString("pt-BR", { weekday: "short", timeZone: zone }).replace(".", "")}
      </small>
    </span>
  );
}
export function MeetingCard({ meeting: m }: { meeting: Meeting }) {
  if (m.planning && m.phase !== "cancelled") return (
    <a href={"#/encontro/" + m.id} className="meeting-card meeting-planning-card">
      <span className="date-badge"><small>ENQUETE</small><strong>●</strong><small>{m.planning_month}</small></span>
      <div><small className="eyebrow">DISPONIBILIDADE ABERTA</small><h3>{m.title}</h3>
        <p className="muted">{m.availabilityCount ?? 0} escolhas de horário</p>
        <span className="green-text">Ver opções →</span></div>
      <img className="crt" src="/design/retro-crt.svg" alt="" />
    </a>
  );
  return (
    <a href={"#/encontro/" + m.id} className="meeting-card">
      <DateBadge starts={m.starts} />
      <div>
        <small className="eyebrow">{m.phase ? meetingLabels[m.phase] : "Encontro"}</small>
        <h3>{m.location || m.title}</h3>
        <p className="muted">{meetingDate(m.starts)}</p>
        <span className="green-text">Ver encontro →</span>
      </div>
      <img className="crt" src="/design/retro-crt.svg" alt="" />
    </a>
  );
}
export function CyclePicker({ selected }: { selected?: number | null }) {
  const cycles = useQuery<OpenCycle[]>("/cycles/open");
  return <label>Ciclo do encontro<select key={cycles.data ? "loaded" : "loading"} name="cycle" defaultValue={selected ?? ""} disabled={!!selected}>
    <option value="">{selected ? "Carregando ciclo…" : "Encontro sem ciclo"}</option>
    {selected && !cycles.data?.some(c => c.id === selected) && <option value={selected}>Ciclo vinculado</option>}
    {cycles.data?.filter(c => !c.meeting || c.id === selected).map(c =>
      <option key={c.id} value={c.id}>{c.title} · {c.month}</option>)}
  </select><ErrorBox error={cycles.error} retry={cycles.retry} /></label>;
}
export function MeetingPlanner({ close }: { close: () => void }) {
  const { member, notify } = useClub();
  const currentMonth = () => {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit" }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return values.year + "-" + values.month;
  };
  const [month, setMonth] = useState(currentMonth), [title, setTitle] = useState("Encontro do clube"),
    [slots, setSlots] = useState([""]), [busy, setBusy] = useState(false), [error, setError] = useState("");
  if (member.role !== "admin") return null;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cycle = Number(new FormData(event.currentTarget).get("cycle")) || undefined;
    const starts = slots.map((value) => Date.parse(value + "-03:00") / 1000);
    if (starts.some((value) => !Number.isFinite(value))) {
      setError("Preencha uma data e um horário válidos em cada opção.");
      return;
    }
    setBusy(true); setError("");
    try {
      const created = await api<{ id: number }>("/meetings/planning", "POST", { title, month, cycle, slots: starts });
      invalidateQueries("/meetings", "/club/month", "/calendar", "/cycles/open");
      notify("Enquete de disponibilidade aberta");
      close();
      location.hash = "#/encontro/" + created.id;
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  return <Modal title="Propor datas" close={close} className="club-dialog"><form className="meeting-planner" onSubmit={(event) => void submit(event)}>
    <label>Nome do encontro<input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
    <label>Mês planejado<input type="month" required value={month} onChange={(event) => setMonth(event.target.value)} /></label>
    <CyclePicker />
    <fieldset><legend>Opções no horário de Fortaleza</legend>
      {slots.map((slot, index) => <div className="meeting-slot-field" key={index}>
        <label>Opção {index + 1}<input type="datetime-local" required value={slot}
          onChange={(event) => setSlots((values) => values.map((value, item) => item === index ? event.target.value : value))} /></label>
        {slots.length > 1 && <button type="button" className="icon-button" aria-label={`Remover opção ${index + 1}`}
          onClick={() => setSlots((values) => values.filter((_, item) => item !== index))}><Icon name="close" /></button>}
      </div>)}
      {slots.length < 12 && <button type="button" className="text-button" onClick={() => setSlots((values) => [...values, ""])}>Adicionar opção</button>}
    </fieldset>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary" disabled={busy}>{busy ? "Abrindo enquete…" : "Abrir enquete de disponibilidade"}</button>
  </form></Modal>;
}
export function MeetingsPage() {
  const { version, member } = useClub(),
    query = usePaged<Meeting>("/meetings", version);
  const [past, setPast] = useState(false);
  const [planner, setPlanner] = useState(false);
  const items = query.data
    .filter((m) => {
      if (m.phase === "completed" || m.phase === "historical" || m.phase === "cancelled") return past;
      if (m.phase === "postponed" || m.phase === "in_progress" || m.phase === "scheduled") return !past;
      return m.planning ? !past : past ? m.starts < Date.now() / 1000 : m.starts >= Date.now() / 1000;
    })
    .sort((a, b) => (past ? b.starts - a.starts : a.starts - b.starts));
  return (
    <>
      <div className="club-activity-actions"><h1>Encontros</h1>
        {member.role === "admin" && <button className="primary" onClick={() => setPlanner(true)}>Propor datas</button>}
      </div>
      <div className="tabs">
        <a href="#/calendario">Calendário</a>
        <a href="#/memorias">Galeria de memórias</a>
        <button aria-pressed={!past} onClick={() => setPast(false)}>
          Próximos encontros
        </button>
        <button aria-pressed={past} onClick={() => setPast(true)}>
          Nossa história
        </button>
      </div>
      <ErrorBox error={query.error} retry={query.retry} />
      {query.loading ? (
        <Loading />
      ) : (
        items.map((m) => <MeetingCard key={m.id} meeting={m} />)
      )}
      {!query.loading && !items.length && (
        <Empty icon="calendar">
          {past
            ? "Os encontros que vivermos ficarão guardados aqui."
            : "O próximo encontro ainda será marcado."}
        </Empty>
      )}
      {query.more && (
        <button
          className="secondary"
          onClick={query.next}
          disabled={query.busy}
        >
          Carregar mais encontros
        </button>
      )}
      {planner && <MeetingPlanner close={() => setPlanner(false)} />}
    </>
  );
}
function calendar(m: Meeting) {
  const escape = (s: string) =>
    s
      .replaceAll("\\", "\\\\")
      .replaceAll("\n", "\\n")
      .replaceAll(",", "\\,")
      .replaceAll(";", "\\;");
  const stamp = (s: number) =>
    new Date(s * 1000).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Clube dos Gamers//Encontros//PT-BR",
    "BEGIN:VEVENT",
    "UID:encontro-" + m.id + "@clubedosgamers.marioserafim.com.br",
    "DTSTAMP:" + stamp(Date.now() / 1000),
    "DTSTART:" + stamp(m.starts),
    "SUMMARY:" + escape(m.title),
    "LOCATION:" + escape(m.location + " — " + m.address),
    "DESCRIPTION:" + escape(m.description),
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const url = URL.createObjectURL(
    new Blob([ics], { type: "text/calendar;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "clube-dos-gamers-encontro.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function MeetingPage({ id, showAvailability = false }: { id: string; showAvailability?: boolean }) {
  const { version, member, notify, compose, peopleById } = useClub(),
    query = useQuery<MeetingFull>("/meetings/" + id, version);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [remove, setRemove] = useState<number | null>(null),
    [availabilityOpen, setAvailabilityOpen] = useState(showAvailability),
    [confirmOpen, setConfirmOpen] = useState(false),
    [contribute, setContribute] = useState(false);
  const connection = useMeetingSync(query.data);
  if (query.loading && !query.data) return <Loading />;
  if (query.error && !query.data) return <ErrorBox error={query.error} retry={query.retry} />;
  const m = query.data!,
    myAttendance = m.attendance.find((a) => a.member === member.id),
    mine = myAttendance?.status,
    planning = Boolean(m.planning),
    live = m.phase === "in_progress",
    slots = Array.from(new Map(m.slots.map((s) => [s.id, s])).values());
  const available = new Map(slots.map((slot) => [slot.id, m.slots.filter((item) => item.id === slot.id && item.member).length]));
  const maxAvailability = Math.max(0, ...available.values());
  async function change(path: string, method: string, data?: unknown) {
    setBusy(true);
    setError("");
    try {
      await api(path, method, data);
      invalidateQueries("/meetings/" + id, "/meetings", "/club/month", "/calendar", "/cycles/open");
      notify("Resposta atualizada");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const lobby = ["scheduled","in_progress","completed"].includes(m.phase ?? "") && <>
    <div className="meeting-connection" role="status">{connection.status}{connection.last && " · " + meetingDate(connection.last / 1000)}</div>
    <Lobby key={m.id} meeting={m}
      reception={live && member.role === "admin" ? <Scan key={m.id} meeting={m.id} contributions={m.contributions} done={() => {
        refreshMeeting(m);
        invalidateQueries("/admin/absences", "/admin/meetings/" + m.id + "/absences");
        notify("Encontro atualizado");
      }} /> : undefined}
      operations={live && member.role === "admin" ? <MeetingAdministration meeting={m}/> : undefined}/>
  </>;
  return (
    <>
      <a className="back" href="#/clube">
        ← Central do clube
      </a>
      {live && lobby}
      <section className="card">
        <div className="row">
          {!planning && <DateBadge starts={m.starts} />}
          <div>
            <small className="eyebrow">{planning ? "ENQUETE DE DISPONIBILIDADE · " + m.planning_month : "ENCONTRO DO CLUBE"}</small>
            <h1>{m.title}</h1>
          </div>
        </div>
        {m.cycle && <a href={"#/ciclo/" + m.cycle}>Ver ciclo do encontro</a>}
        {m.phase && <p className="muted">{live ? m.scorePublished ? "Revelação do resultado" : m.scoreRevision ? "Debate e Final Score" : m.attendance.some(a => a.verified) ? "Encontro em andamento" : "Recepção e check-in" : meetingLabels[m.phase]}</p>}
        {!planning && <p><Icon name="clock" /> {meetingDate(m.starts)}</p>}
        {!planning && !live && <><h3>{m.location}</h3><p>{m.address}</p></>}
        {!planning && !live && m.maps && (
          <a
            className="button secondary"
            href={m.maps}
            target="_blank"
            rel="noreferrer"
          >
            Como chegar <Icon name="arrow" />
          </a>
        )}
        {!planning && !live && <p className="prose">{m.description}</p>}
        {!planning && m.phase !== "completed" && m.phase !== "cancelled" && m.phase !== "historical" && <button className="text-button" onClick={() => calendar(m)}>
          <Icon name="calendar" /> Adicionar ao calendário
        </button>}
        {slots.length > 0 && ["planning","scheduled","in_progress"].includes(m.phase ?? "") && <div className="club-activity-actions">
          <button className={planning ? "primary" : "secondary"} onClick={() => { setError(""); setAvailabilityOpen(true); }}>
            {planning ? "Registrar disponibilidade" : "Ver opções de horário"}
          </button>
          {planning && member.role === "admin" && <button className="secondary" onClick={() => setConfirmOpen(true)}>Confirmar encontro</button>}
        </div>}
        {!planning && (m.phase === "scheduled" || live) && <details open={!live}><summary>{mine ? "Sua intenção: " + intentionLabels[mine] : "Confirmar intenção de comparecer"}</summary><hr />
        <h2>Podemos contar com você?</h2>
        <p className="muted">Sua resposta informa a intenção de comparecer. A presença é validada durante o encontro.</p>
        <div className="choices">
          {[
            ["yes", "Vou"],
            ["maybe", "Talvez"],
            ["no", "Não vou"],
          ].map(([v, n]) => (
            <button
              key={v}
              disabled={busy}
              className={mine === v ? "confirmed" : "secondary"}
              aria-pressed={mine === v}
              onClick={() =>
                change("/meetings/" + id + "/attendance", "PUT", { status: v })
              }
            >
              {n}
            </button>
          ))}
        </div></details>}
        {live && <details><summary>Local e informações do encontro</summary><h3>{m.location}</h3><p>{m.address}</p><p>{m.description}</p>{m.maps && <a href={m.maps} target="_blank" rel="noreferrer">Como chegar</a>}</details>}
        {!availabilityOpen && <ErrorBox error={error} />}
      </section>
      {!live && lobby}
      {!live && member.role === "admin" && <MeetingAdministration meeting={m} />}
      {!planning && <section className="card">
        <h2>Quem vem</h2>
        {m.attendance.length ? (
          m.attendance.map((a) => (
            <div className="list-row" key={a.member}>
              <a href={"#/perfil/" + a.member} className="row">
                <Avatar person={peopleById.get(a.member)} />
                {peopleById.get(a.member)?.name ?? "Integrante"}
              </a>
              {a.status && <span className="badge">Intenção: {intentionLabels[a.status]}</span>}
              {!!a.verified && <small>Presença validada{a.mode && (a.mode === "player" ? " · Jogador" : " · Ouvinte")}</small>}
            </div>
          ))
        ) : (
          <p className="muted">Seja a primeira pessoa a confirmar.</p>
        )}
      </section>}
      {availabilityOpen && slots.length > 0 && ["planning","scheduled","in_progress"].includes(m.phase ?? "") && (
        <Modal title="Sua disponibilidade" close={() => { setAvailabilityOpen(false); setError(""); }} className="club-dialog">
          <p className="muted">
            Marque todos os horários em que pode participar.
          </p>
          {slots.map((s) => {
            const chosen = m.slots.some(
              (a) => a.id === s.id && a.member === member.id,
            );
            const count = available.get(s.id) ?? 0;
            return <div className="availability-option" key={s.id}>
              <button className={"availability " + (chosen ? "confirmed" : "secondary")}
                disabled={busy} aria-pressed={chosen}
                onClick={() => change("/slots/" + s.id + "/availability", chosen ? "DELETE" : "PUT")}>
                <span>{meetingDate(s.starts)}</span>
                <span>{count} disponíveis{count > 0 && count === maxAvailability ? " · maior disponibilidade" : ""}</span>
              </button>
            </div>;
          })}
          <ErrorBox error={error} />
        </Modal>
      )}
      {!planning && <section className="card">
        <h2>O que cada um leva</h2>
        {m.contributions.map((c) => (
          <div className="list-row" key={c.id}>
            <div>
              <strong>{c.item}</strong>
              <small>
                {peopleById.get(c.member)?.name ?? "Integrante"}
              </small>
            </div>
            {!!c.validated && <small>Validada</small>}
            {!c.validated && m.phase==="in_progress" && member.role==="admin" && m.attendance.some(a => a.member === c.member && a.verified) && <button className="secondary"
              onClick={()=>change("/admin/contributions/"+c.id+"/validate","PUT",{})}>Validar contribuição</button>}
            {!c.validated && (m.phase === "scheduled" || m.phase === "in_progress") && (c.member === member.id || member.role === "admin") && (
              <button
                className="icon-button"
                aria-label={"Remover contribuição " + c.item}
                onClick={() => setRemove(c.id)}
              >
                <Icon name="close" />
              </button>
            )}
          </div>
        ))}
        {(m.phase === "scheduled" || m.phase === "in_progress") && <button className="secondary" onClick={() => setContribute(true)}>Adicionar contribuição</button>}
        {contribute && <Modal title="O que você vai levar?" close={() => setContribute(false)} className="club-dialog"><ActionForm
          label="Vou levar"
          done={() => {
            invalidateQueries("/meetings/" + id);
            notify("Contribuição adicionada");
            setContribute(false);
          }}
          submit={(d) =>
            api("/meetings/" + id + "/contributions", "POST", {
              item: d.get("item"),
            })
          }
        >
          <Field
            label="Sua contribuição"
            name="item"
            placeholder="Um lanche, um controle extra…"
            required
            maxLength={120}
          />
        </ActionForm></Modal>}
      </section>}
      <div className="row between">
        <h2>Álbum e conversas</h2>
        <button className="secondary" onClick={() => compose(Number(id))}>
          <Icon name="photo" /> Adicionar
        </button>
      </div>
      <Feed filter={"meeting=" + id} />
      {confirmOpen && planning && member.role === "admin" && <Modal title="Confirmar encontro" close={() => setConfirmOpen(false)} className="club-dialog">
        <ActionForm label="Confirmar encontro" done={() => {
          setConfirmOpen(false); invalidateQueries("/meetings/" + id, "/meetings", "/club/month", "/calendar", "/cycles/open"); notify("Encontro confirmado");
        }} submit={(data) => api("/meetings/" + id, "PATCH", {
          title: String(data.get("title")), starts: Number(data.get("starts")),
          location: data.get("location"), address: data.get("address"),
          maps: String(data.get("maps") ?? "") || null, description: data.get("description"),
          cycle: Number(data.get("cycle")) || undefined,
        })}>
          <CyclePicker selected={m.cycle} />
          <label>Data e horário<select name="starts" required defaultValue="">
            <option value="">Escolher uma opção</option>
            {slots.map((slot) => <option key={slot.id} value={slot.starts}>{meetingDate(slot.starts)} · {available.get(slot.id) ?? 0} disponíveis</option>)}
          </select></label>
          <Field label="Nome do encontro" name="title" defaultValue={m.title} required maxLength={120} />
          <Field label="Local" name="location" required maxLength={120} />
          <Field label="Endereço" name="address" required maxLength={120} />
          <Field label="Link do mapa (opcional)" name="maps" type="url" maxLength={1500} />
          <TextArea label="Descrição" name="description" />
        </ActionForm>
      </Modal>}
      {remove && (
        <Modal title="Remover contribuição?" close={() => setRemove(null)}>
          <ActionForm
            label="Remover"
            done={() => {
              setRemove(null);
              invalidateQueries("/meetings/" + id);
            }}
            submit={() => api("/contributions/" + remove, "DELETE")}
          />
        </Modal>
      )}
    </>
  );
}
