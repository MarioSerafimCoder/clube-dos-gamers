import { useState } from "react";
import { bezelLevel, profileFrameMilestones, rarityNames, type PlayerProgress, type Rarity } from "../shared/progression";
import { api, date, invalidateQueries, useQuery } from "./api";
import { useClub } from "./context";
import { Empty, ErrorBox, Loading, Modal } from "./ui";
import { AchievementSprite } from "./achievement-icon";
import { AchievementDetails } from "./achievement-details";
import XpGuide from "./xp-guide";

type AchievementSort = "recent" | "rarity" | "progress";
const rarityOrder: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"];

export default function Journey() {
  const { version, member } = useClub();
  const progress = useQuery<PlayerProgress>("/progression", version);
  const [guide, setGuide] = useState(false);
  const [category, setCategory] = useState("all");
  const [rarity, setRarity] = useState<Rarity | "all">("all");
  const [status, setStatus] = useState<"all" | "earned" | "locked">("all");
  const [sort, setSort] = useState<AchievementSort>("recent");
  const [selected, setSelected] = useState<PlayerProgress["badges"][number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle(code: string) {
    if (!progress.data || busy) return;
    const old = progress.data.pinned;
    const codes = old.includes(code) ? old.filter((value) => value !== code) : [...old, code];
    setBusy(true);
    setError("");
    try {
      await api("/progression/featured", "PUT", { codes });
      invalidateQueries("/progression", `/members/${member.id}/featured`, `/members/${member.id}/achievements`, `/members/${member.id}/progress-summary`);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (progress.loading && !progress.data) return <Loading />;
  if (progress.error || !progress.data) return <ErrorBox error={progress.error} retry={progress.retry} />;
  const { xp, level, nextLevel, badges, pinned, rewards } = progress.data;
  const nextReward = level.level < bezelLevel ? { level: bezelLevel, name: "Moldura de nível" } :
    profileFrameMilestones.find((milestone) => milestone.level > level.level);
  const featured = pinned.flatMap((code) => badges.filter((badge) => badge.code === code && badge.earned));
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
  const nearGoal = badges.filter(badge => !badge.earned && badge.progress > 0 && badge.target > badge.progress)
    .sort((a, b) => b.progress / b.target - a.progress / a.target)[0];
  const recent = [...badges.filter((badge) => badge.earned).map((badge) => ({ ...badge, earned: badge.earned! })), ...rewards]
    .sort((a, b) => b.earned - a.earned).slice(0, 15);

  return <>
    <h2>Conquistas</h2>
    <section className={"card journey-level" + (level.level >= bezelLevel ? " journey-frame" : "")}>
      <h2>Nível {level.level} · {level.title}</h2>
      <p>{xp.toLocaleString("pt-BR")} XP</p>
      {nextLevel && <progress value={xp - level.xp} max={nextLevel.xp - level.xp} aria-label="Experiência até o próximo nível" />}
      <p className="muted">{nextLevel ? (nextLevel.xp - xp) + " XP para o nível " + nextLevel.level : "Nível máximo alcançado"}</p>
      {nextReward && <p>{nextReward.name} no nível {nextReward.level}</p>}
      {nearGoal && <div className="journey-near-goal">
        <AchievementSprite code={nearGoal.code} size={36} />
        <span><strong>Próxima conquista</strong><small>{nearGoal.title} · {nearGoal.progress}/{nearGoal.target}</small><progress value={nearGoal.progress} max={nearGoal.target} aria-label={nearGoal.title} /></span>
      </div>}
      <button type="button" className="text-button" onClick={() => setGuide(true)}>Como ganhar XP?</button>
      {guide && <XpGuide level={level.level} close={() => setGuide(false)} />}
    </section>
    <ErrorBox error={error} />
    <section className="card">
      <h3>Em destaque</h3>
      <p className="muted">{featured.length} de 3 em destaque. Abra uma conquista obtida para editar seus destaques.</p>
      {featured.length > 0 && <div className="row journey-featured">
        {featured.map((badge) => <button type="button" className="secondary" key={badge.code}
          onClick={() => setSelected(badge)}><AchievementSprite code={badge.code} size={36} />{badge.title}</button>)}
      </div>}
    </section>
    <section className="card" aria-label="Galeria de conquistas">
      <header className="journey-achievements-heading">
        <h3>Suas conquistas</h3>
        <p className="muted">{earnedCount} de {badges.length} conquistas</p>
      </header>
      <div className="tabs journey-shortcuts" aria-label="Situação das conquistas">
        <button type="button" aria-pressed={status === "earned"} onClick={() => setStatus("earned")}>Obtidas</button>
        <button type="button" aria-pressed={status === "all"} onClick={() => setStatus("all")}>Todas</button>
      </div>
      <details className="disclosure journey-filter-panel">
        <summary>Filtros{[category !== "all", rarity !== "all", status === "locked", sort !== "recent"].some(Boolean) ? " aplicados" : ""}</summary>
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
        <button type="button" className="secondary" onClick={() => {
          setCategory("all"); setRarity("all"); setStatus("all"); setSort("recent");
        }}>Limpar filtros</button>
      </details>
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
    </section>
    <details className="card disclosure">
      <summary>Histórico de XP</summary>
      {!recent.length && <Empty>As recompensas desbloqueadas aparecerão aqui.</Empty>}
      {recent.map((reward, index) => <div className="list-row row between" key={reward.title + index}>
        <span className="row">{"code" in reward && typeof reward.code === "string" && <AchievementSprite code={reward.code} size={42} />}{reward.title}</span>
        <small>{date(reward.earned)} · {reward.xp>0?"+":""}{reward.xp} XP</small>
      </div>)}
    </details>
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
