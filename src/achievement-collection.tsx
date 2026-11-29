import { useState } from "react";
import type { EarnedBadge } from "../shared/progression";
import { AchievementDetails } from "./achievement-details";
import { AchievementSprite } from "./achievement-icon";
import { Modal } from "./ui";

export function AchievementCollection({ badges, name }: { badges: EarnedBadge[]; name: string }) {
  const [view, setView] = useState<"closed" | "all" | "detail">("closed");
  const [selected, setSelected] = useState<EarnedBadge>();
  const visible = badges.slice(0, 8);
  const openBadge = (badge: EarnedBadge) => { setSelected(badge); setView("detail"); };
  return <section className="profile-achievements" aria-label="Conquistas">
    <header className="profile-achievements-heading">
      <div><h2>Conquistas</h2><small>{badges.length} desbloqueadas</small></div>
      {badges.length > 8 && <button className="text-button" type="button" onClick={() => setView("all")}>Ver todas</button>}
    </header>
    {badges.length ? <div className="profile-achievement-grid">
      {visible.map((badge) => <button className="achievement-button profile-achievement-button" type="button"
        key={badge.code} aria-label={badge.title + (badge.pinned ? " · fixada" : "")}
        title={badge.title + (badge.pinned ? " · fixada" : "")} onClick={() => openBadge(badge)}>
        <AchievementSprite code={badge.code} size={46} />
      </button>)}
    </div> : <p className="muted">As conquistas desbloqueadas aparecerão aqui.</p>}
    {view !== "closed" && <Modal title={view === "all" ? "Conquistas de " + name : selected?.title ?? "Conquista"}
      close={() => setView("closed")}>
      {view === "all" ? <div className="achievement-collection-grid">
        {badges.map((badge) => <button className="achievement-button achievement-collection-item" type="button"
          key={badge.code} onClick={() => openBadge(badge)}>
          <AchievementSprite code={badge.code} size={48} />
          <span>{badge.title}</span>
        </button>)}
      </div> : selected && <>
        <AchievementDetails badge={selected} />
        {badges.length > 8 && <button className="text-button" type="button" onClick={() => setView("all")}>Voltar à coleção</button>}
      </>}
    </Modal>}
  </section>;
}
