import { useEffect, useRef, useState } from "react";
import { youtubeVideoId, type CatalogVideo } from "../shared/catalog-cache";
import { Icon } from "./ui";

const playerOrigin = "https://www.youtube-nocookie.com";
type Playback = "preview" | "loading" | "ready" | "unavailable" | "restricted" | "failed";

export function GameVideo({ video: initial, candidates = [], online }: { video: CatalogVideo; candidates?: CatalogVideo[]; online: boolean }) {
  const [candidate, setCandidate] = useState(0);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const videos = [initial, ...candidates.filter(v => v.id !== initial.id && v.validated)];
  const video = videos[candidate] ?? initial;
  const [playback, setPlayback] = useState<Playback>("preview");
  const player = useRef<HTMLIFrameElement>(null);
  const title = video.kind === "trailer" ? "Trailer" : video.kind === "gameplay" ? "Gameplay" : "Vídeo";
  const open = online && (playback === "loading" || playback === "ready");

  useEffect(() => {
    if (!online) setPlayback("preview");
  }, [online]);

  useEffect(() => {
    if (playback !== "loading" || !online) return;
    const timeout = window.setTimeout(() => {
      if (candidate + 1 < videos.length) { setCandidate(candidate + 1); setPlayback("loading"); }
      else setPlayback("failed");
    }, 12_000);
    return () => window.clearTimeout(timeout);
  }, [playback, online, candidate, videos.length]);

  useEffect(() => {
    if (!open) return;
    player.current?.focus({ preventScroll: true });
    const receive = (event: MessageEvent) => {
      if (event.origin !== playerOrigin || event.source !== player.current?.contentWindow || typeof event.data !== "string") return;
      try {
        const message = JSON.parse(event.data);
        if ((message?.event === "onStateChange" && message.info === 1) ||
            (message?.event === "infoDelivery" && message.info?.playerState === 1)) {
          setPlayback("ready");
          return;
        }
        if (message?.event !== "onError") return;
        const code = message.info ?? message.data;
        if (candidate + 1 < videos.length) { setCandidate(candidate + 1); setThumbnailFailed(false); setPlayback("loading"); }
        else setPlayback(code === 101 || code === 150 ? "restricted" : code === 100 ? "unavailable" : "failed");
      } catch { /* Ignore messages outside the player's JSON protocol. */ }
    };
    const blocked = (event: SecurityPolicyViolationEvent) => {
      if (event.effectiveDirective === "frame-src" && event.blockedURI.startsWith(playerOrigin)) setPlayback("failed");
    };
    window.addEventListener("message", receive);
    document.addEventListener("securitypolicyviolation", blocked);
    return () => {
      window.removeEventListener("message", receive);
      document.removeEventListener("securitypolicyviolation", blocked);
    };
  }, [open, candidate, videos.length]);

  if (!youtubeVideoId.test(video.id)) return null;

  const onLoad = () => {
    // Loading the document is not proof of playback. Only PLAYING clears the timeout.
    const frame = player.current?.contentWindow;
    frame?.postMessage(JSON.stringify({ event: "listening" }), playerOrigin);
    frame?.postMessage(JSON.stringify({ event: "command", func: "addEventListener", args: ["onError"] }), playerOrigin);
    frame?.postMessage(JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"] }), playerOrigin);
  };
  const error = !online ? "Sem conexão para reproduzir o vídeo."
    : playback === "restricted" ? "O responsável pelo vídeo restringiu a reprodução fora do YouTube."
    : playback === "unavailable" ? "Este vídeo está indisponível."
    : playback === "failed" ? "Não foi possível carregar o vídeo." : null;

  return <section className="game-video" aria-label={title}>
    {open ? <div className="game-video-frame" aria-busy={playback === "loading"}>
      {playback === "loading" && <span className="game-video-status" role="status">Carregando vídeo…</span>}
      <iframe
        key={video.id}
        ref={player}
        title={title + " no YouTube"}
        src={playerOrigin + "/embed/" + video.id + "?autoplay=1&playsinline=1&enablejsapi=1&origin=" + encodeURIComponent(window.location.origin)}
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        sandbox="allow-scripts allow-same-origin allow-presentation"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
        onLoad={onLoad}
        onError={() => { if (candidate + 1 < videos.length) { setCandidate(candidate + 1); setPlayback("loading"); } else setPlayback("failed"); }}
      />
    </div> : <>
      <button className="game-video-preview" type="button" aria-label={playback === "failed" ? "Tentar reproduzir novamente" : "Reproduzir " + title}
        disabled={!online || playback === "restricted" || playback === "unavailable"} onClick={() => setPlayback("loading")}>
        {!thumbnailFailed && <img src={video.thumbnail ?? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`} alt="" width="640" height="360" loading="lazy" decoding="async" onError={() => setThumbnailFailed(true)} />}
        <span className="game-video-label" aria-hidden="true">{title}</span>
        <span className="game-video-play"><Icon name="play" width="24" height="24" /></span>
      </button>
      {error && <p className="game-video-error" role={online ? "alert" : "status"}>{error}
        {online && <> <a className="text-button" href={"https://www.youtube.com/watch?v=" + video.id} target="_blank" rel="noopener noreferrer">Abrir no YouTube</a></>}
      </p>}
    </>}
  </section>;
}
