import { useEffect, useEffectEvent } from "react";
import { api, invalidateQueries } from "./api";
import type { Member } from "../shared/contracts";
import type { ClubContext } from "./context";
import { playerLevel } from "../shared/progression";

export function useProgressionFeedback(member: Member | null, notify: ClubContext["notify"]) {
  const id = member?.id;
  const initialXp = member?.xp;
  const announce = useEffectEvent(notify);
  const enabled = member?.status === "active" && !member.disabled?.includes("journey");
  useEffect(() => {
    if (!id || !enabled) return;
    const controller = new AbortController();
    let xp = initialXp, refreshTimer: number | undefined;
    let previous = 0, activeMs = 0, activePending = false, activeDone = false;
    const refresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(async () => {
        if (document.hidden || !navigator.onLine) return;
        try {
          const result = await api<{ xp: number }>("/progression/summary", "GET", undefined, controller.signal);
          if (controller.signal.aborted || !Number.isFinite(result.xp) || (xp !== undefined && result.xp < xp)) return;
          const increase = xp === undefined ? 0 : result.xp - xp;
          if (increase > 0) {
            const next = playerLevel(result.xp);
            const leveled = next.level > playerLevel(xp!).level;
            const message = leveled && next.level === 100
              ? `Nível máximo alcançado · ${next.title} · +${increase} XP`
              : leveled ? `Nível ${next.level} · +${increase} XP` : `+${increase} XP`;
            announce(message, leveled ? "celebrate" : undefined, leveled ? next.level === 100 ? "max-level" : "level" : "confirm");
          }
          xp = result.xp;
          invalidateQueries("/members/" + id + "/progress-summary", "/progression", "/progression/xp", "/progression/cosmetics");
        } catch { /* Gameplay continues if the XP summary is unavailable. */ }
      }, 420);
    };
    const day = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
    const storageKey = "clube-active-xp:" + id;
    try { activeDone = localStorage.getItem(storageKey) === day(); } catch { /* Browser storage is optional. */ }
    let activeDay = day();
    const pause = () => { previous = 0; };
    const interact = (event: Event) => {
      if (!event.isTrusted || activePending || document.hidden) return;
      const today = day();
      if (today !== activeDay) {
        activeDay = today;
        activeDone = false;
        activeMs = 0;
        pause();
      }
      if (activeDone) return;
      const now = performance.now();
      if (previous && now - previous <= 30_000) activeMs += now - previous;
      previous = now;
      if (activeMs < 120_000) return;
      activePending = true;
      void api<{ counted: boolean }>("/progression/active", "POST", {}, controller.signal).then((result) => {
        activeDone = result.counted;
        if (activeDone) { try { localStorage.setItem(storageKey, today); } catch { /* Optional. */ } }
      }).catch(() => {}).finally(() => { activePending = false; activeMs = 0; });
    };
    window.addEventListener("clube-xp-action", refresh);
    window.addEventListener("pointerdown", interact);
    window.addEventListener("keydown", interact);
    document.addEventListener("visibilitychange", pause);
    return () => {
      controller.abort();
      pause();
      clearTimeout(refreshTimer);
      window.removeEventListener("clube-xp-action", refresh);
      window.removeEventListener("pointerdown", interact);
      window.removeEventListener("keydown", interact);
      document.removeEventListener("visibilitychange", pause);
    };
  }, [id, enabled, initialXp]);
}
