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
    const rect = node.getBoundingClientRect();
    if (rect.bottom > 0 && rect.top < innerHeight) { setAdmitted(true); return; }
    if (typeof IntersectionObserver === "undefined") { setAdmitted(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); setAdmitted(true); }
    }, { rootMargin: "0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [admitted]);
  useLayoutEffect(() => {
    if (!admitted || image.current?.complete && image.current.naturalWidth) return;
    end.current = beginPriorityWork();
    return () => { end.current?.(); end.current = undefined; };
  }, [admitted, src]);
  const ready = () => { end.current?.(); end.current = undefined; };
  return <img ref={image} src={admitted ? src : undefined} alt={alt} width={edge} height={edge}
    loading={admitted ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async" onLoad={ready} onError={ready} />;
}
