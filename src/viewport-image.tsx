import { useLayoutEffect, useRef, useState } from "react";
import { beginPriorityWork } from "./prefetch";

// Native lazy loading may fetch several screens ahead. Admit private photographs
// near the viewport, keeping the actual URL/HTTP authorization and decoded image.
export function ViewportImage({ src, alt, priority = false, edge = 192 }: { src: string; alt: string; priority?: boolean; edge?: number }) {
  const image = useRef<HTMLImageElement>(null), end = useRef<(() => void) | undefined>(undefined);
  const [admitted, setAdmitted] = useState(false);
  useLayoutEffect(() => {
    const node = image.current;
    if (admitted || !node) return;
    const target = node.closest(".image-button, .profile-post-tile") ?? node;
    if (typeof IntersectionObserver === "undefined") {
      const check = () => {
        const rect = target.getBoundingClientRect();
        let left=Math.max(0,rect.left), right=Math.min(innerWidth,rect.right), top=Math.max(0,rect.top), bottom=Math.min(innerHeight,rect.bottom);
        for (let parent=target.parentElement;parent;parent=parent.parentElement) {
          const style=getComputedStyle(parent), bounds=parent.getBoundingClientRect();
          if (/auto|scroll|hidden|clip/.test(style.overflowX)) { left=Math.max(left,bounds.left); right=Math.min(right,bounds.right); }
          if (/auto|scroll|hidden|clip/.test(style.overflowY)) { top=Math.max(top,bounds.top); bottom=Math.min(bottom,bounds.bottom); }
        }
        if (right>left && bottom>top) setAdmitted(true);
      };
      check(); document.addEventListener("scroll",check,{capture:true,passive:true}); window.addEventListener("resize",check);
      return () => { document.removeEventListener("scroll",check,true); window.removeEventListener("resize",check); };
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting && entry.intersectionRect.width > 0 && entry.intersectionRect.height > 0)) {
        observer.disconnect(); setAdmitted(true);
      }
    }, { rootMargin: "0px", threshold: 0.001 });
    observer.observe(target);
    return () => observer.disconnect();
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
