import "./monthly-game.css";
import { GameMedia } from "./game-media";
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
import { GameReturn } from "./game-return";
import { usePaged } from "./paged";
import {
  ActionForm,
  Avatar,
  Empty,
  ErrorBox,
  Field,
  GameCover,
  Icon,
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
    [filterReset, setFilterReset] = useState(0),
    archive = usePaged<Cycle>(tab === "acervo" ? "/archive" + filters : null, version);
  return (
    <>
      <h1>Jogos</h1>
      <nav className="tabs games-tabs" aria-label="Seções de jogos">
        <a href="#/jogos/explorar" aria-current={tab === "explorar" || tab === "catalogo" || tab === "recomendacoes" ? "page" : undefined}>
          Explorar
        </a>
        <a href="#/jogos/acervo" aria-current={tab === "acervo" ? "page" : undefined}>
          Acervo do clube
        </a>
        <a href="#/jogos/votacoes" aria-current={tab === "votacoes" ? "page" : undefined}>Escolha do mês</a>
      </nav>
      {(tab === "explorar" || tab === "catalogo" || tab === "recomendacoes") && <div className="row journal-actions">
        <a className="button secondary" href={"#/perfil/" + member.id + "/acervo"}>Meus jogos</a>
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
            <h2>Estante do clube</h2><a href="#/listas">Listas</a>
            <ActionForm
              key={filterReset}
              label="Filtrar acervo"
              submit={async (d) => {
                const q = new URLSearchParams();
                for (const key of ["platform", "genre", "year"])
                  if (d.get(key)) q.set(key, String(d.get(key)));
                setFilters(q.size ? "?" + q : "");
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
            {filters && <div className="row between archive-filter-summary"><span>{[...new URLSearchParams(filters).values()].join(" · ")}</span><button className="text-button" type="button" onClick={() => { setFilters(""); setFilterReset(value => value + 1); }}>Limpar filtros</button></div>}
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
          {!archive.loading && !archive.error && !archive.data.length && (
            <Empty action={<a className="button secondary" href="#/jogos/explorar">Explorar jogos</a>}>Nenhum jogo neste filtro.</Empty>
          )}
          {archive.more && (
            <button
              className="secondary"
              disabled={archive.busy}
              onClick={archive.next}
            >
              Carregar mais jogos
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
    <article className={"card game-tile" + (cycle ? " archive-media-tile" : "")}>
      <a className="game-tile-link" href={"#/" + (cycle ? "ciclo/" : "jogo/") + g.id}>
        {cycle ? <GameMedia platform={g.platform} cover={d.cover} title={g.title} /> : <GameCover cover={d.cover} title={g.title} />}
        <div>{cycle && g.month && <small className="eyebrow">{formatCycleMonth(g.month)}</small>}<h3>{g.title}</h3>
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
  const { version, member, notify, peopleById } = useClub(),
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
  if (query.error && !query.data) return <><GameReturn /><ErrorBox error={query.error} retry={query.retry} /></>;
  const g = query.data!;
  if (!cycle && g.externalId) return <Suspense fallback={<Loading />}><ExternalGamePage key={g.externalId} id={String(g.externalId)} /></Suspense>;
  const d = json<GameDetails>(g.details, {}),
    my = participants.data?.find((p) => p.member === member.id);
  const localId = cycle ? g.game : g.id;
  const scenes = [...new Set([d.banner, ...(Array.isArray(d.artworks) ? d.artworks : []), ...(Array.isArray(d.screenshots) ? d.screenshots : [])])]
    .filter((url): url is string => typeof url === "string" && /^https:\/\//i.test(url) && url !== d.cover).slice(0, 3);

  const selectedProgress = pending.status ?? g.myProgress ?? my?.status ?? "new";
  const stage = !g.phase || g.phase === "playing" ? 0 : g.phase === "closed" ? 2 : 1;
  const progressIcons = { new: "bookmark", playing: "game", tried: "dpad", finished: "flag", skip: "close" } as const;
  return (
    <div className={cycle ? "monthly-game-page" : undefined}>
      <GameReturn />
      {cycle ? <section className="card monthly-hero">
        {scenes[0] && <div className="monthly-landscape" key={scenes[0]}><img src={scenes[0]} alt="" referrerPolicy="no-referrer" decoding="async" onError={event => { event.currentTarget.parentElement!.hidden = true; }} /></div>}
        <header className="monthly-label"><span>Jogo do mês</span><time dateTime={g.month}>{formatCycleMonth(g.month)}</time></header>
        <ErrorBox error={query.error} retry={query.retry} />
        <div className="monthly-hero-body">
          <div className="monthly-official-cover"><GameCover cover={d.cover} title={g.title} priority /></div>
          <div className="monthly-heading"><h1>{g.title}</h1><p className="monthly-platform"><span aria-hidden="true" className="monthly-media-icon"><GameMedia platform={g.platform} title={g.title} /></span>{[g.platform, g.year].filter(Boolean).join(" · ")}</p>
            <div className="monthly-tags">{g.genre && <span>{g.genre}</span>}{d.developer && <small>{d.developer}</small>}</div>
            {d.synopsis && <p className="monthly-hero-summary">{d.synopsis}</p>}
          </div>
        </div>
      </section> : <>
      <section className="card game-detail">
        <ErrorBox error={query.error} retry={query.retry} />
        <GameCover cover={d.cover} title={g.title} />
        <div>
          <small className="eyebrow">
            {"CATÁLOGO DO CLUBE"}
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
      </>}
      {cycle && (
        <section className="card monthly-participation">
          <h2><Icon name="game" /> Meu progresso</h2>
          {g.phase === "closed" ? <p>O mês foi encerrado. Confira sua participação registrada.</p> : g.phase === "awaiting_close" ? <p>O progresso está encerrado.</p> : <p>Como está sua aventura?</p>}
          <ErrorBox error={participants.error} retry={participants.retry} />
          <ErrorBox error={error} />
          <div className="game-progress-options" role="group" aria-label="Seu progresso">
            {(Object.entries(progressNames) as [keyof typeof progressNames,string][]).map(([status, label]) => (
              <button key={status} type="button" disabled={saving || participants.loading || g.phase === "closed" || g.phase === "awaiting_close"}
                aria-pressed={(pending.status ?? g.myProgress ?? my?.status ?? "new") === status}
                onClick={() => void register({ status })}><Icon name={progressIcons[status]} /><span>{label}</span>{selectedProgress === status && <Icon name="check" className="progress-check" />}</button>
            ))}
          </div>
          <p className="monthly-progress-caption" role="status">Seu progresso: <strong>{progressNames[selectedProgress]}</strong></p>
          <p className="monthly-rating-label">Minha nota do mês <strong>{(pending.score ?? g.myRating ?? my?.score) != null ? (pending.score ?? g.myRating ?? my?.score) + "/5" : "Sem nota"}</strong></p>
          <div className="star-picker" role="group" aria-label="Minha nota do mês">
            {[1,2,3,4,5].map((score) => <button key={score} type="button" disabled={saving || participants.loading || g.phase === "closed"}
              aria-label={"Avaliar ciclo com " + score + (score === 1 ? " estrela" : " estrelas")}
              aria-pressed={(pending.score ?? g.myRating ?? my?.score) === score}
              className={score <= (pending.score ?? g.myRating ?? my?.score ?? 0) ? "star active" : "star"}
              onClick={() => void register({ score })}><Icon name="star" /></button>)}
          </div>
        </section>
      )}
      {cycle && (
        <section className="card monthly-players">
          <h2>Quem está jogando</h2>
          <p className="muted">{g.participants} de {g.activeMembers} integrantes participando</p>
          {participants.data?.map((p) => (
            <div className="list-row" key={p.member}>
              <a href={"#/perfil/" + p.member}>
                <Avatar person={peopleById.get(p.member)} /> {peopleById.get(p.member)?.name ?? "Integrante"}
              </a>
              <span className="badge">{progressNames[p.status]}</span>
            </div>
          ))}
          {!participants.loading && !participants.error && !participants.data?.length && (
            <p className="muted">Seja a primeira pessoa a participar.</p>
          )}
        </section>
      )}
      {cycle && <>
        {g.phase && <section className="card monthly-cycle">
          <h2>Etapa do mês</h2><p className="cycle-status"><span aria-hidden="true" />{cyclePhaseLabels[g.phase]}</p>
          <ol className="cycle-track" aria-label="Etapas do ciclo">
            {["Jogando", "Encontro e veredito", "Concluído"].map((label, index) => <li key={label} data-complete={index <= stage} aria-current={index === stage ? "step" : undefined}><span aria-hidden="true">{index < stage ? "✓" : index + 1}</span>{label}</li>)}
          </ol>
          {g.meeting && <a href={"#/encontro/" + g.meeting}>Ver encontro deste ciclo</a>}
        </section>}
      </>}
      <section className="card prose">
        <h2>Mais sobre o jogo</h2>
        {cycle && (d.synopsis ? <p>{d.synopsis}</p> : <p>Sinopse ainda não cadastrada.</p>)}
        {cycle && scenes.length > 0 && <div className="monthly-scenes"><h3>Imagens do jogo</h3><div className="monthly-scene-grid">{scenes.map((url, index) => <img key={url} src={url} alt={"Imagem do jogo " + (index + 1)} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true; }} />)}</div></div>}
        {d.trivia && (
          <>
            <h3>Você sabia?</h3>
            <p>{d.trivia}</p>
          </>
        )}
        <h3>Como jogar legalmente</h3>
        <p>{d.legal || "As informações serão adicionadas pelo clube."}</p>
      </section>
      <div className="game-action-toolbar">
        {!cycle && <NominateGame game={{ provider: "club", id: localId }} status={g.nomination} />}
        <div className="game-icon-actions">
          {!cycle && <GameQuickActions id={localId} provider="club" personal={{ status: null, rating: null, favorite: !!g.favorite, wishlist: !!g.wishlist }} />}
          <Suspense fallback={null}>
            <AddToGameList iconOnly={!cycle} game={{ provider: "club", game: localId, title: g.title, cover: d.cover ?? null }} />
          </Suspense>
          <GameShare inCycle={cycle} showLabel={cycle} game={{ provider: "club", id: localId, title: g.title }} />
        </div>
      </div>
      {cycle && member.role === "admin" && g.phase && <section className="card monthly-cycle">
        <h2>Administração do mês</h2>
        <CycleAdministration id={id} phase={g.phase} />
      </section>}
      <GameResult provider="club" id={localId}/>
      <h2>Conversas sobre o jogo</h2>
      <Feed filter={"game=" + (cycle ? g.game : g.id)} emptyMessage="Ainda não há conversas. Compartilhe suas impressões sobre o jogo pelo menu Criar." />
    </div>
  );
}
export function Polls() {
  const { version } = useClub(),
    polls = usePaged<Poll>("/polls", version);
  const now = Date.now() / 1000;
  const isOpen = (poll: Poll) => poll.opens <= now && poll.closes > now;
  const monthly = polls.data.filter((poll) => poll.month);
  const decisions = polls.data.filter((poll) => !poll.month);
  const openDecisions = decisions.filter(isOpen);
  const otherDecisions = decisions.filter(poll => !isOpen(poll));
  return (
    <>
      <h2>Escolha do mês</h2>
      <ErrorBox error={polls.error} retry={polls.retry} />
      {polls.loading && !polls.data.length ? (
        <Loading />
      ) : (
        monthly.filter(isOpen).map((p) => <PollCard key={p.id} poll={p} />)
      )}
      {openDecisions.length > 0 && <section aria-label="Outras votações abertas">
        <h2>Outras votações abertas</h2>
        {openDecisions.map((p) => <PollCard key={p.id} poll={p} />)}
      </section>}
      {monthly.filter(poll => !isOpen(poll)).map((p) => <PollCard key={p.id} poll={p} />)}
      {!polls.loading && !polls.error && !monthly.length && (
        <Empty>As próximas escolhas do clube aparecerão aqui.</Empty>
      )}
      {otherDecisions.length > 0 && <section aria-label="Outras votações">
        <h2>Outras votações</h2>
        {otherDecisions.map((p) => <PollCard key={p.id} poll={p} />)}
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


function formatCycleMonth(month: string) {
  const [year, number] = month.split("-").map(Number);
  if (!year || !number || number > 12) return month;
  return new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, number - 1, 1))).replace(" de ", " / ").replace(".", "");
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
      invalidateQueries("/cycles", "/cycles/" + id, "/cycles/current", "/archive", "/club/month");
      notify("Ciclo atualizado");
    }}>
      <Field name="reason" label="Motivo" required />
    </ActionForm>
  </details>;
}
