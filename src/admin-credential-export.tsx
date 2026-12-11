import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { api } from "./api";
import { ErrorBox } from "./ui";

type Card = {name:string;number:number;qr:string};

function download(card:Card) {
  const svg = document.getElementById("member-qr-" + card.number)?.querySelector("svg");
  if (!svg) return;
  const markup = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([markup], {type:"image/svg+xml;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = `clube-dos-gamers-membro-${String(card.number).padStart(4,"0")}.svg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

export function AdminCredentialExport() {
  const [cards,setCards] = useState<Card[]>([]);
  const [error,setError] = useState("");
  const [loading,setLoading] = useState(false);
  async function generate() {
    setLoading(true);
    setError("");
    try {
      const response = await api<{cards:Card[]}>("/admin/credentials/export","POST",{});
      setCards(response.cards);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return <section className="card">
    <h2>QRs permanentes das carteirinhas</h2>
    <p>Gera ou reutiliza o QR permanente dos integrantes ativos para imprimir. Reemitir pela própria carteirinha invalida o código anterior.</p>
    <ErrorBox error={error} />
    <button className="secondary" onClick={generate} disabled={loading}>
      {loading ? "Preparando SVGs…" : "Gerar SVGs para impressão"}
    </button>
    {!!cards.length && <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:16,marginTop:18}}>
      {cards.map(card => <article className="card" key={card.number} style={{textAlign:"center"}}>
        <h3>{card.name}</h3>
        <p>Membro #{String(card.number).padStart(4,"0")}</p>
        <div id={"member-qr-" + card.number}>
          <QRCodeSVG value={card.qr} size={220} level="M" marginSize={4} title={"QR permanente de " + card.name} />
        </div>
        <button className="secondary" onClick={() => download(card)}>Baixar SVG</button>
      </article>)}
    </div>}
  </section>;
}
