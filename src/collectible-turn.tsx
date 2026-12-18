import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { CollectedCard } from "../shared/collectibles";
import { reducedMotion } from "./motion";
import { Icon } from "./ui";
import { CollectibleArt } from "./collectible-art";

type MotionConsent = "granted" | "denied";
type OrientationAPI = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<MotionConsent> };
const consentKey = "clube-collectible-motion";
let motionConsent: MotionConsent | undefined;
function readMotionConsent() {
  try {
    const saved = localStorage.getItem(consentKey);
    if (saved === "granted" || saved === "denied") return saved;
  } catch { /* Keep the in-memory choice when storage is unavailable. */ }
  return motionConsent;
}
const orientationAPI = () => window.DeviceOrientationEvent as OrientationAPI | undefined;
let pendingMotion: Promise<void> | undefined;
let sensorActive = false;

function askForMotion() {
  const api = orientationAPI();
  if (!api?.requestPermission) return Promise.resolve();
  if (pendingMotion) return pendingMotion;
  pendingMotion = (async () => {
    try {
      motionConsent = await api.requestPermission!();
      try { localStorage.setItem(consentKey, motionConsent); } catch { /* Session only. */ }
    } catch { /* A later gesture can retry when the OS requires it. */ }
  })().finally(() => { pendingMotion = undefined; });
  return pendingMotion;
}

// WebKit can retain the preference while requiring a fresh activation in a new document.
export function resumeCardMotion() {
  if (!reducedMotion() && !sensorActive && readMotionConsent() === "granted") void askForMotion();
}
const clamp = (n: number, max: number) => Math.max(-max, Math.min(max, n));
const angleDelta = (n: number, origin: number) => ((n - origin + 540) % 360) - 180;

