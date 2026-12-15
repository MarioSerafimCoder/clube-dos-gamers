import { useLayoutEffect, useRef, useState } from "react";
import { beginPriorityWork } from "./prefetch";

const targets = new Map<Element, Set<() => void>>();
let observer: IntersectionObserver | undefined;
let frame = 0;

function admit(target: Element) {
  const listeners = targets.get(target);
  if (!listeners) return;
  targets.delete(target);
  observer?.unobserve(target);
  if (!targets.size) stopFallback();
  for (const ready of listeners) ready();
}

function scanVisible() {
  frame = 0;
  const clips = new Map<Element, { rect: DOMRect; x: boolean; y: boolean }>();
  for (const target of targets.keys()) {
    const rect = target.getBoundingClientRect();
    let left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
    let top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
    for (let parent = target.parentElement; parent && right > left && bottom > top; parent = parent.parentElement) {
      let clip = clips.get(parent);
      if (!clip) {
        const style = getComputedStyle(parent);
        clip = { rect: parent.getBoundingClientRect(), x: /auto|scroll|hidden|clip/.test(style.overflowX),
          y: /auto|scroll|hidden|clip/.test(style.overflowY) };
        clips.set(parent, clip);
      }
      if (clip.x) { left = Math.max(left, clip.rect.left); right = Math.min(right, clip.rect.right); }
      if (clip.y) { top = Math.max(top, clip.rect.top); bottom = Math.min(bottom, clip.rect.bottom); }
    }
    if (right > left && bottom > top) admit(target);
  }
}

function scheduleScan() {
  if (!frame) frame = requestAnimationFrame(scanVisible);
}

function stopFallback() {
  if (observer) return;
  document.removeEventListener("scroll", scheduleScan, true);
  window.removeEventListener("resize", scheduleScan);
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

function observeViewport(target: Element, ready: () => void) {
  const listeners = targets.get(target) ?? new Set();
  listeners.add(ready);
  targets.set(target, listeners);
  if (typeof IntersectionObserver !== "undefined") {
    observer ??= new IntersectionObserver((entries) => {
      for (const entry of entries)
        if (entry.isIntersecting && entry.intersectionRect.width > 0 && entry.intersectionRect.height > 0)
          admit(entry.target);
    }, { rootMargin: "0px", threshold: 0.001 });
    observer.observe(target);
  } else {
    document.addEventListener("scroll", scheduleScan, { capture: true, passive: true });
    window.addEventListener("resize", scheduleScan);
    scheduleScan();
  }
  return () => {
    const current = targets.get(target);
    current?.delete(ready);
    if (current === listeners && !current.size) {
      observer?.unobserve(target);
      targets.delete(target);
      if (!targets.size) stopFallback();
    }
  };
}

// Native lazy loading may fetch several screens ahead. Admit private photographs
// near the viewport, keeping the actual URL/HTTP authorization and decoded image.
export function ViewportImage({ src, alt, priority = false, edge = 192 }: { src: string; alt: string; priority?: boolean; edge?: number }) {
  const image = useRef<HTMLImageElement>(null), end = useRef<(() => void) | undefined>(undefined);
  const [admitted, setAdmitted] = useState(false);
  useLayoutEffect(() => {
    const node = image.current;
    if (admitted || !node) return;
    const target = node.closest(".image-button, .profile-post-tile") ?? node;
    return observeViewport(target, () => setAdmitted(true));
  }, [admitted]);
  useLayoutEffect(() => {
    if (!admitted || image.current?.complete && image.current.naturalWidth) return;
    end.current = beginPriorityWork();
    return () => { end.current?.(); end.current = undefined; };
  }, [admitted, src]);
  const ready = () => { end.current?.(); end.current = undefined; };
  return <img ref={image} src={admitted ? src : undefined} alt={alt} width={edge} height={edge}
    loading={admitted && typeof IntersectionObserver !== "undefined" ? "eager" : "lazy"} fetchPriority={priority && admitted ? "high" : "auto"} decoding="async" onLoad={event => { ready(); event.currentTarget.classList.add("media-ready"); }} onError={ready} />;
}
