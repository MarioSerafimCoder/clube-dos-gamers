import { lazy, Suspense, useEffect, useRef, useSyncExternalStore } from "react";
import spriteMap from "../shared/avatar-sprites.json";
import type { Character, CharacterPiece, SavedCharacter } from "../shared/character";

const { categories, columns, size } = spriteMap;
type Layer = keyof typeof categories;
const layerOrder = spriteMap.layerOrder as Layer[];
const choices: Record<Exclude<Layer, "eyes-blink">, CharacterPiece> = {
  "hair-back": "hair", body: "body", bottom: "bottom", shoes: "shoes", top: "top",
  eyes: "eyes", mouth: "mouth", "face-accessory": "face", "hair-front": "hair",
  "head-accessory": "head",
};
const expressions = {
  happy: { eyes: "smile", mouth: "smile" },
  sad: { eyes: "sleepy", mouth: "pout" },
  surprised: { eyes: "wide", mouth: "open" },
  celebrate: { eyes: "wide", mouth: "grin" },
} satisfies Record<string, Partial<Character>>;
export type Expression = keyof typeof expressions;

const motionKey = "clube-character-motion";
const motionEvent = "clube-character-motion-change";
function motionEnabled() {
  try { return localStorage.getItem(motionKey) !== "off"; } catch { return true; }
}
function subscribeMotion(listener: () => void) {
  window.addEventListener(motionEvent, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(motionEvent, listener);
    window.removeEventListener("storage", listener);
  };
}
export function useCharacterMotion() {
  return useSyncExternalStore(subscribeMotion, motionEnabled);
}
export function setCharacterMotion(enabled: boolean) {
  try { localStorage.setItem(motionKey, enabled ? "on" : "off"); } catch { return; }
  window.dispatchEvent(new Event(motionEvent));
}

let atlas: Promise<HTMLImageElement> | undefined;
function loadAtlas() {
  atlas ??= new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => { atlas = undefined; reject(new Error("Sprites indisponíveis")); };
    image.src = "/design/avatars-v1.png";
  });
  return atlas;
}

function LegacyCharacter({ character, expression }: { character: Character; expression?: Expression }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const enabled = useCharacterMotion();
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const shown = expression ? { ...character, ...expressions[expression] } : character;
    let image: HTMLImageElement | undefined;
    let visible = false;
    let disposed = false;
    let loading = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    ctx.imageSmoothingEnabled = false;
    canvas.style.setProperty("--character-delay", (-Math.random() * 2.4) + "s");

    function draw(blink = false) {
      if (!image) return;
      ctx!.clearRect(0, 0, size, size);
      for (const layer of layerOrder) {
        if (layer === "eyes-blink") continue;
        const tile = categories[blink && layer === "eyes" ? "eyes-blink" : layer] as Record<string, number>;
        const index = tile[shown[choices[layer]]];
        if (index === undefined) continue;
        const x = (index % columns) * size;
        const y = Math.floor(index / columns) * size;
        ctx!.drawImage(image, x, y, size, size, 0, 0, size, size);
      }
    }

    function scheduleBlink() {
      timer = setTimeout(() => {
        draw(true);
        timer = setTimeout(() => {
          draw();
          scheduleBlink();
        }, 120);
      }, 3000 + Math.random() * 3500);
    }

    function sync() {
      clearTimeout(timer);
      const onScreen = visible && !document.hidden;
      const animate = onScreen && observer !== undefined && enabled && !media.matches &&
        document.documentElement.dataset.reducedMotion !== "true";
      canvas!.classList.toggle("character-moving", animate);
      canvas!.classList.toggle("character-cheer", animate && expression === "celebrate");
      if (!onScreen) return;
      if (image) {
        draw();
        if (animate) scheduleBlink();
      } else if (!loading) {
        loading = true;
        loadAtlas().then((loaded) => {
          if (disposed) return;
          image = loaded;
          sync();
        }).catch(() => { loading = false; });
      }
    }

    const observer = typeof IntersectionObserver === "function"
      ? new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        sync();
      })
      : undefined;
    if (observer) observer.observe(canvas);
    else {
      visible = true;
      sync();
    }
    document.addEventListener("visibilitychange", sync);
    document.documentElement.addEventListener("clube-motion-change", sync);
    media.addEventListener("change", sync);
    return () => {
      disposed = true;
      clearTimeout(timer);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", sync);
      document.documentElement.removeEventListener("clube-motion-change", sync);
      media.removeEventListener("change", sync);
      canvas.classList.remove("character-moving", "character-cheer");
    };
  }, [character, enabled, expression]);
  return <canvas ref={ref} className="pixel-character" width={size} height={size} aria-hidden="true" />;
}


const StudioCanvas = lazy(() => import("./avatar-studio-canvas"));

export function PixelCharacter({ character, expression, face = false }: {
  character: SavedCharacter;
  expression?: Expression;
  face?: boolean;
}) {
  if (character.version === 1) return <LegacyCharacter character={character} expression={expression} />;
  return <Suspense fallback={null}><StudioCanvas character={character} face={face}
    action={expression === "celebrate" ? "cheer" : expression === "surprised" ? "surprise" : undefined}
  /></Suspense>;
}
