import { downloadQR } from "./download-qr";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ApiError, api, useQuery, type MeetingFull } from "./api";
import { Avatar, ErrorBox, Icon, Loading, Modal } from "./ui";

import { useClub } from "./context";

const Code = lazy(() => import("qrcode.react").then((m) => ({ default: m.QRCodeSVG })));
const path = "/credential/qr";

export function CredentialQR({name, number, shortLabel}: {name: string; number?: number; shortLabel?: boolean}) {
  const [open, setOpen] = useState(false);
  const query = useQuery<{ qr: string }>(open ? path : null);
  return (
    <>
      <button className="secondary credential-present" type="button" onClick={() => setOpen(true)}>
        <Icon name="qr" />{shortLabel ? "Mostrar QR" : "Apresentar QR da carteirinha"}
      </button>
      {open && (
        <Modal title="Sua carteirinha" className="credential-dialog" close={() => setOpen(false)}>
          <ErrorBox error={query.error} retry={query.retry} />
          {query.loading && <Loading />}
          {query.data && (
            <div id="personal-qr" className="credential-qr-panel">
              <Suspense fallback={<Loading />}>
                <Code
                  value={query.data.qr}
                  marginSize={4}
                  size={400}
                  level="M"
                  title="QR de presença"
                />
                <h3>{name}</h3>
                {number != null && <p className="muted">Membro #{String(number).padStart(4, "0")}</p>}
                <p>Mostre este código à administração para validar sua presença.</p>
                <button className="secondary" onClick={() => downloadQR("personal-qr", number)}>
                  Baixar SVG
                </button>
              </Suspense>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

export function Scan({ meeting, done, contributions }: { meeting: number; done: () => void; contributions: MeetingFull["contributions"] }) {
  const { peopleById } = useClub();
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState<{ qr: string; name: string; number: number; member: string }>();
  const [last, setLast] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const seen = useRef(new Set<string>());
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
            if (hit && !seen.current.has(hit.data)) {
              if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(hit.data)) {
                seen.current.add(hit.data);
                setHint("QR inválido. Aponte para outra carteirinha.");
              } else {
                try {
                  const { name, number, member } = await api<{ name: string; number: number; member: string }>("/admin/credential", "POST", { qr: hit.data, meeting });
                  if (stopped) return;
                  stream?.getTracks().forEach(track => track.stop());
                  setHint("");
                  setCard({ name, number, member, qr: hit.data });
                  return;
                } catch (e) {
                  if (stopped) return;
                  if (e instanceof ApiError && (e.status === 400 || e.status === 409)) {
                    seen.current.add(hit.data);
                    setHint("Carteirinha já validada ou indisponível. Leia a próxima.");
                  } else {
                    setError("Falha na consulta. Tente novamente ou valide manualmente.");
                    stop();
                    return;
                  }
                }
              }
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
  }, [open, card, meeting, attempt]);
  return (
    <>
      <button
        className="primary meeting-scan-action"
        onClick={() => {
          setError("");
          setHint("");
          seen.current.clear();
          setCard(undefined);
          setOpen(true);
        }}
      >
        <Icon name="qr" /> Ler QR da carteirinha
      </button>
      {open && (
        <Modal title="Check-in por QR" close={() => setOpen(false)}>
          <ErrorBox error={error} />
          {hint && <p role="status">{hint}</p>}
          {card ? (<>
            <div className="row"><Avatar person={peopleById.get(card.member)} /><strong>{card.name} · #{card.number}</strong></div>
            <button
              className="primary" disabled={busy}
              onClick={async () => {
                if (busy) return;
                setBusy(true);
                try {
                  await api("/meetings/" + meeting + "/attended", "PUT", { qr: card.qr });
                  seen.current.add(card.qr);
                  setHint("Presença validada. Aponte para a próxima carteirinha.");
                  setLast(card.member);
                  setCard(undefined);
                  setError("");
                  done();
                } catch (e) {
                  setError((e as Error).message);
                } finally { setBusy(false); }
              }}
            >
              Validar presença de {card.name} #{card.number}
            </button>
            <button className="secondary" disabled={busy} onClick={() => { seen.current.add(card.qr); setCard(undefined); setError(""); }}>Ler outra carteirinha</button>
          </>) : (
            !error && <video muted playsInline ref={video} style={{ width: "100%", maxHeight: "50vh" }} />
          )}
          {!card && last && contributions.filter(c=>c.member===last && !c.validated).map(c=>
            <div className="list-row" key={c.id}><span>{c.item}</span><button className="secondary" disabled={busy} onClick={async () => {
              setBusy(true);
              try { await api("/admin/contributions/"+c.id+"/validate","PUT",{}); done(); }
              catch(e) { setError((e as Error).message); }
              finally {setBusy(false);}
            }}>Validar contribuição</button></div>)}
          {!card && error && <button className="secondary" onClick={() => {setError("");setHint("");seen.current.clear();setAttempt(n => n+1);}}>Tentar novamente</button>}
          <button className="text-button" onClick={() => setOpen(false)}>Concluir recepção / validar manualmente</button>
        </Modal>
      )}
    </>
  );
}
