import { useEffect, useRef, useState } from "react";
import { rarityNames, type Rarity } from "../shared/progression";
import { reactionInfo, type ReactionKind } from "../shared/social";
import { api, invalidateQueries, useQuery, type Person } from "./api";
import { useClub } from "./context";
import { AchievementSprite } from "./achievement-icon";
import { Avatar, ErrorBox, GameCover, Icon, Loading } from "./ui";
import type { FeedbackCue } from "./feedback";

type Celebration = {
  id: number; kind: "achievement" | "mission" | "challenge" | "level" | "cosmetic";
  ref: string; title: string; details: string; description: string; xp: number;
  created: number; rarity: Rarity | null; destination: string;
};
const celebrationCue = (event: Celebration): FeedbackCue => event.kind === "achievement" ? "achievement"
  : event.kind === "mission" ? "mission" : event.kind === "cosmetic" ? "item"
  : event.kind === "level" ? "level" : "celebrate";

export function CelebrationCenter() {
  const { member, people, playFeedback } = useClub();
  const query = useQuery<Celebration[]>(member.status === "active" ? "/celebrations" : null);
  const [queue, setQueue] = useState<Celebration[]>([]), [active, setActive] = useState<Celebration | null>(null), [retry, setRetry] = useState(0);
  const seen = useRef(new Set<number>()), feedbackRef = useRef(playFeedback);
  const client = useRef<string | null>(null);
  if (!client.current) {
    try { client.current = sessionStorage.getItem("club-celebration-client") ?? crypto.randomUUID(); sessionStorage.setItem("club-celebration-client", client.current); }
    catch { client.current = crypto.randomUUID(); }
  }
  feedbackRef.current = playFeedback;
  useEffect(() => {
    if (!query.data) return;
    setQueue((previous) => {
      const fresh = query.data!.filter((event) => !seen.current.has(event.id));
      fresh.forEach((event) => seen.current.add(event.id));
      return fresh.length ? [...previous, ...fresh] : previous;
    });
  }, [query.data]);
  useEffect(() => {
    if (member.status !== "active") return;
    const poll = () => { if (document.visibilityState === "visible") invalidateQueries("/celebrations"); };
    const timer = window.setInterval(poll, 30000);
    document.addEventListener("visibilitychange", poll);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", poll); };
  }, [member.id, member.status]);
  useEffect(() => {
    const event = queue[0];
    if (!event || active) return;
    let current = true;
    api<{ claimed: boolean }>("/celebrations/" + event.id + "/claim", "PUT", { client: client.current }).then(({ claimed }) => {
      if (!current) return;
      if (!claimed) {
        window.setTimeout(() => { if (current) setRetry((value) => value + 1); }, 65000);
        return;
      }
      setActive(event);
      setQueue((items) => items.filter((item) => item.id !== event.id));
      feedbackRef.current(celebrationCue(event));
    }).catch(() => {
      window.setTimeout(() => { if (current) { setRetry((value) => value + 1); invalidateQueries("/celebrations"); } }, 5000);
    });
    return () => { current = false; };
  }, [queue[0]?.id, active?.id, retry]);
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => finish(active), 4500);
    return () => window.clearTimeout(timer);
  }, [active?.id]);
  if (!active) return null;
  const badge = active.kind === "achievement";
  function finish(event: Celebration) {
    api("/celebrations/" + event.id + "/ack", "PUT", { client: client.current }).then(() => setActive((current) => current?.id === event.id ? null : current)).catch(() => {
      setActive((current) => current?.id === event.id ? null : current);
      seen.current.delete(event.id);
      setQueue((items) => [event, ...items.filter((item) => item.id !== event.id)]);
      window.setTimeout(() => { setRetry((value) => value + 1); invalidateQueries("/celebrations"); }, 5000);
    });
  }
  return <aside className={"celebration-toast celebration-rarity-" + (active.rarity ?? "common")} role="status" aria-live="polite" onClick={() => { location.hash = active.destination; finish(active); }}>
    <div className="celebration-art" aria-hidden="true">{badge ? <AchievementSprite code={active.ref} size={64} recent /> : <Avatar person={people.find((person) => person.id === member.id)} size="large" expression="celebrate" />}</div>
    <div className="celebration-copy">
      <small>{badge ? rarityNames[active.rarity ?? "common"] : active.kind === "level" ? "SUBIU DE NÍVEL" : active.kind === "cosmetic" ? "NOVO VISUAL" : "CONQUISTA DO CLUBE"}</small>
      <strong>{active.title}</strong>
      <span>{badge ? active.description : active.details}</span>
      {active.xp > 0 && <b>+{active.xp} XP</b>}
    </div>
    <button type="button" className="icon-button celebration-close" aria-label="Fechar celebração" onClick={(event) => { event.stopPropagation(); finish(active); }}><Icon name="close" /></button>
    <span className="celebration-duration" aria-hidden="true" />
  </aside>;
}

type PlayingEntry = Person & { game: number; externalId: number; gameTitle: string; platform: string; year: number; cover?: string | null; updated: number };
export function PlayingNow() {
  const { version } = useClub(), query = useQuery<PlayingEntry[]>("/playing-now", version);
  if (query.loading && !query.data) return <section className="card playing-now"><Loading label="Carregando quem está jogando" /></section>;
  if (query.error || !query.data?.length) return null;
  return <section className="card playing-now" aria-label="Jogando agora">
    <div className="row between"><h2>Jogando agora</h2><small className="muted">status declarado</small></div>
    <div className="playing-now-list">{query.data.map((person) => <article className="playing-now-person" key={person.id}>
      <Avatar person={person} />
      <span className="playing-now-copy"><a className="playing-now-member" href={"#/perfil/" + person.id}>{person.name}</a>
        <a className="playing-now-game" href={"#/jogo/igdb-" + person.externalId} title={person.gameTitle + " · " + person.platform}>
          <span className="playing-now-cover">{person.cover ? <GameCover title={person.gameTitle} cover={person.cover} /> : <Icon name="game" />}</span><span>{person.gameTitle}</span>
        </a>
      </span>
    </article>)}</div>
  </section>;
}

