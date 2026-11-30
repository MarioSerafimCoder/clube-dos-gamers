import { useEffect, useRef, useState } from "react";
import { packKinds, type PackKind, type PackCharacter } from "../shared/avatar-pack";
import { composePack, drawPack } from "./avatar-pack-renderer";
import { useCharacterMotion } from "./character";
const thumbnailCache = new Map<string, Promise<HTMLCanvasElement>>();
function previewSheet(recipe: PackCharacter, item?: PackKind) {
  if (!item) return composePack(recipe);
  const key = JSON.stringify(recipe);
  let result = thumbnailCache.get(key);
  if (!result) {
    result = composePack(recipe).catch(error => { thumbnailCache.delete(key); throw error; });
    thumbnailCache.set(key, result);
    if (thumbnailCache.size > 24) thumbnailCache.delete(thumbnailCache.keys().next().value!);
  }
  return result;
}
export default function PackCanvas({ character, face = false, still = false, celebrate = false, item, framing }: { character: PackCharacter; face?: boolean; still?: boolean; celebrate?: boolean; item?: PackKind; framing?: "torso" | "legs" }) {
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
      if (framing && !item) {
        const copy = document.createElement("canvas"); copy.width = copy.height = 96;
        copy.getContext("2d")!.drawImage(canvas, 0, 0);
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, 96, 96);
        ctx.drawImage(copy, 24, framing === "torso" ? 24 : 48, 48, 48, 0, 0, 96, 96);
      }
      if (item) {
        const ctx = canvas.getContext("2d")!;
        const data = ctx.getImageData(0, 0, 96, 96).data;
        let left = 96, top = 96, right = 0, bottom = 0;
        for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) if (data[(y * 96 + x) * 4 + 3]) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
        if (right > left) {
          const copy = document.createElement("canvas"); copy.width = copy.height = 96; copy.getContext("2d")!.drawImage(canvas, 0, 0);
          const size = Math.max(right - left + 1, bottom - top + 1) + 8;
          ctx.clearRect(0, 0, 96, 96);
          ctx.drawImage(copy, (left + right + 1 - size) / 2, (top + bottom + 1 - size) / 2, size, size, 0, 0, 96, 96);
        }
      }
      canvas.classList.toggle("studio-moving", moving);
      if (moving) timer = setTimeout(render, 100);
    }
    const observer = typeof IntersectionObserver === "function"
      ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; render(); }) : undefined;
    observer?.observe(canvas);
    setStatus("Carregando personagem");
    const recipe = item ? { ...character, ...Object.fromEntries(packKinds.map(kind => [kind, kind === item ? character[kind] : "none"])), head: item === "head" ? character.head : "none" } as PackCharacter : character;
    void previewSheet(recipe, item).then(value => { if (!cancelled) { sheet = value; setStatus("Personagem"); render(); } }).catch(() => { if (!cancelled) setStatus("Falha ao carregar personagem"); });
    media.addEventListener("change", render);
    document.addEventListener("visibilitychange", render);
    return () => { cancelled = true; clearTimeout(timer); observer?.disconnect(); media.removeEventListener("change", render); document.removeEventListener("visibilitychange", render); };
  }, [character, enabled, face, still, celebrate, item, framing]);
  return <><canvas ref={ref} width={96} height={96} className="pixel-character" role={still ? undefined : "img"} aria-hidden={still || undefined} aria-label={still ? undefined : status} />{status.startsWith("Falha") && <span role="alert">{status}</span>}</>;
}
