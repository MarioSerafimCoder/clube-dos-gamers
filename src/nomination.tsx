import { useState } from "react";
import { api, invalidateQueries, useQuery, type Poll, type PollDetails } from "./api";
import { useClub } from "./context";
import { ErrorBox } from "./ui";

export function NominateGame({ game, compact = false }: {
  game: { provider: "club" | "igdb"; id: number };
  compact?: boolean;
}) {
  const { version, member, notify } = useClub();
  const polls = useQuery<Poll[]>("/polls", version);
  const poll = polls.data?.find((item) => item.opens <= Date.now() / 1000 && item.closes > Date.now() / 1000 && item.month);
  const path = poll ? "/polls/" + poll.id : null;
  const result = useQuery<PollDetails>(path, version);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [replace, setReplace] = useState("");
  const options = result.data?.options ?? [];
  const match = options.find((item) => game.provider === "club"
    ? item.game === game.id
    : item.externalId === game.id);
  const mine = options.filter((item) => item.member === member.id);
  const maxed = mine.length >= 3;

  async function submit() {
    if (!poll || busy) return;
    setBusy(true); setError("");
    try {
      if (match?.member === member.id) {
        await api(`/polls/${poll.id}/nominations/${match.id}`, "DELETE");
        notify("Indicação removida. A vaga está disponível novamente.");
      } else {
        const local = game.provider === "igdb"
          ? await api<{ id: number }>("/catalog/import", "POST", { externalId: game.id })
          : { id: game.id };
        if (maxed) {
          if (!replace) throw new Error("Escolha qual indicação você quer substituir.");
          await api(`/polls/${poll.id}/nominations/${replace}`, "PUT", { game: local.id });
          setReplace("");
        } else {
          await api(`/polls/${poll.id}/nominations`, "POST", { game: local.id });
        }
        notify("Jogo indicado para o próximo sorteio.");
      }
      invalidateQueries("/polls", "/polls/" + poll.id, "/club/month");
    } catch (cause) {
      setError((cause as Error).message);
    } finally { setBusy(false); }
  }

  if (polls.loading) return null;
  if (polls.error) return <ErrorBox error={polls.error} retry={polls.retry} />;
  if (!poll) return <a className="text-button" href="#/jogos/votacoes">Indicações encerradas · ver votações</a>;
  if (result.loading && !result.data) return null;
  if (result.error) return <ErrorBox error={result.error} retry={result.retry} />;
  if (!result.data) return null;
  const label = match
    ? match.member === member.id ? "Remover minha indicação" : "Indicado por outro integrante"
    : maxed ? "Substituir uma indicação" : "Indicar para o próximo mês";
  return <div className={"nominate-action " + (compact ? "compact" : "")}>
    {maxed && !match && <label>Indicação que será substituída
      <select value={replace} onChange={(event) => setReplace(event.target.value)} aria-label="Indicação que será substituída">
        <option value="">Escolha qual substituir</option>
        {mine.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}
      </select>
    </label>}
    <button type="button" className={match?.member === member.id ? "text-button" : "secondary"}
      disabled={busy || (Boolean(match && match.member !== member.id)) || (maxed && !match && !replace)}
      onClick={() => void submit()} aria-label={match?.member !== member.id && match ? "Este jogo já foi indicado por outro integrante" : label}>
      {busy ? "Salvando…" : label}
    </button>
    {match?.member !== member.id && match && <small className="muted">Indicado por {match.memberNickname ? "@" + match.memberNickname : match.memberName}</small>}
    {error && <ErrorBox error={error} />}
  </div>;
}
