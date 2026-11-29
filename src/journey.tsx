import { useEffect, useRef, useState } from "react";
import { bezelLevel, crownLevel, rarityNames, type PlayerProgress } from "../shared/progression";
import type { MissionProgress } from "../shared/missions";
import { api, date, invalidateQueries, useQuery } from "./api";
import { useClub } from "./context";
import { Empty, ErrorBox, Loading } from "./ui";
import { AchievementIcon } from "./achievement-icon";

export default function Journey() {
  const { version, notify, member } = useClub();
  const progress = useQuery<PlayerProgress>("/progression", version);
  const missions = useQuery<{ now: number; items: MissionProgress[] }>("/missions", version);
  const [tab, setTab] = useState<"badges" | "missions" | "history">("badges");
  const [filter, setFilter] = useState("all");
  const [showEarned, setShowEarned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lastLevel = useRef<number | null>(null);
  useEffect(() => {
    if (!progress.data) return;
    const reached = progress.data.level.level;
    const previous = lastLevel.current;
    lastLevel.current = reached;
    if (previous === null || reached <= previous) return;
    const unlocked = (previous < crownLevel && reached >= crownLevel) || (previous < bezelLevel && reached >= bezelLevel);
    notify(unlocked ? "Novo item cosmético disponível!" : "Você chegou ao nível " + reached, "celebrate", unlocked ? "item" : "level");
  }, [progress.data]);

  useEffect(() => {
    const controller = new AbortController();
    api<{ unlocked: string[]; missions: string[] }>("/progression/sync", "POST", {}, controller.signal)
      .then(({ unlocked, missions }) => {
        if (unlocked.length || missions.length) {
          invalidateQueries("/progression", "/missions", "/progression/cosmetics");
          notify(missions.length ? "Missão concluída!" : "Conquista desbloqueada!", "celebrate", missions.length ? "mission" : "achievement", missions.length ? undefined : unlocked[0]);
        }
      })
      .catch((failure) => {
        if (failure.name !== "AbortError") setError(failure.message);
      });
    return () => controller.abort();
  }, []);

  async function toggle(code: string) {
    if (!progress.data || busy) return;
    const old = progress.data.pinned;
    const codes = old.includes(code) ? old.filter((value) => value !== code) : [...old, code];
    setBusy(true);
    setError("");
    try {
      await api("/progression/featured", "PUT", { codes });
      invalidateQueries("/progression", "/members/" + member.id + "/featured");
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (progress.loading && !progress.data) return <Loading />;
  if (progress.error || !progress.data) return <ErrorBox error={progress.error} retry={progress.retry} />;
  const { xp, level, nextLevel, badges, pinned, rewards } = progress.data;
  const categories = [...new Set(badges.map((badge) => badge.category))];
  const shown = badges.filter((badge) => (filter === "all" || badge.category === filter) && (!showEarned || badge.earned));
  const recent = [...badges.filter((badge) => badge.earned).map((badge) => ({ ...badge, earned: badge.earned! })), ...rewards]
    .sort((a, b) => b.earned - a.earned).slice(0, 15);

  return <>
    <section className={"card journey-level" + (level.level >= bezelLevel ? " journey-frame" : "")}>
      <h2>Nível {level.level} · {level.title}</h2>
      <p>{xp.toLocaleString("pt-BR")} XP</p>
      {nextLevel && <progress value={xp - level.xp} max={nextLevel.xp - level.xp} aria-label="Experiência até o próximo nível" />}
      <p className="muted">{nextLevel ? (nextLevel.xp - xp) + " XP para o nível " + nextLevel.level : "Nível máximo alcançado"}</p>
      <p>{level.level >= crownLevel ? "Coroa disponível no editor" : "Coroa no nível " + crownLevel}
        {level.level < bezelLevel && " · Moldura no nível " + bezelLevel}</p>
    </section>
    <div className="tabs">
      <button aria-pressed={tab === "badges"} onClick={() => setTab("badges")}>Conquistas</button>
      <button aria-pressed={tab === "missions"} onClick={() => setTab("missions")}>Missões</button>
      <button aria-pressed={tab === "history"} onClick={() => setTab("history")}>Histórico de XP</button>
    </div>
    <ErrorBox error={error} />
    {tab === "badges" && <section className="card">
      <h2>Suas conquistas</h2>
      <p className="muted">{badges.filter((badge) => badge.earned).length} desbloqueadas · {pinned.length} de 3 em destaque</p>
      <div className="journey-filters">
        <label>Categoria
          <select value={filter} onChange={(event) => setFilter(event.currentTarget.value)}>
            <option value="all">Todas</option>
            {categories.map((category) => <option key={category}>{category}</option>)}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={showEarned} onChange={(event) => setShowEarned(event.currentTarget.checked)} />
          Só desbloqueadas
        </label>
      </div>
      {!shown.length && <Empty>Nenhuma conquista neste filtro.</Empty>}
      {shown.map((badge) => <article className="journey-item" key={badge.code}>
        <div className="row journey-badge-heading">
          <AchievementIcon code={badge.code} size={68} locked={!badge.earned}
            recent={Boolean(badge.earned && Date.now() / 1000 - badge.earned < 120)} />
          <h3>{badge.title}</h3>
        </div>
        <p>{badge.description}</p>
        <small>{rarityNames[badge.rarity]} · {badge.xp} XP · {badge.earned ? date(badge.earned) : badge.progress + "/" + badge.target}</small>
        {!badge.earned && <progress value={badge.progress} max={badge.target} aria-label={"Progresso de " + badge.title} />}
        {badge.earned && <button type="button" className="text-button" aria-pressed={pinned.includes(badge.code)}
          disabled={busy || (!pinned.includes(badge.code) && pinned.length >= 3)} onClick={() => void toggle(badge.code)}>
          {pinned.includes(badge.code) ? "Tirar dos destaques" : "Destacar no perfil"}
        </button>}
      </article>)}
    </section>}
    {tab === "missions" && <section className="card">
      <h2>Missões da semana</h2>
      <ErrorBox error={missions.error} retry={missions.retry} />
      {missions.loading && <Loading />}
      {missions.data?.items.map((item) => <article className="journey-item" key={item.code}>
        <small>{item.collective ? "Em grupo" : "Pessoal"} · {item.xp} XP</small>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
        <progress value={item.progress} max={item.target} aria-label={"Progresso da missão " + item.title} />
        <small>{item.rewardEarned ? "Concluída" : item.progress + "/" + item.target} · Até {date(item.ends)}</small>
      </article>)}
    </section>}
    {tab === "history" && <section className="card">
      <h2>Histórico recente</h2>
      {!recent.length && <Empty>As recompensas desbloqueadas aparecerão aqui.</Empty>}
      {recent.map((reward, index) => <div className="list-row row between" key={reward.title + index}>
        <span className="row">{"code" in reward && typeof reward.code === "string" && <AchievementIcon code={reward.code} size={42} />}{reward.title}</span>
        <small>{date(reward.earned)} · +{reward.xp} XP</small>
      </div>)}
    </section>}
  </>;
}
