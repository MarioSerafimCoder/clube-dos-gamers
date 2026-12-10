import { useEffect, useRef, useState } from "react";
import { api, date, invalidateQueries, json, useQuery, type Poll, type PollDetails } from "./api";
import { useClub } from "./context";
import { ActionForm, ErrorBox, GameCover, Loading, Modal } from "./ui";
import { NominateGame, NominationPicker, useMonthlyNominations } from "./nomination";

export function PollCard({ poll: p }: { poll: Poll }) {
  const monthly = useMonthlyNominations();
  const now = Date.now() / 1000,
    open = now >= p.opens && now < p.closes,
    closed = now >= p.closes,
    useMonthly = Boolean(p.month && open && monthly && (monthly.data?.id === p.id || monthly.data === undefined && monthly.loading));
  const { version, games, member, notify } = useClub(),
    path = "/polls/" + p.id,
    byId = useQuery<PollDetails>(useMonthly ? null : path, version),
    results = useMonthly ? monthly! : byId,
    [nominate, setNominate] = useState(false),
    [manual, setManual] = useState(false), [revealing, setRevealing] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [optimisticVote, setOptimisticVote] = useState<number | undefined>();
  const voteLock = useRef(false);
  useEffect(() => { setOptimisticVote(undefined); }, [results.data]);
  const total = (results.data?.totalVotes ?? 0) + (optimisticVote !== undefined && !results.data?.myVote ? 1 : 0),
    selected = optimisticVote ?? results.data?.myVote,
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
    if (voteLock.current) return;
    voteLock.current = true;
    setOptimisticVote(n);
    setError("");
    setBusy(true);
    try {
      await api("/polls/" + p.id + "/vote", "PUT", { nomination: n });
      invalidateQueries(path, ...(p.month ? ["/polls/monthly", "/club/month"] : []));
      notify("Voto registrado. Você pode alterá-lo até o encerramento.");
    } catch (e) {
      setOptimisticVote(undefined); setError((e as Error).message);
    } finally {
      voteLock.current = false; setBusy(false);
    }
  }
  return (
    <section className="card poll-card">
      <small className="eyebrow">
        {results.data?.draw_state === "complete" || results.data?.draw_state === "preserved" ? "RESULTADO DO SORTEIO"
          : results.data?.draw_state === "needs_admin" ? "INTERVENÇÃO ADMINISTRATIVA"
          : closed
          ? "VOTAÇÃO ENCERRADA"
          : open
            ? "VOTAÇÃO ABERTA"
            : "PRÓXIMA VOTAÇÃO"}
      </small>
      <h2>{p.title}</h2>
      <p className="muted small">
        {closed ? "Encerrada em " : "Encerra em "}{date(p.closes)}
      </p>
      {closed && p.month && <p>Empates na posição de corte podem levar mais de três jogos ao sorteio.</p>}
      {closed && !p.month && results.data?.tied && !winner && <p>Empate. A administração confirma o vencedor.</p>}
      <ErrorBox error={results.error} retry={results.retry} />
      <ErrorBox error={error} />
      {results.loading && <Loading />}
      {open && results.data && <p className="muted small">{results.data.options.filter((item) => item.member === member.id).length}/3 indicações utilizadas</p>}
      {revealing && <div className="winner-reveal" role="status"><span>JOGO DO MÊS</span><strong>{games.find((game) => game.id === winner)?.title ?? ""}</strong></div>}
      {results.data?.draw_state === "needs_admin" && <section className="poll-admin-resolution">
        <p>Não houve candidatos para este sorteio. A administração precisa escolher o jogo do mês.</p>
        {member.role === "admin" && <button className="secondary" onClick={() => setManual(true)}>Escolher jogo do mês</button>}
      </section>}
      {results.data?.options.map((n) => (
        <div className={"poll-option " + (winner === n.game ? "poll-winner " : "") + (finalists.includes(n.game) ? "poll-finalist" : "")} key={n.id}>
          <div className="row between">
            <div className="poll-candidate">
              <GameCover cover={json<{cover?: string}>(n.details, {}).cover} title={n.title} />
              <div><a href={"#/jogo/" + n.game}><strong>{n.title ?? games.find((g) => g.id === n.game)?.title ?? "Jogo #" + n.game}</strong></a>
                <small className="muted">Indicado por {n.memberNickname ? "@" + n.memberNickname : n.memberName}</small>
              </div>
            </div>
            <strong>
              {n.total + (optimisticVote === n.id ? 1 : 0) - (optimisticVote !== undefined && results.data?.myVote === n.id ? 1 : 0)} votos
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
          {finalists.includes(n.game) && <span className="badge">Finalista do sorteio</span>}
          {open && (
            <div className="row poll-actions"><button
              className={selected === n.id ? "confirmed" : "secondary"}
              disabled={busy}
              aria-pressed={selected === n.id}
              onClick={() => vote(n.id)}
            >
              {selected === n.id ? "Voto enviado" : "Votar neste jogo"}
            </button>{n.member === member.id && results.data && <NominateGame game={{ provider: "club", id: n.game }} details={results.data} compact />}</div>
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
      {open && results.data && (
        <button className="primary" onClick={() => setNominate(true)}>
          Indicar um jogo
        </button>
      )}
      {nominate && results.data && <NominationPicker details={results.data} close={() => setNominate(false)} />}
      {manual && <Modal title="Escolher jogo do mês" close={() => setManual(false)} className="club-dialog">
        <ActionForm label="Registrar jogo" submit={(form) => api(path + "/winner", "PUT", { game: Number(form.get("game")) })}
          done={() => { setManual(false); invalidateQueries(path, "/polls", "/cycles/current", "/club/month"); }}>
          <label>Jogo do mês<select name="game" required>
            <option value="">Escolher no catálogo do clube</option>
            {games.map((game) => <option key={game.id} value={game.id}>{game.title}</option>)}
          </select></label>
        </ActionForm>
      </Modal>}
    </section>
  );
}
