import { useLayoutEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { api, invalidateQueries, meetingDate, useQuery, type Meeting } from "./api";
import { ErrorBox, Loading, Modal } from "./ui";
import {
  collectibleArtPath, collectibleNumber, type CollectibleDistribution, type CollectibleEdition,
  type CollectibleEditionInput, type CollectibleExport, type CollectibleMetadata,
} from "../shared/collectibles";
import { collectibleZip, downloadCollectible, printableCard } from "./collectible-print";
import "./collectibles.css";

type MemberOption = { id: string; name: string; status: string };
type MeetingOptions = { data: Meeting[]; more: boolean; busy: boolean; next: () => Promise<void> };
type Proposal = { data: CollectibleEditionInput; edit: boolean };
const path = "/admin/collectibles";
const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const previewUrl = (file: string) => "/api" + path + "/preview?path=" + encodeURIComponent(file);
const svgName = (edition: number, serial: number) => `clube-dos-gamers-edicao-${collectibleNumber(edition)}-exemplar-${collectibleNumber(serial)}.svg`;

export default function AdminCollectibles({ meetings, members }: { meetings: MeetingOptions; members: MemberOption[] }) {
  const [pages, setPages] = useState<number[]>([]);
  const listPath = pages.length ? path + "?before=" + pages.at(-1) : path;
  const query = useQuery<{ editions: CollectibleEdition[]; next: number | null }>(listPath);
  const [editing, setEditing] = useState<CollectibleEdition>();
  const [proposal, setProposal] = useState<Proposal>();
  const [release, setRelease] = useState<CollectibleEdition>();
  const [selected, setSelected] = useState<number>();
  const [exported, setExported] = useState<{ edition: number; rows: CollectibleExport[] }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const inFlight = useRef(false);
  const active = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const copiesPath = selected ? path + "/" + selected + "/copies" : null;
  const copies = useQuery<CollectibleDistribution[]>(copiesPath);
  const editions = query.data?.editions ?? [];
  useLayoutEffect(() => {
    active.current = true;
    const clear = () => setExported(undefined);
    const hide = () => { if (document.hidden) clear(); };
    window.addEventListener("pagehide", clear);
    document.addEventListener("visibilitychange", hide);
    return () => {
      active.current = false;
      clear();
      window.removeEventListener("pagehide", clear);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);

  async function run(action: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try { await action(); }
    catch (failure) { if (active.current) setError((failure as Error).message); }
    finally { inFlight.current = false; if (active.current) setBusy(false); }
  }

  async function save(current: Proposal) {
    const { edition, printRun: _run, meeting: _meeting, ...data } = current.data;
    await api(current.edit ? path + "/" + edition : path, current.edit ? "PATCH" : "POST", current.edit ? data : current.data);
    invalidateQueries(path, "/collectibles");
    if (!active.current) return;
    setEditing(undefined);
    form.current?.reset();
    setProposal(undefined);
    setMessage(current.edit ? "Metadados corrigidos." : "Tiragem emitida. Os exemplares já podem ser exportados e vinculados.");
  }

  return <section className="card collectible-admin">
    <h2>Cartas colecionáveis</h2>
    <ErrorBox error={(!proposal && !release && error) || query.error} retry={query.error ? query.retry : undefined} />
    {message && <p role="status">{message}</p>}
    {query.loading && <Loading />}
    {query.data && <>
      <h3>{editing ? "Corrigir edição " + collectibleNumber(editing.edition) : "Cadastrar edição"}</h3>
      <form ref={form} key={editing?.edition ?? "new"} className="collectible-admin-form" onSubmit={event => {
        event.preventDefault();
        setError("");
        const fields = new FormData(event.currentTarget);
        const data: CollectibleMetadata = {
          title: String(fields.get("title")).trim(), game: String(fields.get("game")).trim(),
          front: String(fields.get("front")).trim(), back: String(fields.get("back")).trim(),
        };
        if (!data.title || !data.game || !collectibleArtPath.test(data.front) || !collectibleArtPath.test(data.back) || data.front === data.back) {
          setError("Preencha personagem e jogo e escolha dois arquivos WebP diferentes em /assets/collectibles/.");
          return;
        }
        setProposal({ edit: Boolean(editing), data: {
          ...data, edition: editing?.edition ?? Number(fields.get("edition")),
          meeting: editing?.meeting ?? Number(fields.get("meeting")),
          printRun: editing?.printRun ?? Number(fields.get("printRun")),
        } });
      }}>
        {!editing && <label>Número da edição <input name="edition" type="number" min="1" max="9999" required /></label>}
        <label>Personagem <input name="title" maxLength={100} defaultValue={editing?.title} required /></label>
        <label>Jogo <input name="game" maxLength={100} defaultValue={editing?.game} required /></label>
        {!editing && <>
          <label>Encontro <select name="meeting" defaultValue="" required>
            <option value="" disabled>Selecione o encontro</option>
            {meetings.data.map(meeting => <option key={meeting.id} value={meeting.id}>{meeting.title} · {meetingDate(meeting.starts)}</option>)}
          </select></label>
          {meetings.more && <button type="button" className="text-button" disabled={meetings.busy}
            onClick={() => void meetings.next()}>Carregar encontros anteriores</button>}
          <label>Tiragem definitiva <input name="printRun" type="number" min="1" max="50" required /></label>
        </>}
        <label>Arquivo da frente <input name="front" placeholder="/assets/collectibles/001-front.webp"
          maxLength={180} autoComplete="off" defaultValue={editing?.front} required /></label>
        <label>Arquivo do verso <input name="back" placeholder="/assets/collectibles/001-back.webp"
          maxLength={180} autoComplete="off" defaultValue={editing?.back} required /></label>
        <div className="collectible-actions">
          <button className="primary" disabled={busy}>Pré-visualizar edição</button>
          {editing && <button className="secondary" type="button" onClick={() => setEditing(undefined)}>Cancelar correção</button>}
        </div>
      </form>
      <h3>Tiragens emitidas</h3>
      {!editions.length && <p>Nenhuma tiragem emitida.</p>}
      {editions.map(edition => <div className="collectible-admin-edition" key={edition.edition}>
        <strong>{edition.title} · Edição {collectibleNumber(edition.edition)}</strong>
        <p>{edition.claimed}/{edition.printRun} resgatadas · {edition.releasedAt ? "Lançada" : "Aguardando lançamento"}</p>
        <div className="collectible-actions">
          <button className="secondary" aria-expanded={selected === edition.edition} onClick={() => {
            setSelected(selected === edition.edition ? undefined : edition.edition);
            setExported(undefined);
          }}>Exemplares</button>
          <button className="secondary" disabled={busy} onClick={() => { setEditing(edition); form.current?.scrollIntoView({ block: "start" }); }}>
            Corrigir metadados
          </button>
          {!edition.releasedAt && <button className="secondary" disabled={busy} onClick={() => { setError(""); setRelease(edition); }}>Lançar edição</button>}
        </div>
        {selected === edition.edition && <>
          <ErrorBox error={copies.error} retry={copies.retry} />
          {copies.loading && <Loading />}
          <button className="secondary" disabled={busy} onClick={() => void run(async () => {
            const rows = await api<CollectibleExport[]>(path + "/" + edition.edition + "/export", "POST");
            if (active.current && !document.hidden) setExported({ edition: edition.edition, rows });
          })}>Preparar arquivos de impressão</button>
          {exported?.edition === edition.edition && <PrintFiles {...exported} close={() => setExported(undefined)} />}
          {copies.data?.map(copy => <div className="collectible-distribution" key={copy.serial}>
            <strong>Exemplar {collectibleNumber(copy.serial)}/{collectibleNumber(edition.printRun)}</strong>
            {copy.claimedAt !== null ? <p>Resgatado por {copy.owner} · {dateTime.format(copy.claimedAt * 1000)}</p>
              : <form key={copy.reservedBy} onSubmit={event => {
                event.preventDefault();
                const value = String(new FormData(event.currentTarget).get("recipient"));
                void run(async () => {
                  await api(copiesPath + "/" + copy.serial + "/recipient", "PUT", { member: value || null, expected: copy.reservedBy });
                  invalidateQueries(copiesPath!);
                  if (active.current) setMessage("Vínculo do exemplar atualizado.");
                });
              }}>
                <p>{copy.recipient ? "Reservado para " + copy.recipient : "Disponível sem vínculo"}</p>
                <label>Destinatário do exemplar {collectibleNumber(copy.serial)}
                  <select name="recipient" defaultValue={copy.reservedBy ?? ""} disabled={busy}>
                    <option value="">Sem vínculo</option>
                    {copy.reservedBy && !members.some(member => member.id === copy.reservedBy && member.status === "active") &&
                      <option value={copy.reservedBy} disabled>{copy.recipient ?? "Integrante indisponível"}</option>}
                    {members.filter(member => member.status === "active").map(member =>
                      <option value={member.id} key={member.id}>{member.name}</option>)}
                  </select>
                </label>
                <button className="secondary" disabled={busy}>Salvar vínculo</button>
              </form>}
          </div>)}
        </>}
      </div>)}
      {(pages.length > 0 || query.data.next !== null) && <div className="collectible-actions">
        <button className="secondary" disabled={!pages.length} onClick={() => { setSelected(undefined); setExported(undefined); setPages(previous => previous.slice(0, -1)); }}>Mais recentes</button>
        <button className="secondary" disabled={query.data.next === null}
          onClick={() => { setSelected(undefined); setExported(undefined); setPages(previous => [...previous, query.data!.next!]); }}>Anteriores</button>
      </div>}
    </>}
    {proposal && <EditionPreview proposal={proposal} error={error} busy={busy} meetings={meetings.data}
      close={() => { setProposal(undefined); setError(""); }} save={() => void run(() => save(proposal))} />}
    {release && <Modal title="Confirmar lançamento" locked={busy} close={() => { setRelease(undefined); setError(""); }}>
      <p>A edição {collectibleNumber(release.edition)} aparecerá no álbum. Integrantes com presença confirmada poderão resgatar os exemplares disponíveis.</p>
      <p>Confira a distribuição antes de confirmar. O lançamento é definitivo.</p>
      <ErrorBox error={error} />
      <button className="primary" disabled={busy} onClick={() => void run(async () => {
        await api(path + "/" + release.edition + "/release", "POST");
        invalidateQueries(path, "/collectibles");
        if (active.current) { setRelease(undefined); setMessage("Edição lançada no álbum."); }
      })}>Confirmar lançamento da edição</button>
    </Modal>}
  </section>;
}

function EditionPreview({ proposal, meetings, error, busy, close, save }: {
  proposal: Proposal; meetings: Meeting[]; error: string; busy: boolean; close: () => void; save: () => void;
}) {
  const [loaded, setLoaded] = useState({ front: false, back: false });
  const [failed, setFailed] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const data = proposal.data;
  return <Modal title={proposal.edit ? "Revisar correção" : "Revisar tiragem definitiva"} locked={busy} close={close}>
    <p><strong>{data.title}</strong> · {data.game} · Edição {collectibleNumber(data.edition)}</p>
    <p>{meetings.find(meeting => meeting.id === data.meeting)?.title ?? "Encontro já vinculado"} · {data.printRun} exemplares</p>
    <div className="collectible-print-preview">{(["front", "back"] as const).map(side => <figure key={side}>
      <img src={previewUrl(data[side])} alt={side === "front" ? "Prévia da frente" : "Prévia do verso"}
        onLoad={() => setLoaded(current => ({ ...current, [side]: true }))} onError={() => setFailed(true)} />
      <figcaption>{side === "front" ? "Frente" : "Verso sem QR"}</figcaption>
    </figure>)}</div>
    <ErrorBox error={error || (failed ? "Não foi possível abrir as duas artes. Confira os arquivos WebP e o limite de 350 KiB." : "")} />
    {!proposal.edit && <>
      <p>A confirmação grava os QR Codes e a tiragem permanentemente. Cada exemplar recebe um número de série. O lançamento será confirmado em outra etapa.</p>
      <label><input type="checkbox" checked={accepted} onChange={event => setAccepted(event.target.checked)} /> Conferi as artes, o encontro e a tiragem.</label>
    </>}
    <button className="primary" disabled={busy || !loaded.front || !loaded.back || (!proposal.edit && !accepted)} onClick={save}>
      {proposal.edit ? "Confirmar correção" : "Confirmar e gerar tiragem"}
    </button>
  </Modal>;
}

function PrintFiles({ edition, rows, close }: { edition: number; rows: CollectibleExport[]; close: () => void }) {
  const codes = useRef<HTMLDivElement>(null);
  function files() {
    return Array.from(codes.current!.querySelectorAll("svg")).map((svg, i) => ({
      name: svgName(edition, rows[i].serial), svg: printableCard(svg, edition, rows[i].serial),
    }));
  }
  const prefix = "clube-dos-gamers-edicao-" + collectibleNumber(edition);
  return <div className="collectible-exports">
    <p>Arquivos restritos à administração e à gráfica responsável pela tiragem.</p>
    <div ref={codes} hidden>{rows.map(row => <QRCodeSVG key={row.serial} value={row.qr} size={320} level="M" marginSize={4}
      bgColor="#ffffff" fgColor="#000000" />)}</div>
    <div className="collectible-actions">
      <button className="secondary" onClick={() => downloadCollectible(prefix + ".csv",
        "edicao,exemplar,qr\r\n" + rows.map(row => `${edition},${row.serial},${row.qr}`).join("\r\n") + "\r\n", "text/csv;charset=utf-8")}>Baixar CSV</button>
      <button className="secondary" onClick={() => downloadCollectible(prefix + ".zip", collectibleZip(files()), "application/zip")}>Baixar lote de SVGs</button>
      <button className="text-button" onClick={close}>Fechar arquivos</button>
    </div>
    <ul>{rows.map((row, index) => <li key={row.serial}>
      <button className="secondary" onClick={() => {
        const svg = codes.current?.querySelectorAll("svg")[index];
        if (svg) downloadCollectible(svgName(edition, row.serial), printableCard(svg, edition, row.serial), "image/svg+xml;charset=utf-8");
      }}>Baixar SVG do exemplar {collectibleNumber(row.serial)}</button>
    </li>)}</ul>
  </div>;
}
