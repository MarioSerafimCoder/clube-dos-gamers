import { useEffect, useRef, useState } from "react";
import { bezelLevel, crownLevel, rarityNames, type PlayerProgress, type Rarity } from "../shared/progression";
import type { MissionProgress } from "../shared/missions";
import { api, date, invalidateQueries, useQuery } from "./api";
import { useClub } from "./context";
import { Empty, ErrorBox, Loading, Modal } from "./ui";
import { AchievementSprite } from "./achievement-icon";
import { AchievementDetails } from "./achievement-details";
import { achievementIcon } from "../shared/achievement-icons";

type AchievementSort = "recent" | "rarity" | "progress";
const rarityOrder: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"];

export default function Journey() {
  const { version, notify, member } = useClub();
  const progress = useQuery<PlayerProgress>("/progression", version);
  const missions = useQuery<{ now: number; items: MissionProgress[] }>("/missions", version);
  const [tab, setTab] = useState<"badges" | "missions" | "history">("badges");
  const [category, setCategory] = useState("all");
  const [rarity, setRarity] = useState<Rarity | "all">("all");
  const [status, setStatus] = useState<"all" | "earned" | "locked">("all");
  const [sort, setSort] = useState<AchievementSort>("recent");
  const [selected, setSelected] = useState<PlayerProgress["badges"][number] | null>(null);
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
          const badge = unlocked.length ? achievementIcon(unlocked[0]) : undefined;
          notify(missions.length ? "Missão concluída!" : badge ? `${badge.title} · +${badge.xp} XP` : "Conquista desbloqueada!",
            "celebrate", missions.length ? "mission" : "achievement", missions.length ? undefined : unlocked[0]);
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
      invalidateQueries("/progression", "/members/" + member.id + "/featured", "/members/" + member.id + "/achievements");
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
  const earnedCount = badges.filter((badge) => badge.earned).length;
  const shown = badges.filter((badge) =>
    (category === "all" || badge.category === category) &&
    (rarity === "all" || badge.rarity === rarity) &&
    (status === "all" || (status === "earned" ? Boolean(badge.earned) : !badge.earned)),
  ).sort((a, b) => {
    if (sort === "rarity") return rarityOrder.indexOf(b.rarity) - rarityOrder.indexOf(a.rarity) || (b.earned ?? 0) - (a.earned ?? 0);
    if (sort === "progress") return b.progress / b.target - a.progress / a.target || rarityOrder.indexOf(b.rarity) - rarityOrder.indexOf(a.rarity);
    return (b.earned ?? 0) - (a.earned ?? 0) || a.title.localeCompare(b.title, "pt-BR");
  });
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
      <header className="journey-achievements-heading">
        <div><h2>Suas conquistas</h2><p className="muted">{earnedCount} de {badges.length} disponíveis · {pinned.length} de 3 em destaque</p></div>
      </header>
      <div className="journey-filters">
        <label>Categoria<select value={category} onChange={(event) => setCategory(event.currentTarget.value)}>
          <option value="all">Todas</option>{categories.map((value) => <option key={value}>{value}</option>)}
        </select></label>
        <label>Raridade<select value={rarity} onChange={(event) => setRarity(event.currentTarget.value as Rarity | "all")}>
          <option value="all">Todas</option>{rarityOrder.map((value) => <option key={value} value={value}>{rarityNames[value]}</option>)}
        </select></label>
        <label>Situação<select value={status} onChange={(event) => setStatus(event.currentTarget.value as typeof status)}>
          <option value="all">Todas</option><option value="earned">Desbloqueadas</option><option value="locked">Bloqueadas</option>
        </select></label>
        <label>Ordenar<select value={sort} onChange={(event) => setSort(event.currentTarget.value as AchievementSort)}>
          <option value="recent">Data de desbloqueio</option><option value="rarity">Raridade</option><option value="progress">Progresso</option>
        </select></label>
      </div>
      {!shown.length && <Empty>Nenhuma conquista neste filtro.</Empty>}
      <div className="achievement-gallery">
        {shown.map((badge) => <button className={"achievement-tile achievement-rarity-" + badge.rarity} type="button"
          key={badge.code} onClick={() => setSelected(badge)} aria-label={badge.title + (badge.earned ? " · desbloqueada" : " · bloqueada")}>
          <AchievementSprite code={badge.code} size={64} locked={!badge.earned}
            recent={Boolean(badge.earned && Date.now() / 1000 - badge.earned < 120)} />
          <strong>{badge.title}</strong>
          <small>{rarityNames[badge.rarity]}</small>
          {!badge.earned && <progress value={badge.progress} max={badge.target} aria-label={"Progresso de " + badge.title} />}
        </button>)}
      </div>
    </section>}
    {tab === "missions" && <section className="card">
      <h2>Missões da semana</h2>
      <ErrorBox error={missions.error} retry={missions.retry} />
      {missions.loading && <Loading />}
      {missions.data?.items.map((item) => <article className="journey-item" key={item.code}>
        <small>{item.collective ? "Em grupo" : "Pessoal"} · {item.xp} XP</small>
        <h3>{item.title}</h3><p>{item.description}</p>
        <progress value={item.progress} max={item.target} aria-label={"Progresso da missão " + item.title} />
        <small>{item.rewardEarned ? "Concluída" : item.progress + "/" + item.target} · Até {date(item.ends)}</small>
      </article>)}
    </section>}
    {tab === "history" && <section className="card">
      <h2>Histórico recente</h2>
      {!recent.length && <Empty>As recompensas desbloqueadas aparecerão aqui.</Empty>}
      {recent.map((reward, index) => <div className="list-row row between" key={reward.title + index}>
        <span className="row">{"code" in reward && typeof reward.code === "string" && <AchievementSprite code={reward.code} size={42} />}{reward.title}</span>
        <small>{date(reward.earned)} · +{reward.xp} XP</small>
      </div>)}
    </section>}
    {selected && <Modal title={selected.title} close={() => setSelected(null)}>
      <AchievementDetails badge={selected}>
        {selected.earned && <button type="button" className="secondary" aria-pressed={pinned.includes(selected.code)}
          disabled={busy || (!pinned.includes(selected.code) && pinned.length >= 3)} onClick={() => void toggle(selected.code)}>
          {pinned.includes(selected.code) ? "Tirar dos destaques" : "Destacar no perfil"}
        </button>}
      </AchievementDetails>
    </Modal>}
  </>;
}
