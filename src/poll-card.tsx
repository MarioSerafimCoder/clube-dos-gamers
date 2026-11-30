import { lazy, Suspense, useState } from "react";
import { api, date, invalidateQueries, useQuery, type Game, type Poll, type PollDetails } from "./api";
import { useClub } from "./context";
import { ActionForm, Empty, ErrorBox, Field, GameCover, Loading, Modal, TextArea } from "./ui";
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
