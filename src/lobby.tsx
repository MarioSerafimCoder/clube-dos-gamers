import { useEffect, useId, useState, type ReactNode } from "react";
import { ApiError, api, invalidateQueries, meetingDate, useQuery, type MeetingFull } from "./api";
import { useClub } from "./context";
import { Avatar, ErrorBox, Icon, Loading } from "./ui";
import { categories, RecordView, Verdict, type Result } from "./verdict";
import { refreshMeeting } from "./meeting-sync";
import { CredentialQR } from "./credential-qr";
import { onPrivateReset } from "./private-session";
import "./meeting-table.css";

onPrivateReset(previous => {
  if (!previous) return;
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith("cdg-score:" + previous + ":")) sessionStorage.removeItem(key);
  } catch { /* Optional storage. */ }
});

type Person = {
  member: string;
  name: string;
  player: number;
  state: "waiting" | "draft" | "done" | "waived" | null;
  marks: string | null;
  comment?: string | null;
};
type Room = {
  title: string;
  cover?: string;
  month: string;
  revision: number | null;
  turn: string | null;
  startedTurn: string | null;
  turnBlocked: number;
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

export function Lobby({ meeting: m, reception, operations }: { meeting: MeetingFull; reception?: ReactNode; operations?: ReactNode }) {
  const { member, notify } = useClub();
  const admin = member.role === "admin",
    present = m.attendance.some((a) => a.member === member.id && a.verified);
  const key = "/meetings/" + m.id,
    path = key + "/lobby";
  const q = useQuery<Room>(m.cycle && m.phase !== "scheduled" && (admin || present) ? path : null);
  const [order, setOrder] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [awaiting, setAwaiting] = useState<{ revision: number | null }>();
  const room = q.data;
  const updating = !!awaiting && awaiting.revision === room?.revision;
  const published = Boolean(room?.result);
  useEffect(() => { if (awaiting && !updating) setAwaiting(undefined); }, [awaiting, updating]);
  useEffect(() => {
    if (present) {
      invalidateQueries("/members/" + member.id + "/progress-summary", "/progression", "/progression/xp");
    }
  }, [present, published, member.id]);
  useEffect(() => {
    if (published || room?.people.find(p => p.member === member.id)?.state === "waived") {
      try { sessionStorage.removeItem("cdg-score:" + member.id + ":" + m.id); } catch { /* Optional storage. */ }
    }
  }, [published, room?.people, member.id, m.id]);
  function refresh() {
    refreshMeeting(m);
  }
  if (!m.cycle || m.phase === "scheduled" || (!admin && !present)) {
    return <section className="card player-lobby">
      <h2 className="lobby-title"><Icon name="game" /> Player Lobby</h2>
      <small className="eyebrow">{m.title}</small>
      {present && <p className="score-status">Presença validada</p>}
      {!present && m.phase !== "completed" && !admin && <>
        <p className="score-status">{m.phase === "scheduled" ? "Encontro confirmado" : "Check-in pendente"}</p>
        <p>{m.phase === "scheduled" ? "A recepção começa quando o encontro for iniciado." : "Apresente sua carteirinha à administração."}</p>
        <CredentialQR name={member.name ?? "Integrante"} />
      </>}
      {reception}
      <button className="secondary" onClick={refresh}>{present || admin ? "Atualizar sala" : "Consultar check-in"}</button>
      <MeetingTable meeting={m} />
      {operations}
      {!!m.scorePublished && <RecordView meeting={m.id} />}
    </section>;
  }
  if (!room) return q.error ? <section className="card player-lobby">
    <h2 className="lobby-title"><Icon name="game" /> Player Lobby</h2>
    {present && <p className="score-status">Presença validada</p>}
    {reception}
    <ErrorBox error={q.error} retry={refresh} />{operations}
  </section> : <Loading />;
  const me = room.people.find((p) => p.member === member.id);
  const players = room.people
    .filter((p) => p.player)
    .sort((a, b) =>
      room.revision ? 0 : (order.indexOf(a.member) + 1 || Infinity) - (order.indexOf(b.member) + 1 || Infinity),
    );
  const waiting = players.filter(pending);
  const current = waiting.find((p) => p.member === room.turn);
  const next = waiting.find(p => p.member !== current?.member);
  const availableTurn = current ?? next;
  const grace = !!room.closed_at;
  const expired = grace && room.closed_at! + 86_400 <= Date.now() / 1000;
  const canVote = !!room.revision && !room.result && !expired && !!me?.player && me.state !== "waived" &&
    (grace || me.state === "done" || (me === current && room.startedTurn === me.member && !room.turnBlocked));
  const table = <MeetingTable meeting={m} players={room.people} turn={grace || !room.revision ? null : availableTurn?.member}
    started={!room.turnBlocked && room.startedTurn === current?.member} />;
  async function act(input: Record<string, unknown>, target = path) {
    if (busy || updating) return;
    setBusy(true);
    setError("");
    try {
      await api(target, "PUT", input);
      if (target === path) setAwaiting({revision:room?.revision ?? null});
      notify("Registro confirmado");
      refresh();
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof ApiError && e.status === 409) refresh();
    } finally {
      setBusy(false);
    }
  }
  const send = (action: string, extra = {}) => act({ action, revision: room.revision, ...extra });
  return (
    <section className="card player-lobby">
      <h2 className="lobby-title"><Icon name="game" /> Player Lobby</h2>
      <small className="eyebrow">{m.title} · {room.month}</small>
      <p>{room.title}{admin && !present ? " · Administração" : ""}</p>
      {present && <p className="score-status">
        Presença validada{me ? me.player ? " · Jogador" : " · Ouvinte" : ""}
      </p>}
      <h3 aria-live="polite">
        {grace && room.result
          ? "Encontro encerrado"
          : room.result
            ? "Resultado revelado"
            : room.revision
              ? "Veredito em andamento"
              : "Aguardando veredito"}
      </h3>
      {grace && !!room.revision && !room.result && (
        expired ? <p>Prazo encerrado. Aguardando a publicação do resultado.</p> : <p>
          Etapa presencial encerrada. Conclua até{" "}
          {meetingDate(room.closed_at! + 86400)}. Avaliações incompletas ficarão de
          fora.
        </p>
      )}
      {!!room.revision && !room.result && <div className="score-turn" role="status">
        <strong>{grace ? "Avaliação individual" : availableTurn ? availableTurn === me ? "É a sua vez" : "Vez de " + availableTurn.name : "Turno concluído"}</strong>
        <span>{players.length - waiting.length} de {players.length} avaliações resolvidas</span>
        {!grace && current && <span>{room.turnBlocked ? "Turno bloqueado pela administração" : room.startedTurn === current.member ? "Debate em andamento" : "Aguardando início do turno"}{next && " · Próximo: " + next.name}</span>}
        {!!players.length && <progress max={players.length} value={players.length - waiting.length} aria-label="Avaliações resolvidas" />}
      </div>}
      {!!room.revision && !room.result && !expired && me?.player && me.state !== "waived" &&
        !grace && me === availableTurn && !room.turnBlocked && room.startedTurn !== me.member &&
          <button className="primary lobby-start-turn" disabled={busy || updating} onClick={() => send("start_turn")}>Iniciar turno</button>}
      {reception}
      <ErrorBox error={error || q.error} retry={refresh} />
      {canVote && me && <Ballot key={m.id + ":" + me.member} meeting={m.id} person={me} busy={busy || updating} send={send} />}
      <button className="secondary" onClick={refresh} disabled={busy}>
        Atualizar sala
      </button>
      {table}
      {!room.revision && operations}
      {admin && current && !grace && !room.result && <details className="turn-admin">
        <summary>Conduzir turno</summary>
        <div className="club-activity-actions">
          <button className="secondary" disabled={busy || updating} onClick={() => {
            const reason = prompt(room.turnBlocked ? "Motivo da liberação" : "Motivo do bloqueio");
            if (reason?.trim()) send(room.turnBlocked ? "release_turn" : "block_turn", {reason});
          }}>{room.turnBlocked ? "Liberar turno" : "Bloquear turno"}</button>
          <button className="secondary" disabled={busy || updating} onClick={() => {
            const reason = prompt("Motivo da interrupção do turno");
            if (reason?.trim()) send("interrupt_turn", {reason});
          }}>Interromper turno</button>
        </div>
      </details>}
      {admin && room.revision && !room.result && !current && !grace && waiting.length > 0 && (
        <button className="primary" disabled={busy || updating} onClick={() => send("next", { member: waiting[0].member })}>
          Próximo turno · {waiting[0].name}
        </button>
      )}
      {admin && !!room.revision && !room.result && (!waiting.length || expired) && (
        <button className="primary" disabled={busy || updating} onClick={() => send("reveal")}>
          Revelar resultado
        </button>
      )}
      <h3>Jogadores · {players.length}</h3>
      {players.map((p, i) => (
        <div className="list-row" key={p.member}>
          <span>
            {i + 1}. {p.name}
            <small>{current === p && !grace ? room.turnBlocked ? "Turno bloqueado" : room.startedTurn === p.member ? "Em seu turno" : "Aguardando início" : labels[p.state!]}</small>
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
          disabled={busy || updating}
          onClick={() => act({ action: "start", order: players.map((p) => p.member) })}
        >
          Iniciar Final Score
        </button>
      )}
      {room.result && <Verdict game={room} result={room.result} />}
      {!!room.revision && operations}
      {admin && room.cyclePhase === "awaiting_close" && (
        <button
          className="primary"
          disabled={busy || updating}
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
  meeting,
  person,
  busy,
  send,
}: {
  meeting: number;
  person: Person;
  busy: boolean;
  send: (action: string, extra: object) => void;
}) {
  const storageKey = "cdg-score:" + person.member + ":" + meeting;
  const saved = person.marks ?? "[null,null,null,null,null]";
  const remote = { marks: JSON.parse(saved) as (number | null)[], comment: person.comment ?? "" };
  const snapshot = JSON.stringify(remote);
  type LocalDraft = { base: string; marks: (number | null)[]; comment: string; pending?: "draft" | "done" };
  const [edits, setEdits] = useState<LocalDraft | undefined>(() => {
    try {
      const value = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as LocalDraft | null;
      if (value && typeof value.base === "string" && typeof value.comment === "string" &&
        Array.isArray(value.marks) && value.marks.length === 5 &&
        value.marks.every(n => n === null || Number.isInteger(n) && n >= 0 && n <= 10)) return value;
    } catch { /* Storage is optional. */ }
    return undefined;
  });
  const marks = edits?.marks ?? remote.marks;
  const comment = edits?.comment ?? remote.comment;
  const matches = edits && JSON.stringify({marks, comment}) === snapshot && (!edits.pending || person.state === edits.pending);
  const conflict = edits && edits.base !== snapshot && !matches;
  function store(value: LocalDraft | undefined) {
    setEdits(value);
    try {
      if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
      else sessionStorage.removeItem(storageKey);
    } catch { /* Keep the in-memory draft. */ }
  }
  useEffect(() => {
    if (matches) store(undefined);
  }, [matches, snapshot]);
  const done = person.state === "done";
  const scaleId = useId();
  const setMark = (index: number, value: number) => {
    store({ base: edits?.base ?? snapshot, comment, marks: marks.map((mark, key) => key === index ? value : mark) });
  };
  const submit = (action: "draft" | "done") => {
    store({ base: edits?.base ?? snapshot, marks, comment:comment.trim(), pending: action });
    send(action, { marks, comment:comment.trim() });
  };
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
      <label>Comentário do turno (opcional)<textarea maxLength={1000} rows={3} value={comment} onChange={event => store({base:edits?.base ?? snapshot,marks,comment:event.currentTarget.value})} /></label>
      {edits && !matches && <p role="status" className="score-status">{edits.pending ? "Envio pendente · confirme ou tente novamente" : "Rascunho neste dispositivo"}</p>}
      {person.state === "draft" && <p className="score-status" role="status">Rascunho salvo</p>}
      {done && <p className="score-status" role="status">Cinco notas confirmadas</p>}
      {conflict && <div className="club-activity-actions">
        <p role="alert">As notas foram alteradas em outro dispositivo.</p>
        <button className="secondary" onClick={() => store(undefined)}>Usar notas salvas</button>
        <button className="secondary" onClick={() => edits && store({...edits,base:snapshot,pending:undefined})}>Manter edição deste dispositivo</button>
      </div>}
      <div className="club-activity-actions">
        {!done && (
          <button className="secondary" disabled={Boolean(conflict)} onClick={() => submit("draft")}>
            Salvar rascunho
          </button>
        )}
        <button className="primary" disabled={Boolean(conflict) || marks.includes(null)} onClick={() => submit("done")}>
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


function MeetingTable({ meeting, players = [], turn, started }: {
  meeting: MeetingFull;
  players?: Person[];
  turn?: string | null;
  started?: boolean;
}) {
  const { peopleById } = useClub();
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const seats = meeting.attendance.filter(a => a.verified || a.status === "yes");
  const present = seats.filter(a => a.verified);
  const groups = Array.from({length:Math.max(1, Math.ceil(seats.length / 6))}, (_, i) => seats.slice(i * 6, i * 6 + 6));
  return <div className="meeting-table" data-paused={!visible}>
    {groups.map((group, i) => <div className="pixel-table" key={i}>
      <div className="table-seats">{(group.length ? group : [null,null,null]).map((a, seat) => {
        const person = a && peopleById.get(a.member);
        const evaluation = a && players.find(p => p.member === a.member);
        const active = !!a && turn === a.member;
        return <div key={a?.member ?? seat} className="table-seat" data-present={Boolean(a?.verified)} data-active={active} data-speaking={active && started}>
          <div className="seat-avatar">{a?.verified ? <Avatar person={person ?? undefined} /> : <span aria-hidden="true" className="empty-chair" />}</div>
          <strong>{person?.name ?? "Assento livre"}</strong>
          <small>{active ? started ? "Falando" : "Próximo turno" : a?.verified ? evaluation?.state === "done" ? "Concluiu" : evaluation?.state === "waived" ? "Renunciou" : a.mode === "player" ? "Jogador" : "Ouvinte" : "Aguardando"}</small>
        </div>;
      })}</div>
      <div className="wood-table" aria-hidden="true">
        <i className="table-mug" /><i className="table-fries" /><i className="table-coxinhas" /><i className="table-mug alternate" />
        <i className="table-snack" /><i className="table-controller" /><i className="table-snack alternate" />
        <i className="table-mug alternate" /><i className="table-snack" /><i className="table-coxinhas alternate" /><i className="table-mug" />
      </div>
    </div>)}
    <div className="table-presence-progress"><strong>{present.length} de {seats.length} presentes</strong>
      {seats.length>0 && <progress max={seats.length} value={present.length} aria-label="Presenças validadas" />}
    </div>
    <div className="meeting-counters">
      <span><strong>{seats.filter(a => a.status === "yes").length}</strong> Intenções de comparecer</span>
      <span><strong>{present.length}</strong> Presenças validadas</span>
      <span><strong>{present.filter(a => a.mode === "player").length}</strong> Jogadores</span>
      <span><strong>{present.filter(a => a.mode === "listener").length}</strong> Ouvintes</span>
      <span><strong>{meeting.contributions.filter(c => c.validated).length}</strong> Recebidos</span>
      <span><strong>{meeting.contributions.filter(c => !c.validated).length}</strong> Pendentes</span>
    </div>
  </div>;
}