export function CardTurn({ card, enabled = true, back, onSideChange, sideControls = false, zoom = false, frontRef, backRef, children }: {
  card: CollectedCard; enabled?: boolean; back: boolean; onSideChange: (back: boolean) => void;
  sideControls?: boolean; zoom?: boolean;
  frontRef?: RefObject<HTMLImageElement | null>; backRef?: RefObject<HTMLImageElement | null>;
  children?: ReactNode;
}) {
  const tile = useRef<HTMLButtonElement>(null);
  const [reduce, setReduce] = useState(reducedMotion);
  const [permission, setPermission] = useState(readMotionConsent);
  const [requesting, setRequesting] = useState(false);
  const [silent, setSilent] = useState(false);
  const [failedSide, setFailedSide] = useState({ front: false, back: false });
  const [revision, setRevision] = useState(0);
  const alive = useRef(false);
  const suppressClick = useRef(false);
  useEffect(() => {
    alive.current = true;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduce(reducedMotion());
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-reduced-motion"] });
    media.addEventListener("change", update);
    return () => { alive.current = false; observer.disconnect(); media.removeEventListener("change", update); };
  }, []);
  useEffect(() => {
    if (!enabled || reduce) return;
    const node = tile.current!;
    let origin: { beta: number; gamma: number; screen: number } | undefined;
    let press: { id: number; x: number; y: number } | undefined;
    let frame = 0;
    let watchdog: number | undefined;
    let received = false;
    let x = 0, y = 0;
    const update = () => {
      frame = 0;
      node.style.setProperty("--tilt-x", x.toFixed(2) + "deg");
      node.style.setProperty("--tilt-y", y.toFixed(2) + "deg");
      node.style.setProperty("--shine-x", (50 + y * 3).toFixed(1) + "%");
      node.style.setProperty("--shine-y", (50 - x * 3).toFixed(1) + "%");
    };
    const schedule = (a: number, b: number) => {
      x = clamp(a, 9); y = clamp(b, 9);
      if (!frame) frame = requestAnimationFrame(update);
    };
    const reset = () => {
      origin = undefined;
      press = undefined;
      delete node.dataset.touching;
      schedule(0, 0);
    };
    const orientation = (event: DeviceOrientationEvent) => {
      if (press || document.hidden || event.beta == null || event.gamma == null || !Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
      if (!received) {
        received = sensorActive = true;
        clearTimeout(watchdog);
        setSilent(false);
      }
      const screenAngle = screen.orientation?.angle ?? (window as Window & { orientation?: number }).orientation ?? 0;
      if (!origin || origin.screen !== screenAngle) origin = { beta: event.beta, gamma: event.gamma, screen: screenAngle };
      const b = angleDelta(event.beta, origin.beta), g = angleDelta(event.gamma, origin.gamma);
      const rad = screenAngle * Math.PI / 180;
      schedule((b * Math.cos(rad) + g * Math.sin(rad)) * .4, (g * Math.cos(rad) - b * Math.sin(rad)) * .4);
    };
    const tiltAt = (event: PointerEvent) => {
      const rect = node.getBoundingClientRect();
      if (rect.width && rect.height) schedule((.5 - (event.clientY - rect.top) / rect.height) * 18, ((event.clientX - rect.left) / rect.width - .5) * 18);
    };
    const moved = (event: PointerEvent, start: NonNullable<typeof press>) =>
      Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 8;
    const down = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressClick.current = false;
      if (event.pointerType === "mouse") return;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY };
      node.dataset.touching = "true";
      tiltAt(event);
    };
    const move = (event: PointerEvent) => {
      if (press?.id === event.pointerId) {
        if (moved(event, press)) suppressClick.current = true;
        tiltAt(event);
      } else if (!press && event.pointerType === "mouse") tiltAt(event);
    };
    const end = (event: PointerEvent) => {
      if (press?.id !== event.pointerId) return;
      if (event.type !== "pointerup" || moved(event, press)) suppressClick.current = true;
      reset();
    };
    const leave = (event: PointerEvent) => { if (!press && event.pointerType === "mouse") reset(); };
    const api = orientationAPI();
    const canListen = api && (!api.requestPermission || permission === "granted");
    const listen = () => {
      reset();
      clearTimeout(watchdog);
      received = false;
      window.removeEventListener("deviceorientation", orientation);
      if (!canListen || document.hidden) return;
      window.addEventListener("deviceorientation", orientation);
      if (api.requestPermission) watchdog = window.setTimeout(() => {
        sensorActive = false;
        setSilent(true);
      }, 2000);
    };
    listen();
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", end);
    node.addEventListener("pointercancel", end);
    node.addEventListener("lostpointercapture", end);
    node.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", listen);
    window.addEventListener("pageshow", listen);
    window.addEventListener("orientationchange", reset);
    window.addEventListener("pagehide", reset);
    return () => {
      window.removeEventListener("deviceorientation", orientation);
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerup", end);
      node.removeEventListener("pointercancel", end);
      node.removeEventListener("lostpointercapture", end);
      node.removeEventListener("pointerleave", leave);
      clearTimeout(watchdog);
      document.removeEventListener("visibilitychange", listen);
      window.removeEventListener("pageshow", listen);
      window.removeEventListener("orientationchange", reset);
      window.removeEventListener("pagehide", reset);
      if (frame) cancelAnimationFrame(frame);
      suppressClick.current = false;
      delete node.dataset.touching;
      for (const name of ["--tilt-x","--tilt-y","--shine-x","--shine-y"]) node.style.removeProperty(name);
    };
  }, [enabled, reduce, permission]);
  async function enableMotion() {
    if (requesting) return;
    setRequesting(true);
    await askForMotion();
    if (alive.current) { setPermission(readMotionConsent()); setRequesting(false); }
  }
  const wantsPermission = enabled && !reduce && Boolean(orientationAPI()?.requestPermission) && !permission;
  return <>
    <div className="collectible-float" data-zoom={zoom}>
      <button ref={tile} className="collectible-turn" type="button" disabled={!enabled} data-tilt={enabled && !reduce}
        data-side={back ? "back" : "front"}
        aria-label={`${back ? "Verso" : "Frente"} da carta ${card.title}. Virar para ${back ? "frente" : "verso"}`}
        onClick={event => {
          if (event.detail === 0 || !suppressClick.current) onSideChange(!back);
          suppressClick.current = false;
        }}>
        <span className="collectible-tilt">
          <span className="collectible-flip" data-side={back ? "back" : "front"} aria-hidden="true">
            {(["back", "front"] as const).map(side => <span key={side} className={"collectible-face collectible-face-" + side}>
              {failedSide[side] ? <span className="collectible-art-error">{card.title} · Carta guardada no álbum</span> :
                <CollectibleArt key={revision} imageRef={side === "front" ? frontRef : backRef} path={card[side]}
                  onFailure={() => setFailedSide(current => ({ ...current, [side]: true }))} />}
            </span>)}
          </span>
        </span>
      </button>
    </div>
    {sideControls && <div className="collectible-side-controls" role="group" aria-label="Face da carta">
      <button type="button" aria-pressed={!back} onClick={() => onSideChange(false)}>Frente</button>
      <button type="button" aria-pressed={back} onClick={() => onSideChange(true)}>Verso</button>
    </div>}
    {children}
    {enabled && <div className="collectible-interaction">
      {failedSide[back ? "back" : "front"] && <button type="button" className="collectible-motion-option" onClick={() => {
        setFailedSide({ front: false, back: false });
        setRevision(value => value + 1);
      }}>Recarregar imagem</button>}
      <span className="collectible-flip-hint"><Icon name="touch" />{reduce ? "Toque para virar" : "Toque para virar · Arraste para inclinar"}</span>
      {wantsPermission && <button type="button" className="collectible-motion-option" disabled={requesting} onClick={() => void enableMotion()}>Ativar movimento do aparelho</button>}
      {!reduce && silent && permission === "granted" && <button type="button" className="collectible-motion-option" disabled={requesting} onClick={() => void enableMotion()}>Reativar movimento do aparelho</button>}
    </div>}
  </>;
}
