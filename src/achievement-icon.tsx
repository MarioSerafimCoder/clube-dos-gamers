import type { CSSProperties } from "react";
import { achievementIcon } from "../shared/achievement-icons";

export function AchievementSprite({
  code, locked = false, recent = false, size = 56, className = "",
}: {
  code: string;
  locked?: boolean;
  recent?: boolean;
  size?: number;
  className?: string;
}) {
  const item = achievementIcon(code);
  if (!item) return null;
  const style = { "--achievement-size": size + "px" } as CSSProperties;
  return <span className={[
    "achievement-icon",
    "achievement-rarity-" + item.rarity,
    locked ? "is-locked" : "is-earned",
    recent ? "is-recent" : "",
    className,
  ].filter(Boolean).join(" ")} style={style} role="img" aria-label={item.title}>
    <img src={item.path} width="128" height="128" alt="" loading="lazy" decoding="async" draggable={false} />
  </span>;
}

export const AchievementIcon = AchievementSprite;
