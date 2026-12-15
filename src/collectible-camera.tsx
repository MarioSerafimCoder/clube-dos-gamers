import { useLayoutEffect, useRef, useState } from "react";

export function CardCamera({ onRead, onError }: {
  onRead: (value: string) => void;
  onError: (message: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const callbacks = useRef({ onRead, onError });
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => { callbacks.current = { onRead, onError }; }, [onRead, onError]);
  useLayoutEffect(() => {
    const player = video.current!;
    let closed = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    function stop() {
      closed = true;
      window.clearTimeout(timer);
      const captured = stream;
      stream = undefined;
      captured?.getTracks().forEach(track => {
        track.removeEventListener("ended", unavailable);
        track.stop();
      });
      if (captured && player.srcObject === captured) player.srcObject = null;
    }
    function finish(message: string) {
      if (closed) return;
      stop();
      callbacks.current.onError(message);
    }
    const unavailable = () => finish("Câmera indisponível. Você pode digitar o código.");
    const hide = () => finish("Câmera fechada. Abra novamente para escanear.");
    const visibility = () => { if (document.hidden) hide(); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide);
    window.addEventListener("hashchange", hide);
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) return unavailable();
        const { default: decode } = await import("jsqr");
        if (closed || document.hidden) return hide();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false,
        });
        if (closed || document.hidden) return stop();
        stream.getTracks().forEach(track => track.addEventListener("ended", unavailable));
        player.srcObject = stream;
        await player.play();
        if (closed) return;
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return unavailable();
        setReady(true);
        function frame() {
          if (closed || document.hidden) return hide();
          try {
            if (player.videoWidth && player.readyState >= 2) {
              // O recorte quadrado central coincide com o visor e limita a decodificação.
              const size = Math.min(player.videoWidth, player.videoHeight);
              const output = Math.min(size, 480);
              if (canvas.width !== output || canvas.height !== output) canvas.width = canvas.height = output;
              context!.drawImage(player, (player.videoWidth - size) / 2, (player.videoHeight - size) / 2,
                size, size, 0, 0, output, output);
              const qr = decode(context!.getImageData(0, 0, output, output).data, output, output, {
                inversionAttempts: "attemptBoth",
              });
              if (qr?.data) {
                stop();
                callbacks.current.onRead(qr.data);
                return;
              }
            }
            timer = window.setTimeout(frame, 180);
          } catch {
            unavailable();
          }
        }
        frame();
      } catch (error) {
        if (error instanceof DOMException && error.name === "NotAllowedError")
          finish("Permissão de câmera negada. Você pode digitar o código.");
        else unavailable();
      }
    }
    void start();
    return () => {
      stop();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("hashchange", hide);
    };
  }, []);
  return <div className="collectible-camera">
    <div className="collectible-viewfinder" data-ready={ready}>
      <video ref={video} muted playsInline aria-hidden="true" />
      <div className="collectible-reticle" aria-hidden="true"><span /></div>
    </div>
    <p role="status">{ready ? "Centralize o QR Code no visor." : "Abrindo a câmera…"}</p>
  </div>;
}
