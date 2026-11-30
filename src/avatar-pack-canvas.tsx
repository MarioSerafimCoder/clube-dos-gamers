import { useEffect, useRef, useState } from "react";
import type { PackCharacter } from "../shared/avatar-pack";
import { composePack, drawPack } from "./avatar-pack-renderer";
import { useCharacterMotion } from "./character";
export default function PackCanvas({ character, face = false, still = false, celebrate = false }: { character: PackCharacter; face?: boolean; still?: boolean; celebrate?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const enabled = useCharacterMotion();
  const [status, setStatus] = useState("Carregando personagem");
  useEffect(() => {
    const canvas = ref.current!;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let cancelled = false, visible = typeof IntersectionObserver !== "function";
    let sheet: HTMLCanvasElement | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = performance.now();
    function render() {
      clearTimeout(timer);
      if (!sheet || cancelled) return;
      const moving = !still && enabled && !media.matches && visible && !document.hidden;
      drawPack(canvas, sheet, character, moving ? performance.now() - start : 0, face, celebrate);
      canvas.classList.toggle("studio-moving", moving);
      if (moving) timer = setTimeout(render, 100);
    }
    const observer = typeof IntersectionObserver === "function"
      ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; render(); }) : undefined;
    observer?.observe(canvas);
    setStatus("Carregando personagem");
    void composePack(character).then(value => { if (!cancelled) { sheet = value; setStatus("Personagem"); render(); } }).catch(() => { if (!cancelled) setStatus("Falha ao carregar personagem"); });
    media.addEventListener("change", render);
    document.addEventListener("visibilitychange", render);
    return () => { cancelled = true; clearTimeout(timer); observer?.disconnect(); media.removeEventListener("change", render); document.removeEventListener("visibilitychange", render); };
  }, [character, enabled, face, still, celebrate]);
  return <><canvas ref={ref} width={96} height={96} className="pixel-character" role={still ? undefined : "img"} aria-hidden={still || undefined} aria-label={still ? undefined : status} />{status.startsWith("Falha") && <span role="alert">{status}</span>}</>;
}
