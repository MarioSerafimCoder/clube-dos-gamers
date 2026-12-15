import { downloadQR } from "./download-qr";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { api } from "./api";
import { ErrorBox } from "./ui";

type Card = { name: string; number: number; joined: number; qr: string };
const joinedDate = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Fortaleza" });

export function AdminCredentialExport() {
  const [cards,setCards] = useState<Card[]>([]);
  const [page, setPage] = useState(0);
  const [error,setError] = useState("");
  const [loading,setLoading] = useState(false);
  async function generate() {
    setLoading(true);
    setCards([]);
    setError("");
    try {
      const response = await api<{cards:Card[]}>("/admin/credentials/export","POST",{});
      setCards(response.cards);
      setPage(0);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setLoading(false);
    }
  }
  const pageSize = 24;
  const totalPages = Math.ceil(cards.length / pageSize);
  return <section className="card">
    <h2>QRs permanentes das carteirinhas</h2>
    <p>Baixe o QR original de cada integrante ativo, incluindo fundadores e administradores.</p>
    <ErrorBox error={error} />
    <button className="secondary" onClick={generate} disabled={loading}>
      {loading ? "Preparando SVGs…" : "Gerar SVGs para impressão"}
    </button>
    {totalPages > 1 && <nav className="row" aria-label="Páginas de credenciais">
      <button type="button" className="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
      <span role="status">Página {page + 1} de {totalPages} · {cards.length} credenciais</span>
      <button type="button" className="secondary" disabled={page + 1 === totalPages} onClick={() => setPage(page + 1)}>Próxima</button>
    </nav>}
    {!!cards.length && <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:16,marginTop:18}}>
      {cards.slice(page * pageSize, (page + 1) * pageSize).map(card => <article className="card" key={card.number} style={{textAlign:"center"}}>
        <h3>{card.name}</h3>
        <p>Membro #{String(card.number).padStart(4,"0")} · Ingresso em {joinedDate.format(card.joined * 1000)}</p>
        <div id={"member-qr-" + card.number}>
          <QRCodeSVG value={card.qr} size={220} level="M" marginSize={4} title={"QR permanente de " + card.name} />
        </div>
        <button className="secondary" onClick={() => downloadQR("member-qr-" + card.number, card.number)}>Baixar SVG</button>
      </article>)}
    </div>}
  </section>;
}
