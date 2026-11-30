import { useEffect, useRef } from "react";
import type { StudioCharacter } from "../shared/avatar-studio";
import { useCharacterMotion } from "./character";
import { drawStudio, loadStudioSpriteAtlases, usesStudioSprites, type StudioSpriteAtlases } from "./avatar-studio-art";

export default function StudioCanvas({ character, face = false, detail, still = false, largePreview = false, action }: {
  character: StudioCharacter;
  face?: boolean;
  detail?: "torso" | "bottom";
  still?: boolean;
  largePreview?: boolean;
  action?: StudioCharacter["animation"];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const enabled = useCharacterMotion();
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let onScreen = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = performance.now();
    const rest = character.animation === "blink" || character.animation === "nod" ? character.animation : "breathe";
    const needsSprites = usesStudioSprites(character);
    let sprites: StudioSpriteAtlases | undefined;

    function render() {
      if (needsSprites && !sprites) {
        ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
        return;
      }
      const animate = !still && !!observer && onScreen && !document.hidden && enabled
        && !media.matches && document.documentElement.dataset.reducedMotion !== "true";
      const elapsed = performance.now() - start;
      const active = action && elapsed < 1300 ? action : rest;
      canvas!.classList.toggle("studio-moving", animate);
      drawStudio(ctx!, character, animate ? elapsed : 0, active, face, sprites, detail);
      if (animate) timer = setTimeout(render, active === "breathe" ? 200 : 90);
    }
    function sync() {
      clearTimeout(timer);
      if (onScreen || !observer) render();
    }
    const observer = typeof IntersectionObserver === "function" ? new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    }) : undefined;
    if (observer) observer.observe(canvas);
    else render();
    if (needsSprites) void loadStudioSpriteAtlases().then((loaded) => {
      if (canvas && !canvas.isConnected) return;
      sprites = loaded;
      sync();
    }).catch(() => { if (canvas) canvas.dataset.spriteError = "true"; });
    if (!still) {
      media.addEventListener("change", sync);
      document.addEventListener("visibilitychange", sync);
      document.documentElement.addEventListener("clube-motion-change", sync);
    }
    return () => {
      clearTimeout(timer);
      observer?.disconnect();
      media.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      document.documentElement.removeEventListener("clube-motion-change", sync);
    };
  }, [character, face, detail, still, action, enabled]);
  const size = largePreview && usesStudioSprites(character) ? 192 : 96;
  return <canvas ref={ref} width={size} height={size} className="pixel-character" aria-hidden="true" />;
}
