import { useGameOptions } from "./game-options";
import { createContext, useEffect, lazy, Suspense, useContext, useRef, useState, type ReactNode } from "react";
import { api, invalidateQueries, json, useQuery, type Game, type GameDetails, type NominationStatus, type PollDetails } from "./api";
import { useClub } from "./context";
import { ErrorBox, GameCover, Icon, Loading, Modal } from "./ui";

const CatalogSearch = lazy(() => import("./catalog").then((module) => ({ default: module.CatalogSearch })));
const monthlyPath = "/polls/monthly";
const NominationContext = createContext<ReturnType<typeof useQuery<PollDetails | null>> | null>(null);

export function MonthlyNominations({ children }: { children: ReactNode }) {
  const { version } = useClub();
  const query = useQuery<PollDetails | null>(monthlyPath, version);
  return <NominationContext.Provider value={query}>{children}</NominationContext.Provider>;
}

export function useMonthlyNominations() {
  return useContext(NominationContext);
}

type GameReference = { provider: "club" | "igdb"; id: number; title?: string; year?: number; platform?: string;
  platformIds?: number[]; drawParent?: number };
function previewPath(game: GameReference) {
  const params = new URLSearchParams();
  if (game.title) params.set("title", game.title.slice(0, 250));
  if (game.year) params.set("year", String(game.year));
  if (game.platformIds?.length) params.set("platforms", game.platformIds.slice(0, 80).join(","));
  if (game.drawParent) params.set("parent", String(game.drawParent));
  return "/catalog/games/" + game.id + "/nomination?" + params;
}

