import { useState } from "react";
import type { EarnedBadge } from "../shared/progression";
import { AchievementDetails } from "./achievement-details";
import { AchievementSprite } from "./achievement-icon";
import { Modal } from "./ui";

export function AchievementCollection({ badges, name, compact = false }: { badges: EarnedBadge[]; name: string; compact?: boolean }) {
  const [view, setView] = useState<"closed" | "all" | "detail">("closed");
  const [selected, setSelected] = useState<EarnedBadge>();
  const ordered = compact ? [...badges].sort((a, b) => b.earned - a.earned || a.code.localeCompare(b.code)) : badges;
  const limit = compact ? 6 : 8;
  const visible = ordered.slice(0, limit);
  const openBadge = (badge: EarnedBadge) => { setSelected(badge); setView("detail"); };
  const heading = <header className="profile-achievements-heading">
    <h2>Conquistas</h2>
    {((compact && badges.length > 0) || badges.length > limit) && <button className="text-button" type="button" onClick={() => setView("all")}>Ver todas</button>}
  </header>;
  const icons = <div className="profile-achievement-grid">
    {visible.map((badge) => <button className="achievement-button profile-achievement-button" type="button"
      key={badge.code} aria-label={badge.title + (badge.pinned ? " · fixada" : "")}
      title={badge.title + (badge.pinned ? " · fixada" : "")} onClick={() => openBadge(badge)}>
      <AchievementSprite code={badge.code} size={compact ? 32 : 46} />
    </button>)}
  </div>;
  return <section className={"profile-achievements" + (compact ? " profile-achievements-compact" : "")} aria-label="Conquistas">
    {heading}
    <small className="profile-achievement-count">{badges.length} {badges.length === 1 ? "desbloqueada" : "desbloqueadas"}</small>
    {badges.length > 0 && icons}
    {view !== "closed" && <Modal title={view === "all" ? "Conquistas de " + name : selected?.title ?? "Conquista"}
      close={() => setView("closed")}>
      {view === "all" ? <div className="achievement-collection-grid">
        {ordered.map((badge) => <button className="achievement-button achievement-collection-item" type="button"
          key={badge.code} onClick={() => openBadge(badge)}>
          <AchievementSprite code={badge.code} size={48} />
          <span>{badge.title}</span>
        </button>)}
      </div> : selected && <>
        <AchievementDetails badge={selected} />
        {((compact && badges.length > 0) || badges.length > limit) && <button className="text-button" type="button" onClick={() => setView("all")}>Voltar à coleção</button>}
      </>}
    </Modal>}
  </section>;
}
