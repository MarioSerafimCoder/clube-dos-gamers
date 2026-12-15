import { useState } from "react";
import { calendarIcs, calendarLabels, type CalendarItem, type CalendarMonth } from "../shared/calendar";
import { api, invalidateQueries, useQuery } from "./api";
import { useClub } from "./context";
import { ActionForm, Empty, ErrorBox, Field, Loading, Modal, TextArea } from "./ui";

const localYearMonth = (date: Date) => [date.getFullYear(), date.getMonth() + 1] as const;
const clubClock = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Fortaleza", day: "numeric" });
const eventDay = (item: CalendarItem) => item.allDay ? Number(item.allDay.slice(-2)) : Number(clubClock.format(new Date(item.starts * 1000)));
function dateInput(time: number) {
  const date = new Date(time);
  return new Date(time - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function downloadIcs(item: CalendarItem) {
  const url = URL.createObjectURL(new Blob([calendarIcs(item)], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = "clube-dos-gamers-" + item.id + ".ics";
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export default function CalendarPage() {
  const { member, notify } = useClub();
  const [range, setRange] = useState(() => localYearMonth(new Date()));
  const [view, setView] = useState<"month" | "agenda" | "next">("month");
  const [filter, setFilter] = useState<CalendarItem["kind"] | "">("");
  const [selected, setSelected] = useState<number>();
  const [edit, setEdit] = useState(false);
  const [remove, setRemove] = useState<CalendarItem>();
  const [year, month] = range;
  const query = useQuery<CalendarMonth>("/calendar?year=" + year + "&month=" + month);
  const truncated = query.data?.truncated;
  const limited = truncated && [truncated.timed && "eventos com horário", truncated.birthdays && "aniversários de integrantes",
    truncated.releases && "aniversários de jogos"].filter(Boolean);
  const pref = useQuery<{ birthday: boolean }>("/calendar/preferences");
  const [error, setError] = useState("");
  const current = new Date();
  const date = new Date(year, month - 1, 1);
  const days = new Date(year, month, 0).getDate();
  const monthLabel = date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const items = (query.data?.items ?? []).filter((item) => (!filter || item.kind === filter));
  const shown = items.filter((item) => (selected === undefined || view !== "month" || eventDay(item) === selected) &&
    (view !== "next" || item.starts >= Date.now() / 1000 || item.allDay === current.getFullYear() + "-" +
      String(current.getMonth() + 1).padStart(2, "0") + "-" + String(current.getDate()).padStart(2, "0")));
  const slide = (delta: number) => { setRange(localYearMonth(new Date(year, month - 1 + delta, 1))); setSelected(undefined); };

  return <>
    <h1>Calendário gamer</h1>
    <div className="tabs">
      <button aria-pressed={view === "month"} onClick={() => setView("month")}>Mês</button>
      <button aria-pressed={view === "agenda"} onClick={() => setView("agenda")}>Agenda</button>
      <button aria-pressed={view === "next"} onClick={() => setView("next")}>Próximos</button>
    </div>
    <section className="card">
      <div className="row between journal-actions">
        <button className="secondary" aria-label="Mês anterior" onClick={() => slide(-1)}>←</button>
        <h2>{monthLabel}</h2>
        <button className="secondary" aria-label="Mês seguinte" onClick={() => slide(1)}>→</button>
      </div>
      <label>Tipo de evento
        <select value={filter} onChange={(event) => setFilter(event.currentTarget.value as typeof filter)}>
          <option value="">Todos</option>
          {Object.entries(calendarLabels).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
      </label>
      {view === "month" && <div className="calendar-grid">
        {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((day) => <small key={day}>{day}</small>)}
        {Array.from({ length: date.getDay() }, (_, index) => <span key={"empty-" + index} />)}
        {Array.from({ length: days }, (_, index) => {
          const day = index + 1;
          const count = items.filter((item) => eventDay(item) === day).length;
          return <button key={day} type="button" className="calendar-day" aria-pressed={selected === day}
            aria-label={day + (count ? " · " + count + " eventos" : "")}
            onClick={() => setSelected(selected === day ? undefined : day)}>
            {day}{count > 0 && <span aria-hidden="true">•</span>}
          </button>;
        })}
      </div>}
      {member.role === "admin" && <button className="secondary" onClick={() => setEdit(true)}>Criar evento especial</button>}
    </section>
    <ErrorBox error={error || query.error || pref.error} retry={query.retry} />
    {query.loading && <Loading />}
    {!!limited?.length && <p role="status">Limite mensal atingido. A lista de {limited.join(", ")} é parcial.</p>}
    {!query.loading && !shown.length && <Empty icon="calendar">Sem eventos para este período e filtro.</Empty>}
    {shown.map((item) => <article className="card" key={item.id}>
      <small>{calendarLabels[item.kind]} · {item.allDay ? item.allDay.split("-").reverse().join("/") : new Date(item.starts * 1000).toLocaleString("pt-BR")}</small>
      <h3>{item.href ? <a href={item.href}>{item.title}</a> : item.title}</h3>
      {item.note && <p className="prose">{item.note}</p>}
      <div className="row journal-actions">
        <button className="text-button" onClick={() => downloadIcs(item)}>Adicionar ao meu calendário</button>
        {item.kind === "special" && member.role === "admin" && <button className="text-button" onClick={() => setRemove(item)}>Excluir evento</button>}
      </div>
    </article>)}
    {pref.data && <section className="card">
      <label className="check"><input type="checkbox" checked={pref.data.birthday} disabled={pref.loading} onChange={(event) => {
        void api("/calendar/preferences", "PUT", { birthday: event.currentTarget.checked }).then(() => {
          setError(""); invalidateQueries("/calendar", "/calendar/preferences");
        }).catch((reason) => setError(reason.message));
      }} /> Mostrar meu aniversário no calendário do clube</label>
    </section>}
    {edit && <Modal title="Novo evento especial" close={() => setEdit(false)}>
      <ActionForm label="Salvar evento" submit={async (data) => {
        const time = (key: string) => Math.floor(new Date(String(data.get(key))).getTime() / 1000);
        await api("/admin/calendar", "POST", { title: data.get("title"), starts: time("starts"), ends: time("ends"), note: data.get("note") });
        setRange(localYearMonth(new Date(time("starts") * 1000))); setSelected(undefined);
      }} done={() => { setEdit(false); invalidateQueries("/calendar"); notify("Evento criado"); }}>
        <Field name="title" label="Título" maxLength={100} required />
        <Field name="starts" label="Início" type="datetime-local" defaultValue={dateInput(Date.now())} required />
        <Field name="ends" label="Fim" type="datetime-local" defaultValue={dateInput(Date.now() + 3600000)} required />
        <TextArea name="note" label="Nota" />
      </ActionForm>
    </Modal>}
    {remove && <Modal title="Excluir evento especial?" close={() => setRemove(undefined)}>
      <ActionForm label="Excluir evento" submit={() => api("/admin/calendar/" + remove.id.slice(6), "DELETE")}
        done={() => { setRemove(undefined); invalidateQueries("/calendar"); notify("Evento excluído"); }} />
    </Modal>}
  </>;
}
