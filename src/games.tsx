import { lazy, Suspense, useState, useEffect } from "react";
import { CatalogExplorer, CatalogSearch, ExternalGamePage } from "./catalog";
import {
  api,
  date,
  json,
  progressNames,
  useQuery,
  invalidateQueries,
  type PollDetails,
  type Cycle,
  type Game,
  type GameDetails,
  type Poll,
} from "./api";
import { useClub } from "./context";
import {
  ActionForm,
  Empty,
  ErrorBox,
  Field,
  GameCover,
  Loading,
  Modal,
  TextArea,
} from "./ui";
import { Feed } from "./feed";
const Recommendations = lazy(() => import("./recommendations"));
const AddToGameList = lazy(() => import("./game-lists").then((module) => ({ default: module.AddToGameList })));
export function usePaged<T extends { id: number }>(
  path: string | null,
  version: number,
) {
  const query = useQuery<T[]>(path, version),
    [extra, setExtra] = useState<T[]>([]),
    [more, setMore] = useState(true),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    setExtra([]);
    setMore(true);
  }, [path, version]);
  const items = [...(query.data ?? []), ...extra];
  async function next() {
    if (!path || busy) return;
    setBusy(true);
    try {
      const rows = await api<T[]>(
        path + (path.includes("?") ? "&" : "?") + "before=" + items.at(-1)!.id,
      );
      setExtra((v) => [...v, ...rows]);
      setMore(rows.length === 30);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return {
    ...query,
    data: items,
    error: query.error ?? error,
    more: more && items.length >= 30,
    busy,
    next,
  };
}
export function CurrentGame({ compact = false }: { compact?: boolean }) {
  const { version } = useClub(),
    query = useQuery<Cycle>("/cycles/current", version, true);
  if (query.loading && !query.data) return <Loading />;
  if (query.error) return <ErrorBox error={query.error} retry={query.retry} />;
  if (!query.data)
    return (
      <section className={"card month-empty " + (compact ? "compact" : "")}>
        <small className="eyebrow">JOGO DO MÊS</small>
        <p>O próximo jogo ainda será escolhido.</p>
        <a href="#/jogos/votacoes">Participar das votações →</a>
      </section>
    );
  const g = query.data,
    d = json<GameDetails>(g.details, {}),
    participation = json<Partial<Record<keyof typeof progressNames, number>>>(g.participation, {});
  return (
    <section className={"month-card " + (compact ? "compact" : "")}>
      <div className="month-content">
        <small className="eyebrow">JOGO DO MÊS</small>
        <h2>{g.title}</h2>
        <p className="muted">
          {g.year} <span>·</span> {g.platform}
        </p>
        <a className="button cream" href={"#/ciclo/" + g.id}>
          Ver detalhes <span>→</span>
        </a>
      </div>
      <GameCover cover={d.cover} title={g.title} priority />
      {!compact && <footer>
        {g.participants}{" "}
        {g.participants === 1
          ? "integrante participando"
          : "integrantes participando"}{" "}
        <span>{participation.playing ?? 0} jogando · {participation.tried ?? 0} experimentaram · {participation.finished ?? 0} finalizaram</span>
      </footer>}
    </section>
  );
}
export function GamesPage({ tab = "explorar" }: { tab?: string }) {
  const { version } = useClub(),
    [filters, setFilters] = useState(""),
    archive = usePaged<Cycle>(tab === "acervo" ? "/archive" + filters : null, version);
  return (
    <>
      <h1 className="games-intro">
        Os jogos passam.
        <br />
        <span className="muted">As histórias ficam.</span>
      </h1>
      <div className="tabs">
        <a href="#/jogos/explorar" aria-current={tab === "explorar" || tab === "catalogo" ? "page" : undefined}>
          Explorar
        </a>
        <a href="#/jogos/acervo" aria-current={tab === "acervo" ? "page" : undefined}>
          Acervo do clube
        </a>
        <a
          href="#/jogos/votacoes"
          aria-current={tab === "votacoes" ? "page" : undefined}
        >
          Votações
        </a>
        <a href="#/jogos/recomendacoes" aria-current={tab === "recomendacoes" ? "page" : undefined}>Para você</a>
        <a href="#/listas">Listas</a>
      </div>
      {tab === "votacoes" ? (
        <Polls />
      ) : tab === "recomendacoes" ? (
        <Suspense fallback={<Loading />}><Recommendations /></Suspense>
      ) : tab === "acervo" ? (
        <>
          <CurrentGame />
          <section className="card">
            <h2>Nosso acervo</h2>
            <ActionForm
              label="Filtrar acervo"
              submit={async (d) => {
                const q = new URLSearchParams();
                for (const key of ["platform", "genre", "year"])
                  if (d.get(key)) q.set(key, String(d.get(key)));
                setFilters("?" + q);
              }}
            >
              <div className="form-grid">
                <Field label="Plataforma" name="platform" />
                <Field label="Gênero" name="genre" />
                <Field
                  label="Ano"
                  name="year"
                  type="number"
                  min={1950}
                  max={2100}
                />
              </div>
            </ActionForm>
          </section>
          <ErrorBox error={archive.error} retry={archive.retry} />
          {archive.loading ? (
            <Loading />
          ) : (
            <div className="game-grid">
              {archive.data.map((g) => (
                <GameTile key={g.id} game={g} cycle />
              ))}
            </div>
          )}
          {!archive.loading && !archive.data.length && (
            <Empty>Nenhum jogo neste filtro.</Empty>
          )}
          {archive.more && (
            <button
              className="secondary"
              disabled={archive.busy}
              onClick={archive.next}
            >
              Mais memórias
            </button>
          )}
        </>
      ) : (
        <CatalogExplorer />
      )}
    </>
  );
}
function GameTile({
  game: g,
  cycle = false,
}: {
  game: Game & Partial<Cycle>;
  cycle?: boolean;
}) {
  const d = json<GameDetails>(g.details, {});
  return (
    <a
      className="card game-tile"
      href={"#/" + (cycle ? "ciclo/" : "jogo/") + g.id}
    >
      <GameCover cover={d.cover} title={g.title} />
      <div>
        {cycle && <small className="eyebrow">{g.month}</small>}
        <h3>{g.title}</h3>
        <p className="muted">
          {g.platform} · {g.year}
        </p>
        {g.rating != null && (
          <span className="badge">★ {g.rating.toFixed(1)} / 5</span>
        )}
      </div>
    </a>
  );
}
export function GamePage({
  id,
  cycle = false,
}: {
  id: string;
  cycle?: boolean;
}) {
  if (!cycle && id.startsWith("igdb-"))
    return <ExternalGamePage id={id.slice("igdb-".length)} />;
  return <LocalGamePage id={id} cycle={cycle} />;
}
function LocalGamePage({
  id,
  cycle = false,
}: {
  id: string;
  cycle?: boolean;
}) {
  const { version, member, people, notify } = useClub(),
    query = useQuery<Cycle>("/" + (cycle ? "cycles/" : "games/") + id, version);
  const participants = useQuery<
    {
      member: string;
      status: keyof typeof progressNames;
      score: number | null;
    }[]
  >(cycle ? "/cycles/" + id + "/participants" : null, version);
  if (query.loading && !query.data) return <Loading />;
  if (query.error) return <ErrorBox error={query.error} retry={query.retry} />;
  const g = query.data!;
  if (!cycle && g.externalId) return <ExternalGamePage id={String(g.externalId)} />;
  const d = json<GameDetails>(g.details, {}),
    my = participants.data?.find((p) => p.member === member.id);
  return (
    <>
      <a className="back" href="#/jogos">
        ← Todos os jogos
      </a>
      <section className="card game-detail">
        <GameCover cover={d.cover} title={g.title} />
        <div>
          <small className="eyebrow">
            {cycle ? g.month : "CATÁLOGO DO CLUBE"}
          </small>
          <h1>{g.title}</h1>
          <p>
            {g.platform} · {g.year}
          </p>
          <p className="muted">
            {g.genre} · {d.developer}
          </p>
        </div>
      </section>
      <Suspense fallback={null}>
        <AddToGameList game={{ provider: "club", game: cycle ? g.game : g.id, title: g.title, cover: null }} />
      </Suspense>
      {cycle && (
        <section className="card">
          <h2>Cada um no seu ritmo</h2>
          <p className="muted">
            Experimentar já faz parte da história. Terminar é opcional.
          </p>
          <ErrorBox error={participants.error} retry={participants.retry} />
          <ActionForm
            key={my?.status}
            label="Atualizar participação"
            done={() => {
              invalidateQueries("/cycles/" + id, "/cycles/current", "/cycles/" + id + "/participants", "/archive", "/members/" + member.id + "/history");
            }}
            submit={async (d) => {
              const status = d.get("status");
              await api("/cycles/" + id + "/progress", "PUT", { status });
              const completed = status === "finished" && my?.status !== "finished";
              notify(completed ? "Jogo finalizado!" : "Participação atualizada", completed ? "celebrate" : undefined);
            }}
          >
            <label>
              Como está sua jornada?
              <select name="status" defaultValue={my?.status ?? "new"}>
                {Object.entries(progressNames).map(([v, n]) => (
                  <option value={v} key={v}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </ActionForm>
          <ActionForm
            key={"rating" + my?.score}
            label="Salvar avaliação"
            done={() => {
              invalidateQueries("/cycles/" + id, "/cycles/current", "/cycles/" + id + "/participants", "/archive", "/members/" + member.id + "/history");
              notify("Avaliação salva");
            }}
            submit={(d) =>
              api("/cycles/" + id + "/rating", "PUT", {
                score: Number(d.get("score")),
              })
            }
          >
            <label>
              Sua avaliação
              <select name="score" defaultValue={my?.score ?? 5}>
                {[5, 4, 3, 2, 1].map((v) => (
                  <option key={v} value={v}>
                    {"★".repeat(v)} · {v} de 5
                  </option>
                ))}
              </select>
            </label>
          </ActionForm>
        </section>
      )}
      <section className="card prose">
        <h2>Sobre o jogo</h2>
        <p>{d.synopsis || "Sinopse ainda não cadastrada."}</p>
        {d.trivia && (
          <>
            <h3>Você sabia?</h3>
            <p>{d.trivia}</p>
          </>
        )}
        <h3>Como jogar legalmente</h3>
        <p>{d.legal || "As informações serão adicionadas pelo clube."}</p>
      </section>
      {cycle && (
        <section className="card">
          <h2>Quem está nessa jornada</h2>
          {participants.data?.map((p) => (
            <div className="list-row" key={p.member}>
              <a href={"#/perfil/" + p.member}>
                {people.find((n) => n.id === p.member)?.name ?? "Integrante"}
              </a>
              <span className="badge">{progressNames[p.status]}</span>
            </div>
          ))}
          {!participants.data?.length && (
            <p className="muted">Seja a primeira pessoa a participar.</p>
          )}
        </section>
      )}
      <h2>Conversas sobre o jogo</h2>
      <Feed filter={"game=" + (cycle ? g.game : g.id)} />
    </>
  );
}
export function Polls() {
  const { version } = useClub(),
    polls = usePaged<Poll>("/polls", version);
  return (
    <>
      <p className="muted">
        O próximo jogo é uma escolha de todos. Seu voto pode mudar até o
        encerramento.
      </p>
      <ErrorBox error={polls.error} retry={polls.retry} />
      {polls.loading && !polls.data.length ? (
        <Loading />
      ) : (
        polls.data.map((p) => <PollCard key={p.id} poll={p} />)
      )}
      {!polls.loading && !polls.data.length && (
        <Empty>As próximas escolhas do clube aparecerão aqui.</Empty>
      )}
      {polls.more && (
        <button
          className="secondary"
          onClick={polls.next}
          disabled={polls.busy}
        >
          Votações anteriores
        </button>
      )}
    </>
  );
}
export function PollCard({
  poll: p,
  compact = false,
}: {
  poll: Poll;
  compact?: boolean;
}) {
  const { version, games, member, notify } = useClub(),
    path = "/polls/" + p.id,
    results = useQuery<PollDetails>(path, version),
    [nominate, setNominate] = useState(false),
    [nominee, setNominee] = useState<Game | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const now = Date.now() / 1000,
    open = now >= p.opens && now < p.closes,
    closed = now >= p.closes,
    total = results.data?.totalVotes ?? 0,
    selected = results.data?.myVote,
    winner = results.data?.winner ?? p.winner;
  async function vote(n: number) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await api("/polls/" + p.id + "/vote", "PUT", { nomination: n });
      invalidateQueries(path);
      notify("Voto registrado. Você pode alterá-lo até o encerramento.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card poll-card">
      <small className="eyebrow">
        {closed
          ? "VOTAÇÃO ENCERRADA"
          : open
            ? "VOTAÇÃO ABERTA"
            : "PRÓXIMA VOTAÇÃO"}
      </small>
      <h2>{p.title}</h2>
      <p className="muted small">
        {closed ? "Encerrada" : "Encerra"} em {date(p.closes)}
      </p>
      {closed && results.data?.tied && !winner && <p>Empate. A administração confirma o vencedor.</p>}
      <ErrorBox error={results.error} retry={results.retry} />
      <ErrorBox error={error} />
      {results.loading && <Loading />}
      {results.data?.options.map((n) => (
        <div className="poll-option" key={n.id}>
          <div className="row between">
            <a href={"#/jogo/" + n.game}>
              {games.find((g) => g.id === n.game)?.title ?? "Jogo #" + n.game}
            </a>
            <strong>
              {n.total} {n.total === 1 ? "voto" : "votos"}
            </strong>
          </div>
          <progress
            aria-label={
              "Votos para " +
              (games.find((g) => g.id === n.game)?.title ?? n.game)
            }
            max={Math.max(1, total)}
            value={n.total}
          />
          {!compact && <p className="muted">{n.reason}</p>}
          {open && (
            <button
              className={selected === n.id ? "confirmed" : "secondary"}
              disabled={busy}
              onClick={() => vote(n.id)}
            >
              {selected === n.id ? "Voto enviado" : "Votar neste jogo"}
            </button>
          )}
          {winner === n.game && (
            <span className="badge">Escolhido pelo clube</span>
          )}
          {closed &&
            !winner &&
            n.total > 0 &&
            member.role === "admin" &&
            n.total ===
              Math.max(...(results.data?.options ?? []).map((v) => v.total)) && (
              <button
                className="secondary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api("/polls/" + p.id + "/winner", "PUT", {
                      game: n.game,
                    });
                    invalidateQueries(path, "/polls");
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Confirmar vencedor
              </button>
            )}
        </div>
      ))}
      {!results.loading && !results.data?.options.length && (
        <p className="muted">
          Ainda estamos esperando as primeiras indicações.
        </p>
      )}
      {!closed && (
        <button className="secondary" onClick={() => setNominate(true)}>
          Indicar um jogo
        </button>
      )}
      {nominate && (
        <Modal
          title="Qual será a próxima aventura?"
          close={() => setNominate(false)}
        >
          <details><summary>Buscar jogo na IGDB</summary>
            <CatalogSearch onImport={setNominee} />
          </details>
          <ActionForm
            label="Enviar indicação"
            done={() => {
              setNominate(false);
              invalidateQueries(path, "/nominations");
              notify("Indicação enviada");
            }}
            submit={(d) =>
              api("/polls/" + p.id + "/nominations", "POST", {
                game: Number(d.get("game")),
                reason: d.get("reason"),
              })
            }
          >
            <label>
              Jogo
              <select required name="game" value={nominee?.id ?? ""} onChange={(e) => setNominee(games.find((g) => g.id === Number(e.target.value)) ?? null)}>
                {nominee && !games.some((g) => g.id === nominee.id) && <option value={nominee.id}>{nominee.title}</option>}
                <option value="">Escolha no catálogo</option>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </label>
            <TextArea label="Por que jogar?" required name="reason" />
          </ActionForm>
          <p className="muted">
            Se o jogo ainda não está no catálogo, peça o cadastro à
            administração.
          </p>
        </Modal>
      )}
    </section>
  );
}
