import { useState } from "react";
import {
  game as gameSchema,
  meeting as meetingSchema,
} from "../shared/contracts";
import {
  api,
  date,
  json,
  useQuery,
  type GameDetails,
  type Meeting,
} from "./api";
import { useClub } from "./context";
import {
  ActionForm,
  Empty,
  ErrorBox,
  Field,
  Loading,
  Modal,
  TextArea,
} from "./ui";
import { usePaged } from "./games";
import { AdminMissions } from "./admin-missions";
import { AdminSocial } from "./admin-social";
import { AdminDiagnostics } from "./admin-diagnostics";
const seconds = (value: FormDataEntryValue | null) =>
  Math.floor(new Date(String(value)).getTime() / 1000);
const localDate = (s: number) => {
  const d = new Date(s * 1000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
export default function Admin() {
  const { version, member, games, refresh, notify } = useClub(),
    members = useQuery<
      {
        id: string;
        name: string;
        email: string;
        role: string;
        status: string;
      }[]
    >(member.role === "admin" ? "/admin/members" : null, version),
    invites = useQuery<{ email: string; expires: number }[]>(
      member.role === "admin" ? "/admin/invites" : null,
      version,
    );
  const meetings = usePaged<Meeting>("/meetings", version);
  const settings = useQuery<{ key: string; value: string }[]>(
    member.role === "admin" ? "/settings" : null,
    version,
  );
  const [tab, setTab] = useState("membros"),
    [invite, setInvite] = useState<{ email: string; invite: string } | null>(
      null,
    ),
    [editingGame, setEditingGame] = useState<number | null>(null),
    [editingMeeting, setEditingMeeting] = useState<number | null>(null),
    [status, setStatus] = useState<{ id: string; status: string } | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const usage = useQuery<{ total: number; clubLimit: number; memberLimit: number; members: {owner: string; bytes: number}[] }>(
    member.role === "admin" && tab === "imagens" ? "/admin/image-usage" : null, version,
  );
  if (member.role !== "admin")
    return (
      <Empty icon="shield">
        Esta área é exclusiva da administração do clube.
      </Empty>
    );
  const selectedGame = games.find((g) => g.id === editingGame),
    detail = json<GameDetails>(selectedGame?.details ?? "{}", {}),
    selectedMeeting = meetings.data.find((m) => m.id === editingMeeting);
  async function updateStatus() {
    if (!status) return;
    await api("/admin/members/" + status.id, "PUT", { status: status.status });
  }
  return (
    <>
      <h1>Cuidar do clube</h1>
      <p className="muted">Convites, encontros e escolhas compartilhadas.</p>
      <div className="tabs">
        {["membros", "jogos", "encontros", "avisos", "imagens", "missões", "recursos", "diagnóstico"].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      <ErrorBox error={error} />
      {tab === "missões" && <AdminMissions />}
      {tab === "recursos" && <AdminSocial />}
      {tab === "diagnóstico" && <AdminDiagnostics />}
      {tab === "imagens" && <section className="card">
        <h2>Armazenamento de imagens</h2>
        <ErrorBox error={usage.error} retry={usage.retry} />
        {usage.loading && <p>Consultando consumo…</p>}
        {usage.data && <>
          <p>{(usage.data.total / 1048576).toFixed(2)} de {usage.data.clubLimit / 1048576} MiB usados</p>
          <progress value={usage.data.total} max={usage.data.clubLimit} aria-label="Consumo de imagens" />
          <p>Até {usage.data.memberLimit / 1048576} MiB por integrante.</p>
          <ul>{usage.data.members.map((row) => <li key={row.owner}>
            {members.data?.find((m) => m.id === row.owner)?.name ?? "Integrante"} · {(row.bytes / 1048576).toFixed(2)} MiB
          </li>)}</ul>
        </>}
      </section>}
      {tab === "membros" && (
        <>
          <section className="card">
            <h2>Convidar um amigo</h2>
            <ActionForm
              label="Criar convite"
              submit={async (d) =>
                setInvite(
                  await api("/admin/invites", "POST", {
                    email: d.get("email"),
                  }),
                )
              }
              done={refresh}
            >
              <Field
                label="E-mail do convidado"
                name="email"
                type="email"
                required
              />
            </ActionForm>
            {invite && (
              <div className="invite-result">
                <p>Convite para {invite.email}</p>
                <code>{invite.invite}</code>
                <button
                  className="secondary"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(invite.invite)
                      .then(() => notify("Convite copiado"))
                      .catch(() => setError("Selecione e copie o convite"))
                  }
                >
                  Copiar convite
                </button>
                <p className="muted">
                  Válido por sete dias. Compartilhe com a pessoa convidada.
                </p>
              </div>
            )}
          </section>
          <section className="card">
            <h2>Integrantes</h2>
            <ErrorBox error={members.error} retry={members.retry} />
            {members.loading && <Loading />}
            {members.data?.map((p) => (
              <div className="list-row member-admin" key={p.id}>
                <div>
                  <strong>{p.name}</strong>
                  <small>{p.email}</small>
                  <span className="badge">
                    {p.status === "active"
                      ? "Ativo"
                      : p.status === "pending"
                        ? "Aguardando aprovação"
                        : "Bloqueado"}
                  </span>
                </div>
                {p.role !== "admin" && (
                  <div className="row">
                    {p.status !== "active" && (
                      <button
                        className="secondary"
                        onClick={() =>
                          setStatus({ id: p.id, status: "active" })
                        }
                      >
                        Aprovar
                      </button>
                    )}
                    {p.status !== "blocked" && (
                      <button
                        className="danger"
                        onClick={() =>
                          setStatus({ id: p.id, status: "blocked" })
                        }
                      >
                        Bloquear
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </section>
          <section className="card">
            <h2>Convites pendentes</h2>
            <ErrorBox error={invites.error} retry={invites.retry} />
            {invites.data?.map((i) => (
              <div className="list-row" key={i.email}>
                <div>
                  {i.email}
                  <small>Até {date(i.expires)}</small>
                </div>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await api(
                        "/admin/invites/" + encodeURIComponent(i.email),
                        "DELETE",
                      );
                      refresh();
                      notify("Convite revogado");
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Revogar
                </button>
              </div>
            ))}
          </section>
        </>
      )}
      {tab === "jogos" && (
        <>
          <section className="card">
            <div className="row between">
              <h2>Catálogo</h2>
              <button className="primary" onClick={() => setEditingGame(0)}>
                Cadastrar jogo
              </button>
            </div>
            {games.map((g) => (
              <div className="list-row" key={g.id}>
                <div>
                  {g.title}
                  <small>
                    {g.platform} · {g.year}
                  </small>
                </div>
                <button
                  className="secondary"
                  onClick={() => setEditingGame(g.id)}
                >
                  Editar
                </button>
              </div>
            ))}
          </section>
          <section className="card">
            <h2>Definir jogo do mês</h2>
            <ActionForm
              label="Criar ciclo mensal"
              done={() => {
                refresh();
                notify("Jogo do mês definido");
              }}
              submit={(d) =>
                api("/cycles", "POST", {
                  month: d.get("month"),
                  game: Number(d.get("game")),
                })
              }
            >
              <Field label="Mês" type="month" name="month" required />
              <GameSelect />
            </ActionForm>
          </section>
          <section className="card">
            <h2>Abrir votação</h2>
            <ActionForm
              label="Criar votação"
              done={() => {
                refresh();
                notify("Votação criada");
              }}
              submit={(d) =>
                api("/polls", "POST", {
                  title: d.get("title"),
                  opens: seconds(d.get("opens")),
                  closes: seconds(d.get("closes")),
                })
              }
            >
              <Field
                label="Título da votação"
                name="title"
                required
                maxLength={120}
              />
              <Field
                label="Início"
                name="opens"
                type="datetime-local"
                required
              />
              <Field
                label="Encerramento"
                name="closes"
                type="datetime-local"
                required
              />
            </ActionForm>
          </section>
        </>
      )}
      {tab === "encontros" && (
        <section className="card">
          <div className="row between">
            <h2>Encontros</h2>
            <button className="primary" onClick={() => setEditingMeeting(0)}>
              Criar encontro
            </button>
          </div>
          <ErrorBox error={meetings.error} retry={meetings.retry} />
          {meetings.data.map((m) => (
            <div className="list-row" key={m.id}>
              <div>
                {m.title}
                <small>{date(m.starts)}</small>
              </div>
              <button
                className="secondary"
                onClick={() => setEditingMeeting(m.id)}
              >
                Editar
              </button>
            </div>
          ))}
          {meetings.more && (
            <button onClick={meetings.next} disabled={meetings.busy}>
              Mais encontros
            </button>
          )}
        </section>
      )}
      {tab === "avisos" && (
        <>
          <section className="card">
            <h2>Falar com o clube</h2>
            <ActionForm
              label="Enviar aviso"
              done={() => {
                refresh();
                notify("Aviso enviado aos integrantes");
              }}
              submit={(d) =>
                api("/admin/notices", "POST", { message: d.get("message") })
              }
            >
              <TextArea label="Mensagem" name="message" required />
            </ActionForm>
          </section>
          <section className="card">
            <h2>Mensagem de boas-vindas</h2>
            <ActionForm
              done={() => {
                refresh();
                notify("Mensagem atualizada");
              }}
              submit={(d) =>
                api("/admin/settings", "PUT", { welcome: d.get("welcome") })
              }
            >
              <TextArea
                label="Boas-vindas"
                name="welcome"
                defaultValue={
                  settings.data?.find((s) => s.key === "welcome")?.value ?? ""
                }
              />
            </ActionForm>
          </section>
        </>
      )}
      {status && (
        <Modal
          title={
            status.status === "active"
              ? "Aprovar integrante?"
              : "Bloquear integrante?"
          }
          close={() => setStatus(null)}
        >
          <p>
            {status.status === "active"
              ? "A pessoa terá acesso aos dados privados do clube."
              : "As sessões da pessoa serão encerradas."}
          </p>
          <ActionForm
            label="Confirmar"
            submit={updateStatus}
            done={() => {
              setStatus(null);
              refresh();
              notify("Acesso atualizado");
            }}
          />
        </Modal>
      )}
      {editingGame !== null && (
        <Modal
          title={selectedGame ? "Editar jogo" : "Cadastrar jogo"}
          close={() => setEditingGame(null)}
        >
          <ActionForm
            done={() => {
              setEditingGame(null);
              refresh();
              notify("Jogo salvo");
            }}
            submit={async (d) => {
              const value = gameSchema.parse({
                title: d.get("title"),
                platform: d.get("platform"),
                genre: d.get("genre"),
                year: Number(d.get("year")),
                details: {
                  synopsis: d.get("synopsis"),
                  developer: d.get("developer"),
                  trivia: d.get("trivia"),
                  legal: d.get("legal"),
                  cover: d.get("cover") || undefined,
                },
              });
              await api(
                "/games" + (selectedGame ? "/" + selectedGame.id : ""),
                selectedGame ? "PUT" : "POST",
                value,
              );
            }}
          >
            <Field
              label="Título"
              name="title"
              required
              defaultValue={selectedGame?.title}
            />
            <Field
              label="Plataforma"
              name="platform"
              required
              defaultValue={selectedGame?.platform}
            />
            <Field
              label="Gênero"
              name="genre"
              required
              defaultValue={selectedGame?.genre}
            />
            <Field
              label="Ano"
              name="year"
              type="number"
              min={1950}
              max={2100}
              required
              defaultValue={selectedGame?.year}
            />
            <Field
              label="Desenvolvedora"
              name="developer"
              required
              defaultValue={detail.developer}
            />
            <Field
              label="URL da capa"
              name="cover"
              type="url"
              defaultValue={detail.cover}
            />
            <TextArea
              label="Sinopse"
              name="synopsis"
              defaultValue={detail.synopsis}
            />
            <TextArea
              label="Curiosidades"
              name="trivia"
              defaultValue={detail.trivia}
            />
            <TextArea
              label="Como jogar legalmente"
              name="legal"
              defaultValue={detail.legal}
            />
          </ActionForm>
        </Modal>
      )}
      {editingMeeting !== null && (
        <Modal
          title={selectedMeeting ? "Editar encontro" : "Criar encontro"}
          close={() => setEditingMeeting(null)}
        >
          <ActionForm
            done={() => {
              setEditingMeeting(null);
              refresh();
              notify("Encontro salvo");
            }}
            submit={async (d) => {
              const value = meetingSchema.parse({
                title: d.get("title"),
                starts: seconds(d.get("starts")),
                location: d.get("location"),
                address: d.get("address"),
                maps: d.get("maps") || null,
                description: d.get("description"),
                slots: d.getAll("slots").filter(Boolean).map(seconds),
              });
              await api(
                "/meetings" + (selectedMeeting ? "/" + selectedMeeting.id : ""),
                selectedMeeting ? "PATCH" : "POST",
                value,
              );
            }}
          >
            <Field
              label="Título do encontro"
              name="title"
              required
              defaultValue={selectedMeeting?.title}
            />
            <Field
              label="Data e horário"
              name="starts"
              type="datetime-local"
              required
              defaultValue={
                selectedMeeting ? localDate(selectedMeeting.starts) : undefined
              }
            />
            <Field
              label="Local"
              name="location"
              required
              defaultValue={selectedMeeting?.location}
            />
            <Field
              label="Endereço"
              name="address"
              required
              defaultValue={selectedMeeting?.address}
            />
            <Field
              label="Link Google Maps"
              name="maps"
              type="url"
              defaultValue={selectedMeeting?.maps ?? ""}
            />
            <TextArea
              label="Informações adicionais"
              name="description"
              defaultValue={selectedMeeting?.description}
            />
            {!selectedMeeting && (
              <fieldset>
                <legend>Horários para a enquete (opcionais)</legend>
                {[1, 2, 3].map((n) => (
                  <Field
                    key={n}
                    label={"Opção " + n}
                    type="datetime-local"
                    name="slots"
                  />
                ))}
              </fieldset>
            )}
          </ActionForm>
        </Modal>
      )}
    </>
  );
}
function GameSelect() {
  const { games } = useClub();
  return (
    <label>
      Jogo
      <select name="game" required>
        <option value="">Selecione um jogo</option>
        {games.map((g) => (
          <option key={g.id} value={g.id}>
            {g.title}
          </option>
        ))}
      </select>
    </label>
  );
}
