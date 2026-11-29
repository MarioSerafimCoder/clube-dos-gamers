import type { ReactNode } from "react";
import { rarityNames, type BadgeProgress, type EarnedBadge } from "../shared/progression";
import { date } from "./api";
import { AchievementSprite } from "./achievement-icon";

export function AchievementDetails({
  badge, children,
}: { badge: BadgeProgress | EarnedBadge; children?: ReactNode }) {
  const earned = badge.earned !== null;
  return <div className="achievement-details">
    <AchievementSprite code={badge.code} size={104} locked={!earned} recent={Boolean(earned && Date.now() / 1000 - badge.earned! < 120)} />
    <div>
      <p>{badge.description}</p>
      <p className="achievement-meta">
        <span className={"achievement-rarity-label achievement-rarity-" + badge.rarity}>{rarityNames[badge.rarity]}</span>
        <span>{badge.xp} XP</span>
        {earned && <span>Desbloqueada em {date(badge.earned!)}</span>}
      </p>
      {!earned && "progress" in badge && <div className="achievement-progress-detail">
        <progress value={badge.progress} max={badge.target} aria-label={"Progresso de " + badge.title} />
        <small>{badge.progress} de {badge.target}</small>
      </div>}
      {children}
    </div>
  </div>;
}
