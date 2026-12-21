import { useEffect, useRef, useState } from "react";
import { rarityNames, type Rarity } from "../shared/progression";
import { api, invalidateQueries, setQueryData, useQuery } from "./api";
import { useClub } from "./context";
import { AchievementSprite } from "./achievement-icon";
import { Avatar, ErrorBox, Icon, Loading } from "./ui";
import { watchForeground } from "./foreground-refresh";
import type { FeedbackCue } from "./feedback";

type Celebration = {
  id: number; kind: "achievement" | "level" | "cosmetic";
  ref: string; title: string; details: string; description: string; xp: number;
  created: number; rarity: Rarity | null; destination: string;
};
const celebrationCue = (event: Celebration): FeedbackCue => event.kind === "achievement" ? "achievement"
  : event.kind === "cosmetic" ? "item"
  : event.kind === "level" ? "level" : "celebrate";

export function CelebrationCenter({ onActive, route }: { onActive: (value: boolean) => void; route: string }) {
  const { member, playFeedback, peopleById } = useClub();
  const meetingOpen = /^\/?encontro\//.test(route);
  const enabled = member.status === "active" && !member.disabled?.includes("journey");
  const query = useQuery<Celebration[]>(enabled ? "/celebrations" : null);
  const [queue, setQueue] = useState<Celebration[]>([]), [active, setActive] = useState<Celebration | null>(null), [retry, setRetry] = useState(0);
  const [modalOpen, setModalOpen] = useState(() => !!document.querySelector("dialog[open]"));
  const seen = useRef(new Set<number>()), feedbackRef = useRef(playFeedback);
  const displayed = useRef(new Set<number>());
  const finishing = useRef(false);
  const enteredOn = useRef<string | undefined>(undefined);
  const storageKey = "club-celebration-shown:" + member.id;
  useEffect(() => {
    try { displayed.current = new Set(JSON.parse(sessionStorage.getItem(storageKey) ?? "[]")); } catch { /* optional */ }
    return () => onActive(false);
  }, [storageKey, onActive]);
  const client = useRef<string | null>(null);
  if (!client.current) {
    try { client.current = sessionStorage.getItem("club-celebration-client") ?? crypto.randomUUID(); sessionStorage.setItem("club-celebration-client", client.current); }
    catch { client.current = crypto.randomUUID(); }
  }
  feedbackRef.current = playFeedback;
  useEffect(() => {
    const update = () => setModalOpen(!!document.querySelector("dialog[open]"));
    document.addEventListener("clube-dialog-change", update);
    update();
    return () => document.removeEventListener("clube-dialog-change", update);
  }, []);
  useEffect(() => {
    if (!query.data) return;
    setQueue((previous) => {
      const fresh = query.data!.filter((event) => !seen.current.has(event.id));
      fresh.forEach((event) => seen.current.add(event.id));
      return fresh.length ? [...previous, ...fresh] : previous;
    });
  }, [query.data]);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const stop = watchForeground(async () => {
      const next = await api<Celebration[]>("/celebrations", "GET", undefined, controller.signal);
      if (!controller.signal.aborted) setQueryData<Celebration[]>("/celebrations", previous =>
        previous && previous.length === next.length && previous.every((event, index) => event.id === next[index].id) ? previous : next);
    }, 90_000, "celebrations:" + member.id);
    return () => { controller.abort(); stop(); };
  }, [enabled, member.id]);
  useEffect(() => {
    const event = queue[0];
    if (meetingOpen || !event || active || finishing.current) return;
    let current = true;
    api<{ claimed: boolean }>("/celebrations/" + event.id + "/claim", "PUT", { client: client.current }).then(({ claimed }) => {
      if (!current) return;
      if (!claimed) {
        window.setTimeout(() => { if (current) setRetry((value) => value + 1); }, 65000);
        return;
      }
      setQueue((items) => items.filter((item) => item.id !== event.id));
      if (displayed.current.has(event.id)) {
        finish(event);
        return;
      }
      enteredOn.current = undefined;
      onActive(true);
      setActive(event);
    }).catch(() => {
      window.setTimeout(() => { if (current) { setRetry((value) => value + 1); invalidateQueries("/celebrations"); } }, 5000);
    });
    return () => { current = false; };
  }, [queue[0]?.id, active?.id, retry, meetingOpen]);
  useEffect(() => {
    if (!active) return;
    if (enteredOn.current !== undefined && enteredOn.current !== route) { finish(active); return; }
    if (modalOpen || meetingOpen) return;
    if (!displayed.current.has(active.id)) {
      enteredOn.current = route;
      displayed.current.add(active.id);
      try { sessionStorage.setItem(storageKey, JSON.stringify([...displayed.current].slice(-64))); } catch { /* optional */ }
      feedbackRef.current(celebrationCue(active));
    }
    const timer = window.setTimeout(() => finish(active), 4500);
    return () => window.clearTimeout(timer);
  }, [active?.id, modalOpen, route, meetingOpen]);


  function finish(event: Celebration) {
    if (finishing.current) return;
    finishing.current = true;
    void api("/celebrations/" + event.id + "/ack", "PUT", { client: client.current }).catch(() => {
      // Let the existing foreground poll retry. Never replay the reward.
      seen.current.delete(event.id);
    }).finally(() => {
      finishing.current = false;
      onActive(false);
      setActive(null);
      setRetry(value => value + 1);
    });
  }
  if (!active || modalOpen || meetingOpen || (enteredOn.current !== undefined && enteredOn.current !== route)) return null;
  const badge = active.kind === "achievement";
  return <aside className={"celebration-toast celebration-rarity-" + (active.rarity ?? "common")} aria-label="Recompensa">
    <div className="celebration-art" aria-hidden="true">{badge ? <AchievementSprite code={active.ref} size={40} recent /> : <Avatar person={peopleById.get(member.id)} />}</div>
    <div className="celebration-copy" aria-live="polite">
      <small>{badge ? rarityNames[active.rarity ?? "common"] : active.kind === "level" ? "SUBIU DE NÍVEL" : active.kind === "cosmetic" ? "NOVO VISUAL" : "CONQUISTA DO CLUBE"}</small>
      <a href={active.destination} onClick={() => finish(active)} title={badge ? active.description : active.details}>
        <strong>{active.title}</strong>
      </a>
      {active.xp > 0 && <b>+{active.xp} XP</b>}
    </div>
    <button type="button" className="icon-button celebration-close" aria-label="Fechar celebração" onClick={() => finish(active)}><Icon name="close" /></button>
    <span className="celebration-duration" aria-hidden="true" />
  </aside>;
}

