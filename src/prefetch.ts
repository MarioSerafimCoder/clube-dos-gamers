import { PrefetchQueue, type PrefetchTask } from "./prefetch-queue";
import { onPrivateReset, privateMember } from "./private-session";
import { diagnostic, performanceEnabled } from "./performance";

let usefulFeed = false;
const readyListeners = new Set<() => void>();
type Connection = EventTarget & { saveData?: boolean; effectiveType?: string; downlink?: number };
const connection = () => (navigator as Navigator & { connection?: Connection }).connection;
function available(priority: 1 | 2) {
  const link = connection();
  return !!privateMember() && !document.hidden && navigator.onLine && (priority === 1 || usefulFeed) &&
    !link?.saveData && !["slow-2g", "2g", "3g"].includes(link?.effectiveType ?? "") && !(link?.downlink !== undefined && link.downlink < 1) &&
    !(navigator as Navigator & { scheduling?: { isInputPending?: () => boolean } }).scheduling?.isInputPending?.();
}
export const prefetch = new PrefetchQueue({
  eligible: available,
  idle: run => {
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run, { timeout: 2000 }); return () => window.cancelIdleCallback(id);
    }
    // One-shot fallback, still gated by content, foreground work and device state.
    const id = window.setTimeout(run, 100); return () => clearTimeout(id);
  },
  report: (event, task) => { if (performanceEnabled) diagnostic("prefetch:" + event + ":" + task.kind, task.route); },
});
// No existing guard proves a budget for arbitrary Worker/catalog speculation.
export const remotePrefetchAllowed = () => false;
export function prefetchSkipped(kind: PrefetchTask["kind"], route: string, reason: "fresh" | "budget") {
  if (performanceEnabled) diagnostic("prefetch:" + (reason === "fresh" ? "skipped-fresh" : "blocked-budget") + ":" + kind, route, reason === "budget" ? 0 : undefined);
}
export function usefulFeedReady() {
  if (usefulFeed) return;
  usefulFeed = true; for (const listener of readyListeners) listener(); prefetch.wake();
}
export function afterUsefulFeed(listener: () => void) {
  readyListeners.add(listener); if (usefulFeed) listener();
  return () => { readyListeners.delete(listener); };
}
export const beginPriorityWork = () => prefetch.beginForeground();
export function prefetchResponse(status: number) { if (status === 429 || status === 503) prefetch.suspend(true); }
onPrivateReset(() => { usefulFeed = false; prefetch.reset(); });
if (typeof window !== "undefined") {
  const changed = () => { if (!available(1)) prefetch.suspend(); else prefetch.wake(); };
  document.addEventListener("visibilitychange", changed);
  window.addEventListener("online", changed); window.addEventListener("offline", changed);
  connection()?.addEventListener?.("change", changed);
}
