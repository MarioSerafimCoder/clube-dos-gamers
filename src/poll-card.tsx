import { lazy, Suspense, useEffect, useState } from "react";
import { api, date, invalidateQueries, json, useQuery, type Game, type Poll, type PollDetails } from "./api";
import { useClub } from "./context";
import { ActionForm, Empty, ErrorBox, Field, GameCover, Loading, Modal } from "./ui";
import { NominateGame } from "./nomination";
const CatalogSearch = lazy(() => import("./catalog").then((module) => ({ default: module.CatalogSearch })));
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
    [nominate, setNominate] = useState(false), [catalogOpen, setCatalogOpen] = useState(false),
    [nominee, setNominee] = useState<Game | null>(null),
    [manualGame, setManualGame] = useState(""), [revealing, setRevealing] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const now = Date.now() / 1000,
    open = now >= p.opens && now < p.closes,
    closed = now >= p.closes,
    total = results.data?.totalVotes ?? 0,
    selected = results.data?.myVote,
    winner = results.data?.winner ?? p.winner;
  const finalists = json<number[]>(results.data?.finalists ?? "[]", []);
  useEffect(() => {
    if (!p.month || !results.data?.winner || !results.data.drawn_at) return;
    const key = "club-election-revealed:" + p.id + ":" + results.data.winner;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
      setRevealing(true);
      const timer = window.setTimeout(() => setRevealing(false), 2600);
      return () => window.clearTimeout(timer);
    } catch { /* The persisted result remains available without session storage. */ }
  }, [p.id, p.month, results.data?.winner, results.data?.drawn_at]);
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
        {compact && p.month ? "PRÓXIMO SORTEIO"
          : results.data?.draw_state === "complete" ? "RESULTADO DO SORTEIO"
          : results.data?.draw_state === "needs_admin" ? "INTERVENÇÃO ADMINISTRATIVA"
          : closed
          ? "VOTAÇÃO ENCERRADA"
          : open
            ? "VOTAÇÃO ABERTA"
            : "PRÓXIMA VOTAÇÃO"}
      </small>
      <h2>{compact && p.month ? p.month.slice(5) + "/" + p.month.slice(0, 4) : p.title}</h2>
      <p className="muted small">
        {compact ? "Prazo para indicar e votar: " : closed ? "Encerrada em " : "Encerra em "}{date(p.closes)}
      </p>
      {compact && <p className="poll-month-counts">{results.data?.options.length ?? p.nominations ?? 0} candidatos · Indicações utilizadas {results.data?.options.filter((item) => item.member === member.id).length ?? p.myNominations ?? 0}/3</p>}
      {closed && results.data?.tied && !winner && <p>Empate. A administração confirma o vencedor.</p>}
      <ErrorBox error={results.error} retry={results.retry} />
      <ErrorBox error={error} />
      {results.loading && <Loading />}
      {p.month && !compact && <p className="muted small">Indicações utilizadas: {results.data?.options.filter((item) => item.member === member.id).length ?? 0}/3</p>}
      {revealing && <div className="winner-reveal" role="status"><span>JOGO DO MÊS</span><strong>{games.find((game) => game.id === winner)?.title ?? ""}</strong></div>}
      {results.data?.draw_state === "needs_admin" && <section className="poll-admin-resolution">
        <p>Não houve candidatos para este sorteio. A administração precisa escolher o jogo do mês.</p>
        {member.role === "admin" && <div className="row">
          <label>Jogo do mês<select value={manualGame} onChange={(event) => setManualGame(event.target.value)}>
            <option value="">Escolher no catálogo do clube</option>{games.map((game) => <option key={game.id} value={game.id}>{game.title}</option>)}
          </select></label>
          <button className="secondary" disabled={busy || !manualGame} onClick={async () => {
            setBusy(true); setError("");
            try { await api("/polls/" + p.id + "/winner", "PUT", { game: Number(manualGame) }); invalidateQueries(path, "/polls", "/cycles/current", "/club/month"); }
            catch (cause) { setError((cause as Error).message); }
            finally { setBusy(false); }
          }}>Registrar jogo</button>
        </div>}
      </section>}
      {(compact ? results.data?.options.slice(0, 3) : results.data?.options)?.map((n, index) => (
        <div className={"poll-option " + (winner === n.game ? "poll-winner " : "") + (finalists.includes(n.game) ? "poll-finalist" : "")} key={n.id}>
          <div className="row between">
            <div className="poll-candidate">
              <GameCover cover={json<{cover?: string}>(n.details, {}).cover} title={n.title} />
              <div><a href={"#/jogo/" + n.game}><strong>{index + 1}. {n.title ?? games.find((g) => g.id === n.game)?.title ?? "Jogo #" + n.game}</strong></a>
                <small className="muted">Indicado por {n.memberNickname ? "@" + n.memberNickname : n.memberName}</small>
              </div>
            </div>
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
          {compact && finalists.includes(n.game) && <span className="badge">Finalista do sorteio</span>}
          {open && (
            <div className="row poll-actions"><button
              className={selected === n.id ? "confirmed" : "secondary"}
              disabled={busy}
              onClick={() => vote(n.id)}
            >
              {selected === n.id ? "Voto enviado" : "Votar neste jogo"}
            </button><NominateGame game={{ provider: "club", id: n.game }} compact /></div>
          )}
          {winner === n.game && (
            <span className="badge">Escolhido pelo clube</span>
          )}
          {closed && !p.month &&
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
      {compact && <a className="text-button poll-full-link" href="#/jogos/votacoes">Ver candidaturas, classificação e votação →</a>}
      {nominate && (
        <Modal
          title="Qual será a próxima aventura?"
          close={() => setNominate(false)}
        >
          <details onToggle={(event) => setCatalogOpen(event.currentTarget.open)}><summary>Buscar jogo na IGDB</summary>
            {catalogOpen && <Suspense fallback={<span className="muted">Carregando busca…</span>}><CatalogSearch onImport={setNominee} /></Suspense>}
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
          </ActionForm>
          <p className="muted">Você pode indicar até três jogos e alterar suas escolhas até o encerramento.</p>
        </Modal>
      )}
    </section>
  );
}
