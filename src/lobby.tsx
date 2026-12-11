import { useEffect, useId, useState } from "react";
import { api, invalidateQueries, useQuery, type MeetingFull } from "./api";
import { useClub } from "./context";
import { ErrorBox, Loading } from "./ui";
import { categories, RecordView, Verdict, type Result } from "./verdict";

type Person = {
  member: string;
  name: string;
  player: number;
  state: "waiting" | "draft" | "done" | "waived" | null;
  marks: string | null;
};
type Room = {
  title: string;
  cover?: string;
  month: string;
  revision: number | null;
  turn: string | null;
  people: Person[];
  phase: string;
  cyclePhase: string;
  closed_at: number | null;
  result: Result | null;
};
const pending = (p: Person) => p.player && (p.state === "waiting" || p.state === "draft");
const labels = {
  waiting: "Aguardando",
  draft: "Rascunho salvo",
  done: "Avaliação concluída",
  waived: "Renúncia confirmada",
};

export function Lobby({ meeting: m }: { meeting: MeetingFull }) {
  const { member, notify } = useClub();
  const admin = member.role === "admin",
    present = m.attendance.some((a) => a.member === member.id && a.verified);
  const key = "/meetings/" + m.id,
    path = key + "/lobby";
  const q = useQuery<Room>(admin || present ? path : null);
  const [order, setOrder] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const room = q.data;
  const published = Boolean(room?.result);
  useEffect(() => {
    if (present) {
      invalidateQueries("/members/" + member.id + "/progress-summary", "/progression", "/progression/xp");
    }
  }, [present, published, member.id]);
  function refresh() {
    invalidateQueries(
      key,
      path,
      "/verdicts/" + m.id,
      "/cycles/" + m.cycle,
      "/club/month",
      "/cycles/open",
      "/hall",
      "/official/",
    );
  }
  useEffect(() => {
    if (m.phase === "completed" && (room?.result || !m.scoreRevision || (!present && !admin))) return;
    const sync = () => {
      if (!document.hidden && navigator.onLine) invalidateQueries(key, path);
    };
    // Shared quotas have not been verified for remote environments.
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
    const timer =
      local && !m.scorePublished && !room?.result && !q.error && !busy
        ? window.setInterval(() => {
            if (!document.hidden && navigator.onLine) invalidateQueries(present || admin ? path : key);
          }, 12000)
        : undefined;
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [key, path, room?.result, m.phase, m.scorePublished, m.scoreRevision, present, admin, q.error, busy]);
  useEffect(() => {
    if (room && (room.phase !== m.phase || Boolean(room.result) !== Boolean(m.scorePublished)))
      invalidateQueries(key);
  }, [room?.phase, room?.result?.score, m.phase, m.scorePublished, key]);
  if (!admin && !present)
    return m.phase === "completed" || m.scorePublished ? (
      <RecordView meeting={m.id} />
    ) : (
      <section className="card">
        <h2>Player Lobby</h2>
        <p>Apresente sua carteirinha à administração.</p>
        <button className="secondary" onClick={refresh}>
          Consultar check-in
        </button>
      </section>
    );
  if (!room) return q.error ? <ErrorBox error={q.error} retry={refresh} /> : <Loading />;
  const me = room.people.find((p) => p.member === member.id);
  const players = room.people
    .filter((p) => p.player)
    .sort((a, b) =>
      room.revision ? 0 : (order.indexOf(a.member) + 1 || Infinity) - (order.indexOf(b.member) + 1 || Infinity),
    );
  const waiting = players.filter(pending);
  const current = waiting.find((p) => p.member === room.turn);
  const grace = !!room.closed_at;
  async function act(input: Record<string, unknown>, target = path) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(target, "PUT", input);
      notify("Registro confirmado");
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const send = (action: string, extra = {}) => act({ action, revision: room.revision, ...extra });
  return (
    <section className="card player-lobby">
      <small className="eyebrow">
        {m.title} · {room.month}
      </small>
      <h2>Player Lobby</h2>
      <p>
        {room.title} · {present ? "Presença validada" : "Administração"}
      </p>
      <h3 aria-live="polite">
        {grace && room.result
          ? "Encontro encerrado"
          : room.result
            ? "Resultado revelado"
            : room.revision
              ? "Veredito em andamento"
              : "Aguardando veredito"}
      </h3>
      <button className="secondary" onClick={refresh} disabled={busy}>
        Atualizar sala
      </button>
      <ErrorBox error={error || q.error} retry={refresh} />
      {grace && !!room.revision && !room.result && (
        <p>
          Etapa presencial encerrada. Conclua até{" "}
          {new Date((room.closed_at! + 86400) * 1000).toLocaleString("pt-BR")}. Avaliações incompletas ficarão de
          fora.
        </p>
      )}
      {!!room.revision && !room.result && <div className="score-turn" role="status">
        <strong>{grace ? "Avaliação individual" : current ? current === me ? "É a sua vez" : "Vez de " + current.name : "Turno concluído"}</strong>
        <span>{players.length - waiting.length} de {players.length} avaliações resolvidas</span>
        {!!players.length && <progress max={players.length} value={players.length - waiting.length} aria-label="Avaliações resolvidas" />}
      </div>}
      <h3>Jogadores · {players.length}</h3>
      {players.map((p, i) => (
        <div className="list-row" key={p.member}>
          <span>
            {i + 1}. {p.name}
            <small>{current === p && !grace ? "Em seu turno" : labels[p.state!]}</small>
          </span>
          {admin && !room.revision && i > 0 && (
            <button
              className="secondary"
              aria-label={"Subir " + p.name}
              onClick={() => {
                const ids = players.map((p) => p.member);
                ids.splice(i - 1, 0, ...ids.splice(i, 1));
                setOrder(ids);
              }}
            >
              ↑
            </button>
          )}
        </div>
      ))}
      <p>
        Ouvintes ·{" "}
        {room.people
          .filter((p) => !p.player)
          .map((p) => p.name)
          .join(", ") || "Nenhum"}
      </p>
      {!room.result && admin && !room.revision && (!grace || room.cyclePhase === "verdict") && (
        <button
          className="primary"
          disabled={busy}
          onClick={() => act({ action: "start", order: players.map((p) => p.member) })}
        >
          Iniciar Final Score
        </button>
      )}
      {admin && room.revision && !room.result && !current && !grace && waiting.length > 0 && (
        <button className="primary" disabled={busy} onClick={() => send("next", { member: waiting[0].member })}>
          Próximo turno · {waiting[0].name}
        </button>
      )}
      {!!room.revision &&
        !room.result &&
        !!me?.player &&
        me.state !== "waived" &&
        (me === current || grace || me.state === "done") && (
          <Ballot key={me.member + me.marks + me.state} person={me} busy={busy} send={send} />
        )}
      {admin && !!room.revision && !room.result && !waiting.length && (
        <button className="primary" disabled={busy} onClick={() => send("reveal")}>
          Revelar resultado
        </button>
      )}
      {room.result && <Verdict game={room} result={room.result} />}
      {admin && room.cyclePhase === "awaiting_close" && (
        <button
          className="primary"
          disabled={busy}
          onClick={() => {
            if (confirm("Encerrar definitivamente este ciclo?"))
              void act(
                { phase: "closed", reason: "Resultado publicado e encontro encerrado" },
                "/admin/cycles/" + m.cycle + "/phase",
              );
          }}
        >
          Encerrar ciclo
        </button>
      )}
    </section>
  );
}

function Ballot({
  person,
  busy,
  send,
}: {
  person: Person;
  busy: boolean;
  send: (action: string, extra: object) => void;
}) {
  const [marks, setMarks] = useState<(number | null)[]>(() =>
    person.marks ? JSON.parse(person.marks) : Array(5).fill(null),
  );
  const done = person.state === "done";
  const scaleId = useId();
  const setMark = (index: number, value: number) => setMarks(previous => previous.map((mark, key) => key === index ? value : mark));
  return (
    <fieldset disabled={busy}>
      <legend>Final Score · suas notas</legend>
      {categories.map((label, i) => {
        const mark = marks[i];
        const id = scaleId + i;
        return <div className="score-scale" key={label}>
          <label htmlFor={id}>{label}</label>
          <output className="score-mark" htmlFor={id}>{mark ?? "—"}</output>
          <small aria-hidden="true">0</small>
          <input id={id} type="range" min={0} max={10} step={1} value={mark ?? 0}
            aria-valuetext={mark === null ? "Sem nota" : mark + " de 10"}
            onChange={event => setMark(i, Number(event.currentTarget.value))}
            onClick={event => { if (mark === null) setMark(i, Number(event.currentTarget.value)); }}
            onKeyDown={event => {
              if (mark !== null || !["Home", "End", " ", "ArrowLeft", "ArrowDown"].includes(event.key)) return;
              event.preventDefault();
              setMark(i, event.key === "End" ? 10 : 0);
            }}
          />
          <small aria-hidden="true">10</small>
        </div>;
      })}
      {person.state === "draft" && <p className="score-status" role="status">Rascunho salvo</p>}
      {done && <p className="score-status" role="status">Cinco notas confirmadas</p>}
      <div className="club-activity-actions">
        {!done && (
          <button className="secondary" onClick={() => send("draft", { marks })}>
            Salvar rascunho
          </button>
        )}
        <button className="primary" disabled={marks.includes(null)} onClick={() => send("done", { marks })}>
          {done ? "Atualizar notas" : "Concluir avaliação"}
        </button>
        {!done && (
          <button
            className="text-button"
            onClick={() => {
              if (confirm("Renunciar definitivamente à avaliação deste encontro?"))
                send("waive", { confirmed: true });
            }}
          >
            Renunciar à avaliação
          </button>
        )}
      </div>
    </fieldset>
  );
}
