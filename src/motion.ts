import { useLayoutEffect, useRef, type PointerEvent } from "react";

export const reducedMotion = () => document.documentElement.dataset.reducedMotion === "true" ||
  matchMedia("(prefers-reduced-motion: reduce)").matches;
export const scrollMotion = () => reducedMotion() ? "instant" : "smooth";

export function enterRoute(previous: string, next: string) {
  const main = document.getElementById("main-content");
  if (!main) return;
  delete main.dataset.entry;
  if (reducedMotion() || previous === next) return;
  const detail = /^\/(jogo|ciclo|encontro|configuracoes|notificacoes|admin)(\/|$)|\/temas$|[?&]post=/;
  main.dataset.entry = detail.test(next) ? "detail" : detail.test(previous) ? "back" : "tab";
  let active = true;
  const clear = (event: AnimationEvent) => {
    if (event.target === main && event.animationName.startsWith("route-")) cleanup();
  };
  function cleanup() {
    if (!active || !main) return;
    active = false;
    main.removeEventListener("animationend", clear);
    main.removeEventListener("animationcancel", clear);
    delete main.dataset.entry;
  }
  // The browser also reports when the style suppresses an animation entirely.
  if (main.getAnimations) {
    const entry = main.getAnimations().find(a => "animationName" in a &&
      typeof a.animationName === "string" && a.animationName.startsWith("route-"));
    if (entry) entry.finished.then(cleanup, cleanup);
    else cleanup();
  } else if (getComputedStyle(main).animationName === "none") cleanup();
  else {
    main.addEventListener("animationend", clear);
    main.addEventListener("animationcancel", clear);
  }
  return cleanup;
}

// Keep the real panel mounted until its exit ends. Cancellation (including
// a change of motion preference) must never leave the controls locked.
export function dismissPanel(node: HTMLElement | null, close: () => void) {
  if (node?.dataset.leaving) return;
  if (!node || reducedMotion()) return close();
  node.dataset.leaving = "true";
  node.inert = true;
  const exit = node.getAnimations?.().find(a => "animationName" in a && a.animationName === "panel-out");
  const finish = () => {
    if (!node.isConnected || !node.dataset.leaving) return;
    delete node.dataset.leaving;
    node.inert = false;
    node.style.removeProperty("translate");
    close();
  };
  if (exit) exit.finished.then(finish, finish);
  else finish();
}

export function usePanel<T extends HTMLElement>(close: () => void) {
  const ref = useRef<T>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const dismiss = () => dismissPanel(ref.current, close);
  useLayoutEffect(() => {
    const panel = ref.current!;
    const previous = document.activeElement;
    if (panel instanceof HTMLDialogElement) {
      panel.showModal();
      document.dispatchEvent(new Event("clube-dialog-change"));
    }
    else panel.focus({ preventScroll: true });
    return () => {
      // Activity can hide a route before animationend. Finish the requested
      // dismissal now so the retained screen cannot reopen a stale dialog.
      const leaving = !!panel.dataset.leaving;
      delete panel.dataset.leaving;
      delete panel.dataset.dragging;
      swipe.current = null;
      panel.inert = false;
      panel.style.removeProperty("translate");
      if (leaving) close();
      if (panel instanceof HTMLDialogElement) {
        panel.close();
        document.dispatchEvent(new Event("clube-dialog-change"));
      }
      // Restore after React has re-enabled an opener disabled during save.
      queueMicrotask(() => {
        if (previous instanceof HTMLElement && previous.isConnected &&
            (document.activeElement === document.body || document.activeElement === previous))
          previous.focus({ preventScroll: true });
      });
    };
  }, []);
  const reset = () => {
    swipe.current = null;
    if (!ref.current) return;
    delete ref.current.dataset.dragging;
    if (!ref.current.dataset.leaving) ref.current.style.removeProperty("translate");
  };
  const drag = {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (!event.isPrimary || event.button !== 0 || ref.current?.dataset.leaving ||
          (event.target as Element).closest("button, a, input, select, textarea, summary")) return;
      if (ref.current) ref.current.dataset.dragging = "true";
      swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const start = swipe.current;
      if (!start || start.id !== event.pointerId || !ref.current) return;
      const y = event.clientY - start.y;
      if (Math.abs(event.clientX - start.x) > Math.max(8, y)) return reset();
      if (!reducedMotion()) ref.current.style.translate = "0 " + Math.max(0, y) + "px";
    },
    onPointerCancel: reset,
    onLostPointerCapture: reset,
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const start = swipe.current;
      if (start && start.id === event.pointerId && event.clientY - start.y >= 48 &&
        event.clientY - start.y > Math.abs(event.clientX - start.x)) dismiss();
      reset();
    },
  };
  return { ref, drag, dismiss };
}
