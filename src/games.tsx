import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { Hall, GameResult } from "./verdict";
import { CatalogExplorer } from "./catalog";
import { PollCard } from "./poll-card";
import { CurrentGame } from "./current-game";
import {
  api,
  cyclePhaseLabels,
  json,
  progressNames,
  useQuery,
  invalidateQueries,
  type Cycle,
  type Game,
  type GameDetails,
  type Poll,
} from "./api";
import { useClub } from "./context";
import { usePaged } from "./paged";
import {
  ActionForm,
  Empty,
  ErrorBox,
  Field,
  GameCover,
  Loading,
} from "./ui";
import { Feed } from "./feed";
import { MonthlyNominations, NominateGame } from "./nomination";
import { GameQuickActions } from "./game-quick-actions";
import { GameShare } from "./game-share";
const Recommendations = lazy(() => import("./recommendations"));
const ExternalGamePage = lazy(() => import("./external-game").then(module => ({ default: module.ExternalGamePage })));
const AddToGameList = lazy(() => import("./game-lists").then((module) => ({ default: module.AddToGameList })));
export { CurrentGame };
export function GamesPage({ tab = "explorar" }: { tab?: string }) {
  const { version, member } = useClub(),
    [filters, setFilters] = useState(""),
    archive = usePaged<Cycle>(tab === "acervo" ? "/archive" + filters : null, version);
  return (
    <>
      <h1>Jogos</h1>
      <nav className="tabs games-tabs" aria-label="Seções de jogos">
        <a href="#/jogos/explorar" aria-current={tab === "explorar" || tab === "catalogo" || tab === "recomendacoes" ? "page" : undefined}>
          Explorar
        </a>
        <a href="#/jogos/acervo" aria-current={tab === "acervo" ? "page" : undefined}>
          Acervo
        </a>
        <a href="#/jogos/votacoes" aria-current={tab === "votacoes" ? "page" : undefined}>Escolha do mês</a>
      </nav>
      {(tab === "explorar" || tab === "catalogo" || tab === "recomendacoes") && <div className="row journal-actions">
        <a className="button secondary" href={"#/perfil/" + member.id + "/acervo"}>Meu acervo</a>
        <a className="button secondary" href="#/jogos/recomendacoes" aria-current={tab === "recomendacoes" ? "page" : undefined}>Para você</a>
      </div>}
      {tab === "votacoes" ? (
        <MonthlyNominations><Polls /></MonthlyNominations>
      ) : tab === "recomendacoes" ? (
        <Suspense fallback={<Loading />}><Recommendations /></Suspense>
      ) : tab === "acervo" ? (
        <>
          <CurrentGame />
          <Hall/>
          <section className="card">
            <h2>Acervo do clube</h2><a href="#/listas">Listas de jogos</a>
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
            <MonthlyNominations><div className="game-grid">
              {archive.data.map((g) => (
                <GameTile key={g.id} game={g} cycle />
              ))}
            </div></MonthlyNominations>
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
        <MonthlyNominations><CatalogExplorer /></MonthlyNominations>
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
    <article className="card game-tile">
      <a className="game-tile-link" href={"#/" + (cycle ? "ciclo/" : "jogo/") + g.id}>
        <GameCover cover={d.cover} title={g.title} />
        <div>{cycle && <small className="eyebrow">{g.month}</small>}<h3>{g.title}</h3>
          <p className="muted">{g.platform} · {g.year}</p>
          {g.rating != null && <span className="badge">★ {g.rating.toFixed(1)} / 5</span>}
        </div>
      </a>
      <NominateGame game={{ provider: "club", id: g.game ?? g.id }} compact />
    </article>
  );
}
export function GamePage({
  id,
  cycle = false,
}: {
  id: string;
  cycle?: boolean;
}) {
  return <MonthlyNominations>{!cycle && id.startsWith("igdb-")
    ? <Suspense fallback={<Loading />}><ExternalGamePage key={id} id={id.slice("igdb-".length)} /></Suspense>
    : <LocalGamePage id={id} cycle={cycle} />}</MonthlyNominations>;
}
function LocalGamePage({
  id,
  cycle = false,
}: {
  id: string;
  cycle?: boolean;
}) {
  const { version, member, people, notify } = useClub(),
    query = useQuery<Cycle & { favorite?: number; wishlist?: number }> ("/" + (cycle ? "cycles/" : "games/") + id, version);
  const participants = useQuery<
    {
      member: string;
      status: keyof typeof progressNames;
      score: number | null;
    }[]
  >(cycle ? "/cycles/" + id + "/participants" : null, version);
  const [pending, setPending] = useState<{ status?: keyof typeof progressNames; score?: number }>({});
  const [saving, setSaving] = useState(false), [error, setError] = useState("");
  const lock = useRef(false);
  useEffect(() => { if (!lock.current) setPending({}); }, [participants.data]);
  const register = async (patch: { status: keyof typeof progressNames } | { score: number }) => {
    if (lock.current) return;
    const previous = pending;
    lock.current = true;
    setPending({ ...pending, ...patch });
    setSaving(true);
    setError("");
    try {
      await api("/cycles/" + id + ("status" in patch ? "/progress" : "/rating"), "PUT", patch);
      invalidateQueries("/cycles/" + id, "/cycles/current", "/cycles/" + id + "/participants", "/archive", "/club/month", "/members/" + member.id + "/history", "/retrospective", "/collection", "/recommendations");
      notify("status" in patch ? "Participação atualizada" : "Avaliação salva", "status" in patch && patch.status === "finished" ? "celebrate" : undefined);
    } catch (failure) {
      setPending(previous);
      setError((failure as Error).message);
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };
  if (query.loading && !query.data) return <Loading />;
  if (query.error && !query.data) return <ErrorBox error={query.error} retry={query.retry} />;
  const g = query.data!;
  if (!cycle && g.externalId) return <Suspense fallback={<Loading />}><ExternalGamePage key={g.externalId} id={String(g.externalId)} /></Suspense>;
  const d = json<GameDetails>(g.details, {}),
    my = participants.data?.find((p) => p.member === member.id);
  const localId = cycle ? g.game : g.id;
  return (
    <>
      <a className="back" href="#/jogos">
        ← Todos os jogos
      </a>
      <section className="card game-detail">
        <ErrorBox error={query.error} retry={query.retry} />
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
      {d.synopsis && <p className="game-brief prose">{d.synopsis}</p>}
      <div className="game-action-toolbar">
        {cycle ? <p className="muted">Este jogo já fez parte de um ciclo do Clube dos Gamers.</p> : <NominateGame game={{ provider: "club", id: localId }} status={g.nomination} />}
        <div className="game-icon-actions">
          {!cycle && <GameQuickActions id={localId} provider="club" personal={{ status: null, rating: null, favorite: !!g.favorite, wishlist: !!g.wishlist }} />}
          <Suspense fallback={null}>
            <AddToGameList iconOnly game={{ provider: "club", game: localId, title: g.title, cover: d.cover ?? null }} />
          </Suspense>
          <GameShare inCycle={cycle} game={{ provider: "club", id: localId, title: g.title }} />
        </div>
      </div>
      {cycle && <>
        {g.phase && <section className="card">
          <h2>Estado do ciclo</h2><p>{cyclePhaseLabels[g.phase]}</p>
          {g.meeting && <a href={"#/encontro/" + g.meeting}>Ver encontro deste ciclo</a>}
          {member.role === "admin" && <CycleAdministration id={id} phase={g.phase} />}
        </section>}
      </>}
      {cycle && (
        <section className="card">
          <h2>Sua participação</h2>
          <ErrorBox error={participants.error} retry={participants.retry} />
          <ErrorBox error={error} />
          <div className="game-progress-options" role="group" aria-label="Seu progresso">
            <strong>Seu progresso</strong>
            {(Object.entries(progressNames) as [keyof typeof progressNames,string][]).map(([status, label]) => (
              <button key={status} type="button" disabled={saving || participants.loading || g.phase === "closed" || g.phase === "awaiting_close"}
                aria-pressed={(pending.status ?? g.myProgress ?? my?.status ?? "new") === status}
                onClick={() => void register({ status })}>{label}</button>
            ))}
          </div>
          <div className="star-picker" role="group" aria-label="Sua avaliação no ciclo">
            {[1,2,3,4,5].map((score) => <button key={score} type="button" disabled={saving || participants.loading || g.phase === "closed"}
              aria-label={"Avaliar ciclo com " + score + (score === 1 ? " estrela" : " estrelas")}
              aria-pressed={(pending.score ?? my?.score) === score}
              className={score <= (pending.score ?? g.myRating ?? my?.score ?? 0) ? "star active" : "star"}
              onClick={() => void register({ score })}>★</button>)}
          </div>
        </section>
      )}
      <section className="card prose">
        <h2>Mais sobre o jogo</h2>
        {!d.synopsis && <p>Sinopse ainda não cadastrada.</p>}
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
      <GameResult provider="club" id={localId}/>
      <h2>Conversas sobre o jogo</h2>
      <Feed filter={"game=" + (cycle ? g.game : g.id)} />
    </>
  );
}
export function Polls() {
  const { version } = useClub(),
    polls = usePaged<Poll>("/polls", version);
  const monthly = polls.data.filter((poll) => poll.month);
  const decisions = polls.data.filter((poll) => !poll.month);
  return (
    <>
      <h2>Escolha do mês</h2>
      <ErrorBox error={polls.error} retry={polls.retry} />
      {polls.loading && !polls.data.length ? (
        <Loading />
      ) : (
        monthly.map((p) => <PollCard key={p.id} poll={p} />)
      )}
      {!polls.loading && !polls.error && !monthly.length && (
        <Empty>As próximas escolhas do clube aparecerão aqui.</Empty>
      )}
      {decisions.length > 0 && <section aria-label="Outras votações">
        <h2>Outras votações</h2>
        {decisions.map((p) => <PollCard key={p.id} poll={p} />)}
      </section>}
      {polls.more && (
        <button
          className="secondary"
          onClick={polls.next}
          disabled={polls.busy}
        >
          Carregar decisões anteriores
        </button>
      )}
    </>
  );
}


function CycleAdministration({ id, phase }: { id: string; phase: keyof typeof cyclePhaseLabels }) {
  const { notify } = useClub();
  const next = phase === "playing" ? ["awaiting_meeting", "Marcar como aguardando encontro"] :
    phase === "awaiting_close" ? ["closed", "Encerrar ciclo"] : null;
  if (!next) return null;
  return <details><summary>{next[1]}</summary>
    <ActionForm label="Confirmar" submit={data => api("/admin/cycles/" + id + "/phase", "PUT", {
      phase: next[0], reason: data.get("reason"),
    })} done={() => {
      invalidateQueries("/cycles", "/archive", "/club/month");
      notify("Ciclo atualizado");
    }}>
      <Field name="reason" label="Motivo" required />
    </ActionForm>
  </details>;
}