const preferenceLabels: Record<string, { title: string; detail: string }> = {
  "catalog.playing": { title: "Status Jogando", detail: "Compartilha no feed ao iniciar um jogo." },
  "catalog.finished": { title: "Zerar um jogo", detail: "Ao registrar que terminou um jogo da IGDB." },
  "cycle.played": { title: "Começar o jogo do mês", detail: "Ao atualizar sua participação no jogo do mês." },
  "cycle.finished": { title: "Zerar o jogo do mês", detail: "Ao concluir o jogo do mês." },
  achievement: { title: "Desbloquear conquista", detail: "Conquistas liberadas pela sua progressão." },
  level: { title: "Subir de nível", detail: "Mudanças de nível e marcos cosméticos." },
  list: { title: "Compartilhar uma lista", detail: "Quando uma lista sua se torna visível ao clube." },
  meeting: { title: "Confirmar presença", detail: "Compartilha seu RSVP em um encontro." },
};
type Preference = { kind: keyof typeof preferenceLabels; enabled: boolean };
export function SocialPrivacySettings() {
  const { member, version } = useClub(), query = useQuery<Preference[]>("/activity/preferences", version);
  const paused = member.disabled?.includes("social");
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState("");
  return <section className="card social-preferences">
    <h2>Privacidade</h2><h3>Compartilhamento automático</h3>
    <p className="muted">Tudo começa desativado. Escolha quais marcos podem aparecer no feed privado do clube.</p>
    {paused && <p className="muted">A administração pausou o compartilhamento. Você ainda pode desativar suas preferências.</p>}
    {query.loading && !query.data && <Loading />}
    <ErrorBox error={query.error ?? error} retry={query.retry} />
    {(query.data ?? []).map((item) => <label className="social-preference" key={item.kind}>
      <input type="checkbox" checked={item.enabled} disabled={busy === item.kind || paused && !item.enabled} onChange={async (event) => {
        const enabled = event.currentTarget.checked;
        setBusy(item.kind); setError("");
        try { await api("/activity/preferences", "PUT", { kind: item.kind, enabled }); invalidateQueries("/activity/preferences"); }
        catch (failure) { setError((failure as Error).message); }
        finally { setBusy(null); }
      }} />
      <span><strong>{preferenceLabels[item.kind]?.title ?? item.kind}</strong><small>{preferenceLabels[item.kind]?.detail}</small></span>
    </label>)}
    <a className="text-button" href={"#/perfil/" + member.id + "/publicacoes/salvas"}>Ver publicações salvas</a>
  </section>;
}
