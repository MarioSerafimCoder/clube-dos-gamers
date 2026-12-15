import { useEffect, useRef, useState, type RefObject } from "react";
import type { CollectedCard } from "../shared/collectibles";
import { reducedMotion } from "./motion";

type OrientationAPI = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };
let motionConsent: "granted" | "denied" | undefined;
const orientationAPI = () => window.DeviceOrientationEvent as OrientationAPI | undefined;
const clamp = (n: number, max: number) => Math.max(-max, Math.min(max, n));
const angleDelta = (n: number, origin: number) => ((n - origin + 540) % 360) - 180;

export function CardTurn({ card, enabled = true, back, onTurn, zoom = false, frontRef, backRef }: {
  card: CollectedCard; enabled?: boolean; back: boolean; onTurn: () => void; zoom?: boolean;
  frontRef?: RefObject<HTMLImageElement | null>; backRef?: RefObject<HTMLImageElement | null>;
}) {
  const tile = useRef<HTMLButtonElement>(null);
  const [reduce, setReduce] = useState(reducedMotion);
  const [permission, setPermission] = useState(motionConsent);
  const [sensorAvailable, setSensorAvailable] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const alive = useRef(false);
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
    let frame = 0;
    let detected = false;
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
    const reset = () => { origin = undefined; schedule(0, 0); };
    const orientation = (event: DeviceOrientationEvent) => {
      if (document.hidden || event.beta == null || event.gamma == null || !Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
      const screenAngle = screen.orientation?.angle ?? (window as Window & { orientation?: number }).orientation ?? 0;
      if (!origin || origin.screen !== screenAngle) origin = { beta: event.beta, gamma: event.gamma, screen: screenAngle };
      const b = angleDelta(event.beta, origin.beta), g = angleDelta(event.gamma, origin.gamma);
      const rad = screenAngle * Math.PI / 180;
      schedule((b * Math.cos(rad) + g * Math.sin(rad)) * .4, (g * Math.cos(rad) - b * Math.sin(rad)) * .4);
      if (!detected) { detected = true; setSensorAvailable(true); }
    };
    const pointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const rect = node.getBoundingClientRect();
      if (rect.width && rect.height) schedule((.5 - (event.clientY - rect.top) / rect.height) * 18, ((event.clientX - rect.left) / rect.width - .5) * 18);
    };
    const api = orientationAPI();
    const canListen = api && (!api.requestPermission || permission === "granted");
    if (canListen) window.addEventListener("deviceorientation", orientation);
    node.addEventListener("pointermove", pointer);
    node.addEventListener("pointerleave", reset);
    document.addEventListener("visibilitychange", reset);
    window.addEventListener("orientationchange", reset);
    window.addEventListener("pagehide", reset);
    return () => {
      window.removeEventListener("deviceorientation", orientation);
      node.removeEventListener("pointermove", pointer);
      node.removeEventListener("pointerleave", reset);
      document.removeEventListener("visibilitychange", reset);
      window.removeEventListener("orientationchange", reset);
      window.removeEventListener("pagehide", reset);
      if (frame) cancelAnimationFrame(frame);
      for (const name of ["--tilt-x","--tilt-y","--shine-x","--shine-y"]) node.style.removeProperty(name);
    };
  }, [enabled, reduce, permission]);
  async function enableMotion() {
    const api = orientationAPI();
    if (!api?.requestPermission || requesting) return;
    setRequesting(true);
    try {
      motionConsent = await api.requestPermission();
    } catch { motionConsent = "denied"; }
    if (alive.current) { setPermission(motionConsent); setRequesting(false); }
  }
  const wantsPermission = enabled && !reduce && Boolean(orientationAPI()?.requestPermission) && !permission;
  return <>
    <div className="collectible-float" data-zoom={zoom}>
      <button ref={tile} className="collectible-turn" type="button" disabled={!enabled}
        data-side={back ? "back" : "front"} aria-label={(back ? "Verso" : "Frente") + " da carta. Virar para " + (back ? "frente" : "verso")}
        onClick={onTurn}>
        <span className="collectible-tilt">
          <span className="collectible-flip" data-side={back ? "back" : "front"}>
            <span className="collectible-face collectible-face-back" aria-hidden={!back}><img ref={backRef} src={card.back} alt="" draggable={false} /></span>
            <span className="collectible-face collectible-face-front" aria-hidden={back}><img ref={frontRef} src={card.front} alt={card.title} draggable={false} /></span>
          </span>
        </span>
      </button>
    </div>
    {enabled && <div className="collectible-interaction">
      <span className="collectible-flip-hint" aria-live="polite"><span aria-hidden="true">↻</span> Toque na carta para ver {back ? "a frente" : "o verso"}</span>
      {wantsPermission && <button type="button" className="collectible-motion-option" disabled={requesting} onClick={() => void enableMotion()}>Ativar perspectiva 3D</button>}
      {!reduce && sensorAvailable && <span className="collectible-motion-note">Incline o aparelho para explorar a carta</span>}
    </div>}
  </>;
}
