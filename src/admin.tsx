import "./admin.css";
import { MoreGames } from "./game-options";
import { lazy, Suspense, useState } from "react";
import {
  game as gameSchema,
  meeting as meetingSchema,
} from "../shared/contracts";
import {
  api,
  date,
  json,
  invalidateQueries,
  useQuery,
  type Game,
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
import { usePaged } from "./paged";
import { CyclePicker } from "./meetings";
import { AdminSocial } from "./admin-social";
import { AdminDiagnostics } from "./admin-diagnostics";
import { AdminCredentialExport } from "./admin-credential-export";
const AdminCollectibles = lazy(() => import("./admin-collectibles"));
const seconds = (value: FormDataEntryValue | null) =>
  Math.floor(Date.parse(String(value) + "-03:00") / 1000);
const localDate = (s: number) => {
  return new Date(s * 1000 - 3 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16);
};
export default function Admin() {
  const { version, member, games, notify } = useClub(),
    members = useQuery<
      {
        id: string;
        name: string;
        email: string;
        role: string;
        status: string;
      }[]
    >(member.role === "admin" ? "/admin/members" : null, version),
    meetings = usePaged<Meeting>("/meetings", version);
  const settings = useQuery<{ key: string; value: string }[]>(
    member.role === "admin" ? "/settings" : null,
    version,
  );
  const [tab, setTab] = useState("membros"),
    [reviewing, setReviewing] = useState<number | null>(null),
    [editingGame, setEditingGame] = useState<number | null>(null),
    [editingMeeting, setEditingMeeting] = useState<number | null>(null),
    [status, setStatus] = useState<{ id: string; status: string } | null>(null);
  const usage = useQuery<{ total: number; clubLimit: number; memberLimit: number; members: {owner: string; bytes: number}[] }>(
    member.role === "admin" && tab === "imagens" ? "/admin/image-usage" : null, version,
  );
  const absences = useQuery<{ member: string; total: number; review: number }[]>(
    member.role === "admin" && tab === "membros" ? "/admin/absences" : null, version,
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
      <p className="muted">Integrantes, encontros e escolhas compartilhadas.</p>
      <div className="tabs admin-tabs" role="group" aria-label="Seções administrativas">
        {["membros", "jogos", "encontros", "avisos", "imagens", "cartas", "recursos", "diagnóstico"].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      {tab === "recursos" && <AdminSocial />}
      {tab === "cartas" && <Suspense fallback={<Loading />}>
        <AdminCollectibles />
      </Suspense>}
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
            <h2>Integrantes</h2>
            <p>O Clube dos Gamers é privado. Novas contas aguardam sua aprovação antes de acessar os dados do clube.</p>
            <a className="button secondary" href={"mailto:?subject=" + encodeURIComponent("Convite para o Clube dos Gamers") + "&body=" + encodeURIComponent("Entre no Clube dos Gamers: https://clubedosgamers.marioserafim.com.br")}>Enviar convite por e-mail</a>
            <ErrorBox error={absences.error} retry={absences.retry} />
            <ErrorBox error={members.error} retry={members.retry} />
            {members.loading && <Loading />}
            {members.data?.map((p) => (
              <div className="list-row member-admin" key={p.id}>
                <div>
                  <strong className="member-display-name">{p.name}</strong>
                  <small>{p.email}</small>
                  {absences.data?.find(row => row.member === p.id && row.total > 0) && <small>
                    {absences.data.find(row => row.member === p.id)?.total} ausências
                    {!!absences.data.find(row => row.member === p.id)?.review && " · Revisar desligamento"}
                  </small>}
                  <span className="badge">
                    {p.status === "active" ? "Ativo" : p.status === "pending" ? "Aguardando aprovação" : "Bloqueado"}
                  </span>
                </div>
                {p.role !== "admin" && (
                  <div className="row">
                    <button
                      className={p.status === "active" ? "danger" : "secondary"}
                      onClick={() => setStatus({
                        id: p.id,
                        status: p.status === "active" ? "blocked" : "active",
                      })}
                    >
                      {p.status === "active" ? "Remover acesso" : p.status === "pending" ? "Aprovar entrada" : "Restaurar acesso"}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </section>
          <AdminCredentialExport />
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
                <div className="row">
                  <button className="secondary" onClick={() => setEditingGame(g.id)}>Editar</button>
                  <button className="secondary" onClick={() => setReviewing(g.id)}>Revisar sorteio</button>
                </div>
              </div>
            ))}
            <MoreGames />
          </section>
          <section className="card">
            <h2>Registrar ciclo de contingência</h2>
            <p>Use para um sorteio sem indicações elegíveis ou para registrar um ciclo anterior.</p>
            <ActionForm
              label="Criar ciclo mensal"
              done={() => {
                invalidateQueries("/cycles/current", "/cycles/open", "/archive", "/club/month");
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
                invalidateQueries("/polls", "/polls/monthly", "/club/month");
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
                <a href={"#/encontro/" + m.id}>Administrar encontro</a>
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
                invalidateQueries("/notifications");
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
                invalidateQueries("/settings");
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
              ? "Desbloquear integrante?"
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
              invalidateQueries("/admin/members", "/members", "/admin/absences", "/club/month");
              notify("Acesso atualizado");
            }}
          />
        </Modal>
      )}
      {reviewing !== null && <DrawReview id={reviewing} close={() => setReviewing(null)} />}
      {editingGame !== null && (
        <Modal
          title={selectedGame ? "Editar jogo" : "Cadastrar jogo"}
          close={() => setEditingGame(null)}
        >
          <ActionForm
            done={() => {
              setEditingGame(null);
              invalidateQueries("/games", "/game-options", "/games/" + editingGame, "/archive", "/cycles", "/club/month");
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
                  cover: d.get("cover") || null,
                  banner: String(d.get("banner") ?? "").trim() || null,
                  screenshots: String(d.get("screenshots") ?? "").split(/\r?\n/).map(url => url.trim()).filter(Boolean),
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
            <Field
              label="URL da arte horizontal (opcional)"
              name="banner"
              type="url"
              defaultValue={detail.banner}
            />
            <TextArea
              label="Imagens do jogo (URLs HTTPS, uma por linha)"
              name="screenshots"
              defaultValue={detail.screenshots?.join("\n")}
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
              invalidateQueries("/meetings", "/meetings/" + editingMeeting, "/club/month", "/calendar");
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
                { ...value, cycle: Number(d.get("cycle")) || undefined },
              );
            }}
          >
            <CyclePicker selected={selectedMeeting?.cycle} />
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
    <><label>
      Jogo
      <select name="game" required>
        <option value="">Selecione um jogo</option>
        {games.map((g) => (
          <option key={g.id} value={g.id}>
            {g.title}
          </option>
        ))}
      </select>
    </label><MoreGames /></>
  );
}


function DrawReview({ id, close }: { id: number; close: () => void }) {
  const { games, notify } = useClub();
  const path = "/admin/games/" + id + "/draw-review";
  const review = useQuery<{ compatibility: string | null; equivalent: number | null; evidence: string } | null>(path);
  const equivalent = review.data?.equivalent;
  const linked = useQuery<Game>(equivalent && !games.some(game => game.id === equivalent) ? "/games/" + equivalent : null);
  return <Modal title="Revisar elegibilidade para sorteio" close={close}>
    <ErrorBox error={review.error} retry={review.retry} />
    {review.loading && <Loading />}
    {!review.loading && !review.error && <ActionForm label="Salvar revisão" submit={data => api(path, "PUT", {
      compatibility: data.get("compatibility") || null,
      equivalent: Number(data.get("equivalent")) || null,
      evidence: data.get("evidence"),
    })} done={() => {
      invalidateQueries(path, "/games/" + id, "/catalog/games", "/polls", "/club/month");
      notify("Revisão registrada");
      close();
    }}>
      <label>Compatibilidade<select name="compatibility" defaultValue={review.data?.compatibility ?? ""}>
        <option value="">Usar a plataforma do catálogo</option>
        <option value="mame">Compatível com MAME</option>
        <option value="portmaster">Porte confirmado no PortMaster</option>
        <option value="cps">Capcom CPS confirmado</option>
        <option value="pico8">Jogo PICO-8 confirmado</option>
        <option value="blocked">Inelegível</option>
      </select></label>
      <label>Mesmo jogo que<select name="equivalent" defaultValue={review.data?.equivalent ?? ""}>
        <option value="">Sem vínculo adicional</option>
        {equivalent && !games.some(game => game.id === equivalent) &&
          <option value={equivalent}>{linked.data?.title ?? "Jogo vinculado #" + equivalent}</option>}
        {games.filter(game => game.id !== id).map(game =>
          <option key={game.id} value={game.id}>{game.title} · {game.platform} · {game.year}</option>)}
      </select></label>
      <MoreGames />
      <TextArea name="evidence" label="Fonte e motivo da revisão" required defaultValue={review.data?.evidence} />
    </ActionForm>}
  </Modal>;
}
