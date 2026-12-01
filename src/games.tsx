import { lazy, Suspense, useState, useEffect } from "react";
import { CatalogExplorer, ExternalGamePage } from "./catalog";
import { PollCard } from "./poll-card";
import { CurrentGame } from "./current-game";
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
import { usePaged } from "./paged";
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
import { NominateGame } from "./nomination";
const Recommendations = lazy(() => import("./recommendations"));
const AddToGameList = lazy(() => import("./game-lists").then((module) => ({ default: module.AddToGameList })));
export { CurrentGame };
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
      <NominateGame game={{ provider: "club", id: cycle ? g.game : g.id }} />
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
              invalidateQueries("/cycles/" + id, "/cycles/current", "/cycles/" + id + "/participants", "/archive", "/club/month", "/members/" + member.id + "/history");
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
              invalidateQueries("/cycles/" + id, "/cycles/current", "/cycles/" + id + "/participants", "/archive", "/club/month", "/members/" + member.id + "/history");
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