export function NominateGame({ game, compact = false, catalogCard = false, details, status, inspect = false, onSaved }: {
  game: GameReference;
  compact?: boolean;
  catalogCard?: boolean;
  details?: PollDetails;
  status?: NominationStatus;
  inspect?: boolean;
  onSaved?: () => void;
}) {
  const { member, notify, version } = useClub();
  const query = useMonthlyNominations();
  const poll = details ?? query?.data;
  const options = poll?.options ?? [];
  const inspectExternal = inspect && game.provider === "igdb";
  const preview = useQuery<NominationStatus>(inspectExternal && game.platformIds ? previewPath(game) : null, version);
  const eligibility = preview.data ?? status;
  const normalize = (value?: string) => value?.trim().toLowerCase();
  const match = eligibility?.entry ? options.find(item => item.id === eligibility.entry?.id) : options.find((item) => game.provider === "club" ? item.game === game.id :
    item.externalId === game.id || (item.externalId === null && item.year === game.year &&
      normalize(item.title) === normalize(game.title) && normalize(item.platform) === normalize(game.platform)));
  const mine = options.filter((item) => item.member === member.id);
  const isMine = match?.member === member.id;
  const maxed = mine.length >= 3;
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const submitting = useRef(false);
  const [optimisticSelected, setOptimisticSelected] = useState<boolean | null>(null);
  useEffect(() => { if (!submitting.current) setOptimisticSelected(null); }, [poll]);

  async function submit(replacement?: number) {
    if (!poll || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setOptimisticSelected(!isMine);
    setError("");
    const path = `/polls/${poll.id}/nominations`;
    try {
      if (isMine && match) {
        await api(`${path}/${match.id}`, "DELETE");
        notify("Indicação removida");
      } else {
        const local = game.provider === "igdb"
          ? await api<{ id: number }>("/catalog/import", "POST", { externalId: game.id })
          : { id: game.id };
        await api(replacement ? `${path}/${replacement}` : path, replacement ? "PUT" : "POST", { game: local.id });
        notify("Jogo indicado para o próximo sorteio");
      }
      setReplace(false);
      onSaved?.();
    } catch (cause) {
      setOptimisticSelected(null); setError((cause as Error).message);
    } finally {
      invalidateQueries("/polls/" + poll.id, "/nominations", "/games/" + game.id, "/catalog/games/" + game.id + "/nomination", ...(poll.month ? [monthlyPath, "/club/month"] : []));
      submitting.current = false;
      setBusy(false);
    }
  }

  if (!details && query?.error) return compact ? null : <ErrorBox error={query.error} retry={query.retry} />;
  if ((inspect || status) && preview.error) return <ErrorBox error={preview.error} retry={preview.retry} />;
  if (inspectExternal && !isMine && !eligibility) return preview.loading
    ? <Loading label="Verificando elegibilidade" />
    : <small className="muted">Compatibilidade ainda não verificada.</small>;
  if (!isMine && eligibility?.reason && eligibility.reason !== "As indicações estão encerradas.")
    return <div className="nominate-action"><p className="nomination-status">{eligibility.reason}</p>
      {poll && !compact && <small className="muted">{mine.length}/3 minhas indicações</small>}
    </div>;
  if (!poll || poll.status !== "open" || poll.closes <= Date.now() / 1000) {
    if (compact || details || query?.loading) return null;
    return <a className="text-button" href="#/clube">Acompanhar indicações na central do clube</a>;
  }
  const label = isMine ? "Remover minha indicação" : maxed ? "Substituir uma indicação" :
    compact ? catalogCard ? "Indicar para sorteio" : "Indicar" : poll.month ? "Indicar para o próximo mês" : "Indicar nesta votação";
  return <div className={"nominate-action" + (compact ? " compact" : "")}>
    {match && !isMine ? <small className="nomination-status">{poll.month ? "Este jogo já foi indicado por outro membro e está participando do próximo sorteio." : "Já indicado por " + (match.memberNickname ? "@" + match.memberNickname : match.memberName)}</small> :
      <button type="button" aria-pressed={optimisticSelected ?? isMine} className={(optimisticSelected ?? isMine) ? "text-button selected" : compact ? "secondary" : "primary"}
        aria-haspopup={maxed && !isMine ? "dialog" : undefined}
        aria-busy={busy} disabled={busy || preview.loading || (!details && query?.loading)}
        onClick={() => maxed && !isMine ? setReplace(true) : void submit()}>
        {catalogCard ? <><Icon name={(optimisticSelected ?? isMine) ? "check" : maxed ? "reload" : "plus"} width="16" height="16" /><span>{busy ? optimisticSelected ? "Indicado · salvando…" : "Removendo…" : label}</span></> : busy ? optimisticSelected ? "✓ Indicado · salvando…" : "Removendo…" : label}
      </button>}
    {!compact && <small className="muted" aria-live="polite">{mine.length}/3 minhas indicações</small>}
    {!replace && <ErrorBox error={error} />}
    {replace && <Modal title="Substituir indicação" close={() => { setReplace(false); setError(""); }}
      className="club-dialog">
      <p className="muted">Escolha qual jogo sai das suas três indicações.</p>
      <div className="nomination-replacements">{mine.map((item) =>
        <button className="secondary" disabled={busy || query?.loading} key={item.id} onClick={() => void submit(item.id)}>{item.title}</button>
      )}</div>
      <ErrorBox error={error} />
    </Modal>}
  </div>;
}

export function NominationPicker({ details, close }: { details?: PollDetails; close: () => void }) {
  const { version, member } = useClub();
  const query = useMonthlyNominations();
  const poll = details ?? query?.data;
  const open = !!poll && poll.status === "open" && poll.opens <= Date.now() / 1000 && poll.closes > Date.now() / 1000;
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [selected, setSelected] = useState<Game | null>(null);
  const games = useGameOptions(open, version);
  const options = games.items;
  const nomineeId = selected?.id ?? "";
  const saved = useQuery<import("../shared/collection").CollectionPage>(open && !member.disabled?.includes("personal") ? "/collection?filter=want&counts=0" : null);
  const mine = poll?.options.filter(option => option.member === member.id) ?? [];
  return <Modal title={mine.length >= 3 ? "Gerenciar minhas 3 indicações" : "Indicar um jogo"} close={close} className="club-dialog">
    {!details && <ErrorBox error={query?.error} retry={query?.retry} />}
    <ErrorBox error={games.error} retry={games.retry} />
    {!details && query?.error && !open ? null : !poll && query?.loading ? <Loading /> : !open ? <p>As indicações estão encerradas.</p> : <>
      {mine.length > 0 && <><h3>Minhas indicações</h3><ul>{mine.map(option => <li key={option.id} className="list-row nomination-preview"><GameCover title={option.title} cover={json<GameDetails>(option.details, {}).cover} allowProxy={false} /><span>{option.title}</span><NominateGame game={{ provider: "club", id: option.game }} details={poll} compact /></li>)}</ul>
        {mine.length >= 3 && <p>Escolha um novo jogo para substituir uma indicação.</p>}</>}
      <ErrorBox error={saved.error} retry={saved.retry} />
      {!!saved.data?.items.length && <details><summary>Indicar do meu Quero jogar</summary>{saved.data.items.map((game) => <div className="list-row nomination-preview" key={game.id}><GameCover title={game.title} cover={game.cover ?? undefined} allowProxy={false} /><span>{game.title}</span><NominateGame game={{ provider: game.provider, id: game.id, title: game.title }} details={details} compact onSaved={close} /></div>)}</details>}
      {games.loading && !options.length && <Loading label="Carregando jogos" />}
      <label>Jogo do catálogo
        <select value={nomineeId} onChange={(event) => setSelected(options.find((game) => game.id === Number(event.target.value)) ?? null)}>
          <option value="">Escolher um jogo</option>
          {selected && !options.some((game) => game.id === nomineeId) && <option value={nomineeId}>{selected.title}</option>}
          {options.map((game) => <option key={game.id} value={game.id}>{game.title}</option>)}
        </select>
      </label>
      {games.next && <button type="button" className="text-button" disabled={games.loading} onClick={games.load}>Carregar mais jogos</button>}
      {selected && <NominateGame key={selected.id} game={{ provider: "club", id: selected.id }} details={details} onSaved={close} />}
      <details onToggle={(event) => setCatalogOpen(event.currentTarget.open)}>
        <summary>Buscar jogo na IGDB</summary>
        {catalogOpen && <Suspense fallback={<Loading />}><CatalogSearch onImport={setSelected} /></Suspense>}
      </details>
    </>}
  </Modal>;
}