const preferenceLabels: Record<string, { title: string; detail: string }> = {
  "catalog.playing": { title: "Status Jogando", detail: "Compartilha no feed ao iniciar e mostra seu jogo atual em Jogando agora." },
  "catalog.finished": { title: "Zerar um jogo", detail: "Ao registrar que terminou um jogo da IGDB." },
  "cycle.played": { title: "Começar o jogo do mês", detail: "Ao atualizar sua participação no jogo do mês." },
  "cycle.finished": { title: "Zerar o jogo do mês", detail: "Ao concluir o jogo do mês." },
  achievement: { title: "Desbloquear conquista", detail: "Conquistas liberadas pela sua progressão." },
  mission: { title: "Concluir missão", detail: "Missões individuais ou do clube." },
  challenge: { title: "Criar ou concluir desafio", detail: "Atividades de desafios que você participa." },
  level: { title: "Subir de nível", detail: "Mudanças de nível e marcos cosméticos." },
  list: { title: "Compartilhar uma lista", detail: "Quando uma lista sua se torna visível ao clube." },
  meeting: { title: "Confirmar presença", detail: "Compartilha seu RSVP em um encontro." },
};
type Preference = { kind: keyof typeof preferenceLabels; enabled: boolean };
export function SocialPrivacySettings() {
  const { version } = useClub(), query = useQuery<Preference[]>("/activity/preferences", version);
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState("");
  return <section className="card social-preferences">
    <h2>Compartilhamento automático</h2>
    <p className="muted">Tudo começa desativado. Escolha quais marcos podem aparecer no feed privado do clube.</p>
    {query.loading && !query.data && <Loading />}
    <ErrorBox error={query.error ?? error} retry={query.retry} />
    {(query.data ?? []).map((item) => <label className="social-preference" key={item.kind}>
      <input type="checkbox" checked={item.enabled} disabled={busy === item.kind} onChange={async (event) => {
        const enabled = event.currentTarget.checked;
        setBusy(item.kind); setError("");
        try { await api("/activity/preferences", "PUT", { kind: item.kind, enabled }); invalidateQueries("/activity/preferences"); }
        catch (failure) { setError((failure as Error).message); }
        finally { setBusy(null); }
      }} />
      <span><strong>{preferenceLabels[item.kind]?.title ?? item.kind}</strong><small>{preferenceLabels[item.kind]?.detail}</small></span>
    </label>)}
    <a className="text-button" href="#/salvos">Ver publicações salvas</a>
  </section>;
}

export function ReactionPicker({
  selected, counts, members, disabled, onSelect,
}: {
  selected: ReactionKind | null; counts: Record<string, number>; members: { kind: string; name: string }[];
  disabled?: boolean; onSelect: (kind: ReactionKind | null) => void;
}) {
  const active = (Object.entries(counts) as [ReactionKind, number][]).filter(([, count]) => count > 0);
  const names = active.flatMap(([kind]) => members.filter((person) => person.kind === kind).map((person) => person.name));
  const glyph = (kind: ReactionKind) => <svg className={"reaction-glyph reaction-glyph-" + kind} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
    {kind === "nostalgia" ? <><path d="M3 4h10v2h2v6h-4l-2-2H7l-2 2H1V6h2z" /><path d="M4 6h1v3H4zm-1 1h3v1H3zm7-1h1v1h-1zm2 2h1v1h-1z" /></>
      : kind === "masterpiece" ? <path d="M7 1h2v3h2v2h3v2h-2v2h-1v3H9v2H7v-2H5v-3H4V8H2V6h3V4h2z" />
        : kind === "respect" ? <><path d="M4 2h8v2h2v4h-2v2h-3v2h3v2h2v2H2v-2h2v-2h3v-2H4V8H2V4h2z" /><path d="M1 4h2v4H1zm12 0h2v4h-2z" /></>
          : <><path d="M3 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2h-2v-2H8v2H6v2H3v-3h2v-2h2V7H5V5H3z" /><path d="M4 4h2v2H4zm6 6h2v2h-2z" /></>
    }
  </svg>;
  return <details className="reaction-picker">
    <summary className={selected ? "text-button selected" : "text-button"} aria-label="Escolher reação" title={names.join(", ") || "Adicionar reação"}>
      {selected ? <>{glyph(selected)} {reactionInfo[selected].label}</> : "Reagir"}{active.length > 0 && <small>{active.reduce((sum, [, value]) => sum + value, 0)}</small>}
    </summary>
    <div className="reaction-options" role="group" aria-label="Reações">
      {(Object.keys(reactionInfo) as ReactionKind[]).map((kind) => <button type="button" key={kind} disabled={disabled} aria-pressed={selected === kind} title={reactionInfo[kind].label} onClick={(event) => {
        onSelect(selected === kind ? null : kind);
        const details = event.currentTarget.closest("details"); if (details) details.open = false;
      }}>{glyph(kind)}{reactionInfo[kind].label}<small>{counts[kind] ?? 0}</small></button>)}
    </div>
  </details>;
}
