import { useEffect, type ProfilerOnRenderCallback } from "react";

// A compile-time switch: no observers, storage or telemetry in normal builds.
export const performanceEnabled = import.meta.env.DEV || import.meta.env.MODE === "performance";
type DiagnosticEvent = { name: string; at: number; route?: string; value?: number; duration?: number };
const events: DiagnosticEvent[] = [];
let dropped = 0;
const vocabulary = performanceEnabled ? new Set("api me posts updates members progress-summary achievements history meetings notifications cycles current club month progression sync celebrations settings appearance games catalog explore search filters state collection game-lists personal profile auth sign-out images perfil jogos clube encontro ciclo jogo acervo conquistas salvos historico jornada like save comments rating preferences lobby official verdicts".split(" ")) : undefined;
export function diagnosticRoute(path: string) {
  return path.split("?")[0].split("/").map(part => !part || vocabulary?.has(part) ? part : ":id").join("/");
}
export function diagnostic(name: string, route?: string, value?: number, duration?: number) {
  if (!performanceEnabled) return;
  if (events.length >= 20000) { events.splice(0, 1000); dropped += 1000; }
  events.push({ name, at: performance.now(), route: route && diagnosticRoute(route), value, duration });
}
export function useDiagnosticLifecycle(name: string) {
  useEffect(() => {
    if (!performanceEnabled) return;
    diagnostic("mount:" + name);
    return () => diagnostic("unmount:" + name);
  }, []);
}
export const diagnosticCommit: ProfilerOnRenderCallback = (_id, phase, duration) => diagnostic("react:" + phase, undefined, undefined, duration);

declare global {
  interface Window {
    __CDG_PERFORMANCE__?: { snapshot(): { events: DiagnosticEvent[]; dropped: number }; reset(): void };
  }
}
if (performanceEnabled && typeof window !== "undefined") {
  window.__CDG_PERFORMANCE__ = {
    snapshot: () => ({ events: events.slice(), dropped }),
    reset: () => { events.length = 0; dropped = 0; },
  };
  for (const type of ["longtask", "largest-contentful-paint", "layout-shift", "paint", "event", "resource"]) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
    const observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (entry instanceof PerformanceResourceTiming) {
          diagnostic("resource", new URL(entry.name).pathname, entry.transferSize, entry.duration);
        } else {
          const extra = entry as PerformanceEntry & { value?: number; hadRecentInput?: boolean; interactionId?: number };
          if (type === "layout-shift" && extra.hadRecentInput) continue;
          if (type === "event" && !extra.interactionId) continue;
          diagnostic(type === "paint" ? entry.name : type, undefined, extra.value ?? entry.startTime, entry.duration);
        }
      }
    });
    observer.observe({ type, buffered: true, ...(type === "event" ? { durationThreshold: 16 } : {}) });
  }
  document.addEventListener("click", event => {
    const anchor = (event.target as Element | null)?.closest?.('a[href^="#/"]');
    if (anchor) diagnostic("navigation:interaction", anchor.getAttribute("href")!.slice(1));
  }, true);
  window.addEventListener("hashchange", () => diagnostic("navigation:start", location.hash.slice(1) || "/"));
  document.addEventListener("error", event => {
    if (event.target instanceof HTMLImageElement) diagnostic("image:error");
  }, true);
}
