import { useState } from "react";
import { api, date, invalidateQueries, useQuery, type Meeting, type MeetingFull } from "./api";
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
} from "./ui";
import { usePaged } from "./paged";
import { Feed } from "./feed";
export function DateBadge({ starts }: { starts: number }) {
  const d = new Date(starts * 1000);
  return (
    <span className="date-badge">
      <small>
        {d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}
      </small>
      <strong>{d.getDate()}</strong>
      <small>
        {d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}
      </small>
    </span>
  );
}
export function MeetingCard({ meeting: m }: { meeting: Meeting }) {
  return (
    <a href={"#/encontro/" + m.id} className="meeting-card">
      <DateBadge starts={m.starts} />
      <div>
        <small className="eyebrow">PRÓXIMO ENCONTRO</small>
        <h3>{m.location}</h3>
        <p className="muted">{date(m.starts)}</p>
        <span className="green-text">Ver encontro →</span>
      </div>
      <img className="crt" src="/design/retro-crt.svg" alt="" />
    </a>
  );
}
export function MeetingsPage() {
  const { version } = useClub(),
    query = usePaged<Meeting>("/meetings", version);
  const [past, setPast] = useState(false);
  const items = query.data
    .filter((m) =>
      past ? m.starts < Date.now() / 1000 : m.starts >= Date.now() / 1000,
    )
    .sort((a, b) => (past ? b.starts - a.starts : a.starts - b.starts));
  return (
    <>
      <h1>
        Uma pausa no jogo.
        <br />
        <span className="muted">Um encontro entre amigos.</span>
      </h1>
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
export function MeetingPage({ id }: { id: string }) {
  const { version, people, member, notify, compose } = useClub(),
    query = useQuery<MeetingFull>("/meetings/" + id, version);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [remove, setRemove] = useState<number | null>(null);
  if (query.loading && !query.data) return <Loading />;
  if (query.error) return <ErrorBox error={query.error} retry={query.retry} />;
  const m = query.data!,
    mine = m.attendance.find((a) => a.member === member.id)?.status,
    slots = Array.from(new Map(m.slots.map((s) => [s.id, s])).values());
  async function change(path: string, method: string, data?: unknown) {
    setBusy(true);
    setError("");
    try {
      await api(path, method, data);
      invalidateQueries("/meetings/" + id);
      notify("Resposta atualizada");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <a className="back" href="#/encontros">
        ← Encontros do clube
      </a>
      <section className="card">
        <div className="row">
          <DateBadge starts={m.starts} />
          <div>
            <small className="eyebrow">ENCONTRO DO CLUBE</small>
            <h1>{m.title}</h1>
          </div>
        </div>
        <p>
          <Icon name="clock" /> {date(m.starts)}
        </p>
        <h3>{m.location}</h3>
        <p>{m.address}</p>
        {m.maps && (
          <a
            className="button secondary"
            href={m.maps}
            target="_blank"
            rel="noreferrer"
          >
            Como chegar <Icon name="arrow" />
          </a>
        )}
        <p className="prose">{m.description}</p>
        <button className="text-button" onClick={() => calendar(m)}>
          <Icon name="calendar" /> Adicionar ao calendário
        </button>
        <hr />
        <h2>Podemos contar com você?</h2>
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
        </div>
        <ErrorBox error={error} />
      </section>
      <section className="card">
        <h2>Quem vem</h2>
        {m.attendance.length ? (
          m.attendance.map((a) => (
            <div className="list-row" key={a.member}>
              <a href={"#/perfil/" + a.member} className="row">
                <Avatar person={people.find((p) => p.id === a.member)} />
                {people.find((p) => p.id === a.member)?.name ?? "Integrante"}
              </a>
              <span className="badge">
                {
                  (
                    {
                      yes: "Confirmado",
                      maybe: "Talvez",
                      no: "Não vai",
                    } as Record<string, string>
                  )[a.status]
                }
              </span>
            </div>
          ))
        ) : (
          <p className="muted">Seja a primeira pessoa a confirmar.</p>
        )}
      </section>
      {slots.length > 0 && (
        <section className="card">
          <h2>Qual horário funciona para você?</h2>
          <p className="muted">
            Marque todos os horários em que pode participar.
          </p>
          {slots.map((s) => {
            const chosen = m.slots.some(
              (a) => a.id === s.id && a.member === member.id,
            );
            return (
              <button
                className={
                  "availability " + (chosen ? "confirmed" : "secondary")
                }
                key={s.id}
                disabled={busy}
                aria-pressed={chosen}
                onClick={() =>
                  change(
                    "/slots/" + s.id + "/availability",
                    chosen ? "DELETE" : "PUT",
                  )
                }
              >
                <span>{date(s.starts)}</span>
                <span>
                  {m.slots.filter((a) => a.id === s.id && a.member).length}{" "}
                  disponíveis
                </span>
              </button>
            );
          })}
        </section>
      )}
      <section className="card">
        <h2>O que cada um leva</h2>
        {m.contributions.map((c) => (
          <div className="list-row" key={c.id}>
            <div>
              <strong>{c.item}</strong>
              <small>
                {people.find((p) => p.id === c.member)?.name ?? "Integrante"}
              </small>
            </div>
            {(c.member === member.id || member.role === "admin") && (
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
        <ActionForm
          label="Vou levar"
          done={() => {
            invalidateQueries("/meetings/" + id);
            notify("Contribuição adicionada");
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
        </ActionForm>
      </section>
      <div className="row between">
        <h2>Álbum e conversas</h2>
        <button className="secondary" onClick={() => compose(Number(id))}>
          <Icon name="photo" /> Adicionar
        </button>
      </div>
      <Feed filter={"meeting=" + id} />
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
