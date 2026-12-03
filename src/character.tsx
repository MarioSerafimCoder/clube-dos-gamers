import { lazy, Suspense, useMemo, useSyncExternalStore } from "react";
import type { SavedCharacter } from "../shared/character";
import { migrateAvatar } from "../shared/avatar-pack";
export type Expression = "happy" | "sad" | "surprised" | "celebrate";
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


const StaticAvatar = lazy(() => import("./static-avatar"));
const PackCanvas = lazy(() => import("./avatar-pack-canvas"));
export function PixelCharacter({ character, expression, face = false, still = false }: { character: SavedCharacter; expression?: Expression; face?: boolean; still?: boolean }) {
  const recipe = useMemo(() => still && face ? null : migrateAvatar(character), [character, face, still]);
  if (!recipe) return <Suspense fallback={null}><StaticAvatar character={character} /></Suspense>;
  return <Suspense fallback={null}><PackCanvas character={recipe} face={face} still={still} celebrate={expression === "celebrate"} /></Suspense>;
}
