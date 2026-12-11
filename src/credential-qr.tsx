import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { api, invalidateQueries, useQuery } from "./api";
import { ErrorBox, Loading, Modal } from "./ui";

const Code = lazy(() => import("qrcode.react").then((m) => ({ default: m.QRCodeSVG })));
const path = "/credential/qr";

export function CredentialQR({name, number}: {name: string; number?: number}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const query = useQuery<{ qr: string }>(open ? path : null);
  async function renew() {
    if (!confirm("Invalidar o QR anterior? Seu número de integrante permanece o mesmo.")) return;
    try {
      await api(path, "PUT", query.data);
      setError("");
      invalidateQueries(path);
    } catch (e) {
      setError((e as Error).message);
      query.retry();
    }
  }
  return (
    <>
      <button className="secondary" onClick={() => setOpen(true)}>
        Apresentar QR da carteirinha
      </button>
      {open && (
        <Modal title="Sua carteirinha" className="credential-dialog" close={() => setOpen(false)}>
          <ErrorBox error={error || query.error} retry={query.retry} />
          {query.loading && <Loading />}
          {query.data && (
            <div className="credential-qr-panel">
              <span className="brand-logo" aria-hidden="true" />
              <h3>{name}</h3>
              {number != null && <p className="muted">Membro #{String(number).padStart(4, "0")}</p>}
              <Suspense fallback={<Loading />}>
                <Code
                  value={query.data.qr}
                  marginSize={4}
                  size={240}
                  level="M"
                  title="QR de presença"
                  style={{ display: "block", margin: "auto", maxWidth: "100%", height: "auto" }}
                />
              </Suspense>
              <p>Mostre este código à administração para validar sua presença.</p>
              <button className="secondary" onClick={renew}>
                Reemitir QR
              </button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

export function Scan({ meeting, done }: { meeting: number; done: () => void }) {
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState<{ qr: string; name: string }>();
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!open || card) return;
    let stopped = false,
      stream: MediaStream | undefined,
      timer: number | undefined;
    const stop = () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    async function read() {
      try {
        const { default: decode } = await import("jsqr");
        if (stopped) return;
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped) {
          stop();
          return;
        }
        const player = video.current!;
        player.srcObject = stream;
        await player.play();
        const canvas = document.createElement("canvas"),
          ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        const frame = async () => {
          if (stopped) return;
          if (player.videoWidth && !document.hidden) {
            canvas.width = Math.min(player.videoWidth, 640);
            canvas.height = Math.round((canvas.width * player.videoHeight) / player.videoWidth);
            ctx.drawImage(player, 0, 0, canvas.width, canvas.height);
            const hit = decode(
              ctx.getImageData(0, 0, canvas.width, canvas.height).data,
              canvas.width,
              canvas.height,
            );
            if (hit) {
              stop();
              try {
                const { name } = await api<{ name: string }>("/admin/credential", "POST", { qr: hit.data });
                setCard({ name, qr: hit.data });
              } catch {
                setError("QR inválido ou indisponível. Tente novamente ou valide manualmente.");
              }
              return;
            }
          }
          timer = window.setTimeout(frame, 280);
        };
        void frame();
      } catch {
        if (!stopped) setError("Câmera indisponível. Use a seleção manual de integrante.");
        stop();
      }
    }
    void read();
    return stop;
  }, [open, card]);
  return (
    <>
      <button
        className="secondary"
        onClick={() => {
          setError("");
          setCard(undefined);
          setOpen(true);
        }}
      >
        Ler QR da carteirinha
      </button>
      {open && (
        <Modal title="Check-in por QR" close={() => setOpen(false)}>
          <ErrorBox error={error} />
          {card ? (
            <button
              className="primary"
              onClick={async () => {
                try {
                  await api("/meetings/" + meeting + "/attended", "PUT", { qr: card.qr });
                  setOpen(false);
                  done();
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Validar presença de {card.name}
            </button>
          ) : (
            !error && <video muted playsInline ref={video} style={{ width: "100%", maxHeight: "50vh" }} />
          )}
        </Modal>
      )}
    </>
  );
}
