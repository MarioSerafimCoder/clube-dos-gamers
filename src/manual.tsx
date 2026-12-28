import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { Icon } from "./ui";
import { compressImage } from "./images";
import { usePanel } from "./motion";
import { manualAssets, manualImagePath, manualPackage, type ManualChapter, type ManualDocument, type ManualHistory, type ManualSnapshot } from "../shared/manual";
import { defaultPdfSettings, paperSizes, pdfDimensions, type PdfSettings } from "./manual-pdf-settings";
import { chapterSearch, readingMatch } from "./manual-reading";
import "./manual.css";

type Management = { draft: string | null; published: string | null; publishedAt: number | null; snapshot: ManualSnapshot | null; history: ManualHistory };
const title = "Manual do Jogador | Clube dos Gamers";
const date = (time: number) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeZone: "America/Fortaleza" }).format(new Date(time * 1000));
const progressKey = "clube-manual-reading-v1";
function savedChapter() {
  try { return localStorage.getItem(progressKey) || ""; } catch { return ""; }
}
function Highlight({ text, query }: { text: string; query: string }) {
  const match = readingMatch(text, query);
  return match ? <>{text.slice(0, match.start)}<mark>{text.slice(match.start, match.end)}</mark>{text.slice(match.end)}</> : <>{text}</>;
}
function ThemeIcon({ dark }: { dark: boolean }) {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{dark
    ? <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/></>
    : <path d="M20.5 14.5A8.7 8.7 0 0 1 9.5 3.5a8.7 8.7 0 1 0 11 11Z"/>}</svg>;
}
function withReferences(text: string, snapshot: ManualSnapshot, current: string) {
  const matches = snapshot.document.chapters.filter(chapter => chapter.slug !== current).flatMap(chapter => {
    const match = readingMatch(text, `capítulo ${chapter.title}`);
    return match ? [{ ...match, chapter }] : [];
  }).sort((a, b) => a.start - b.start);
  let offset = 0;
  const parts = [];
  for (const match of matches) {
    if (match.start < offset) continue;
    parts.push(text.slice(offset, match.start), <a key={match.chapter.slug} href={`#/manual/${match.chapter.slug}`}>{text.slice(match.start, match.end)}</a>);
    offset = match.end;
  }
  return <>{parts}{text.slice(offset)}</>;
}

function ManualImage({ image, revision, eager }: { image: ManualChapter["images"][number]; revision: string; eager: boolean }) {
  return <img className="manual-illustration" src={manualImagePath(revision, image.asset)} alt={image.alt} loading={eager ? "eager" : "lazy"} decoding="async" />;
}

function PdfDialog({ close, generated, opener }: { close: () => void; generated: () => void; opener: HTMLButtonElement }) {
  const { ref: dialog } = usePanel<HTMLDialogElement>(close);
  useEffect(() => () => {
    requestAnimationFrame(() => {
      if (opener.isConnected && !document.querySelector("dialog[open]")) opener.focus({ preventScroll: true });
    });
  }, [opener]);
  const [settings, setSettings] = useState<PdfSettings>({ ...defaultPdfSettings });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    if (busy) return;
    setError("");
    try {
      pdfDimensions(settings);
      setBusy(true);
      const [current, { createManualPdf }, { loadPdfFonts }] = await Promise.all([
        api<ManualSnapshot>("/manual"), import("./manual-pdf"), import("./manual-pdf-fonts"),
      ]);
      const bytes = await createManualPdf(current, settings, undefined, await loadPdfFonts());
      const panel = dialog.current;
      if (!panel?.open) return;
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes).buffer], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url; link.download = `manual-do-jogador-${settings.size.toLowerCase()}.pdf`;
      link.hidden = true;
      try { panel.appendChild(link); link.click(); }
      finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 60000); }
      generated(); close();
    } catch (e) { setError("Não foi possível gerar o PDF. " + (e as Error).message); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="manual-pdf-dialog" aria-labelledby="manual-pdf-title" onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={event => { event.preventDefault(); void download(); }}>
      <h2 id="manual-pdf-title">Configurar PDF</h2>
      <p>Baixe uma cópia da edição atual, pronta para impressão.</p>
      <fieldset disabled={busy}>
        <label>Formato do papel<select value={settings.size} onChange={event => setSettings({ ...settings, size: event.target.value as PdfSettings["size"] })}>
          {Object.entries(paperSizes).map(([name, [width, height]]) => <option key={name} value={name}>{name} · {width} × {height} mm</option>)}
          <option value="Personalizado">Personalizado</option>
        </select></label>
        {settings.size === "Personalizado" && <div className="manual-pdf-row">
          <label>Largura (mm)<input required type="number" min="80" max="420" step="0.1" value={Number.isNaN(settings.width) ? "" : settings.width} onChange={event => setSettings({ ...settings, width: event.target.valueAsNumber })} /></label>
          <label>Altura (mm)<input required type="number" min="100" max="594" step="0.1" value={Number.isNaN(settings.height) ? "" : settings.height} onChange={event => setSettings({ ...settings, height: event.target.valueAsNumber })} /></label>
        </div>}
        <label>Sangria por lado (mm)<input required type="number" min="0" max="10" step="0.5" value={Number.isNaN(settings.bleed) ? "" : settings.bleed} onChange={event => setSettings({ ...settings, bleed: event.target.valueAsNumber })} /></label>
        <label className="manual-pdf-check"><input type="checkbox" checked={settings.cropMarks} onChange={event => setSettings({ ...settings, cropMarks: event.target.checked })} /> Incluir marcas de corte</label>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="manual-pdf-actions"><button type="button" className="manual-button" disabled={busy} onClick={close}>Cancelar</button><button type="submit" className="manual-button manual-print" disabled={busy}>{busy ? "Gerando PDF…" : "Baixar PDF"}</button></div>
    </form>
  </dialog>;
}

function Chapter({ chapter, index, snapshot, eager }: { chapter: ManualChapter; index: number; snapshot: ManualSnapshot; eager: boolean }) {
  const chapterNumber = String(index + 1).padStart(2, "0");
  const pictures = chapter.images.map((image, i) => <ManualImage key={image.asset + i} image={image} revision={snapshot.id} eager={eager || index === 0} />);
  const blocks = chapter.blocks.map((block, i) => <section key={i} id={`${chapter.slug}-bloco-${i}`} tabIndex={-1} className={"manual-block" + (block.emphasis ? " manual-emphasis" : "")}>
    {block.title && <h3>{block.title}</h3>}
    {block.text.split("\n").filter(Boolean).map((line, j) => <p key={j}>{withReferences(line, snapshot, chapter.slug)}</p>)}
  </section>);
  if (chapter.layout === "cover" || chapter.layout === "closing") {
    return <section id={chapter.slug} tabIndex={-1} className={`manual-sheet manual-special manual-${chapter.layout}`} aria-labelledby={`manual-title-${chapter.slug}`}>
      <div className="manual-special-art">{pictures}</div>
      <div className="manual-special-content">
        <p className="manual-kicker">{chapter.label}</p>
        {chapter.layout === "cover" ? <h1 id={`manual-title-${chapter.slug}`}>MANUAL DO <strong>JOGADOR</strong></h1> : <h2 id={`manual-title-${chapter.slug}`}>{chapter.title}</h2>}
        {chapter.intro && <p className="manual-special-intro">{chapter.intro}</p>}
        {chapter.layout === "cover" ? <div className="manual-cover-credit"><img src="/brand/arcade-dark.svg" alt="Clube dos Gamers" /><p>{snapshot.document.edition}</p>{snapshot.publishedAt && <p>Atualizado em {date(snapshot.publishedAt)}</p>}</div> : <div className="manual-ending-credit">{blocks}<a href="#/">Acessar o Clube dos Gamers</a></div>}
      </div>
    </section>;
  }
  return <section id={chapter.slug} tabIndex={-1} className={`manual-sheet manual-${chapter.theme} manual-layout-${chapter.layout}`} aria-labelledby={`manual-title-${chapter.slug}`}>
    <header className="manual-chapter-heading"><p className="manual-kicker">{chapter.label}</p><h2 id={`manual-title-${chapter.slug}`}>{chapter.title}</h2>{chapter.intro && <p className="manual-intro">{chapter.intro}</p>}</header>
    <div className="manual-chapter-body">
      {pictures.length > 0 && <div className="manual-pictures">{pictures}</div>}
      <div className="manual-blocks">{blocks}</div>
    </div>
    <footer className="manual-sheet-footer"><span>Clube dos Gamers / Manual do Jogador</span><span>{chapterNumber}</span></footer>
  </section>;
}

function Reader({ route, canEdit }: { route: string; canEdit: boolean }) {
  const [snapshot, setSnapshot] = useState<ManualSnapshot>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [dark, setDark] = useState(false);
  const [pdfOpener, setPdfOpener] = useState<HTMLButtonElement | null>(null);
  const [notice, setNotice] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState("");
  const [progress, setProgress] = useState(0);
  const [resume, setResume] = useState(savedChapter);
  const sidebar = useRef<HTMLElement>(null);
  const searchTarget = useRef("");
  const get = useCallback(async (signal?: AbortSignal) => {
    setError("");
    try { setSnapshot(await api<ManualSnapshot>("/manual", "GET", undefined, signal)); }
    catch (e) { if (!signal?.aborted) setError((e as Error).message); }
  }, []);
  useEffect(() => { const controller = new AbortController(); void get(controller.signal); return () => controller.abort(); }, [get]);
  const selected = route.split("/")[2];
  useEffect(() => {
    if (!snapshot || !selected) return;
    const target = document.getElementById(searchTarget.current || selected);
    searchTarget.current = "";
    if (!target) return;
    const frame = requestAnimationFrame(() => { target.scrollIntoView({ block: "start" }); target.focus({ preventScroll: true }); });
    return () => cancelAnimationFrame(frame);
  }, [snapshot, selected]);
  useEffect(() => { if (!selected) window.scrollTo(0, 0); }, [selected]);
  useEffect(() => {
    if (!snapshot) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const chapters = snapshot.document.chapters;
      let current = chapters[0].slug;
      for (const chapter of chapters) {
        const element = document.getElementById(chapter.slug);
        if (element && element.getBoundingClientRect().top <= 120) current = chapter.slug;
      }
      const maximum = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(maximum > 0 ? Math.min(100, Math.max(0, window.scrollY / maximum * 100)) : 0);
      setActive(current);
      if (current !== chapters[0].slug) {
        try { localStorage.setItem(progressKey, current); } catch { /* Storage is optional. */ }
        setResume("");
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); };
  }, [snapshot]);
  useEffect(() => {
    const panel = sidebar.current;
    const link = panel?.querySelector<HTMLElement>(".manual-toc-link.is-current");
    if (!panel || !link || getComputedStyle(panel).position !== "sticky") return;
    const bounds = panel.getBoundingClientRect(), item = link.getBoundingClientRect();
    if (item.bottom > bounds.bottom) panel.scrollTop += item.bottom - bounds.bottom + 8;
    else if (item.top < bounds.top) panel.scrollTop -= bounds.top - item.top + 8;
  }, [active, query]);
  const filtered = snapshot?.document.chapters.map(chapter => ({ chapter, ...chapterSearch(chapter, query) })).filter(result => result.matches) ?? [];
  const current = active || selected || snapshot?.document.chapters[0].slug;
  const resumeChapter = !selected && snapshot?.document.chapters.find(chapter => chapter.slug === resume && chapter.layout !== "cover");
  async function copy() {
    try { await navigator.clipboard.writeText(location.origin + "/manual" + (current && current !== snapshot?.document.chapters[0].slug ? "/" + current : "")); setNotice("Link copiado."); }
    catch { setNotice("Copie o endereço do navegador para compartilhar."); }
  }
  return <div id="manual-reader" className={dark ? "manual-reader-dark" : ""}>
    <header className="manual-toolbar">
      <a href="#/" className="manual-brand"><img src="/brand/arcade-dark.svg" alt="Clube dos Gamers" /></a>
      <span className="manual-toolbar-title">Manual do Jogador</span>
      <div className="manual-toolbar-actions">
        {canEdit && <a className="manual-button manual-edit-link" href="#/manual/editar">Editar manual</a>}
        <button type="button" className="manual-button manual-copy" onClick={copy}>Copiar link</button>
        <button type="button" className="manual-button manual-mode" onClick={() => setDark(value => !value)} aria-pressed={dark} aria-label={dark ? "Modo claro" : "Modo escuro"} title={dark ? "Modo claro" : "Modo escuro"}><ThemeIcon dark={dark} /></button>
        <button type="button" className="manual-button manual-print" onClick={event => { setNotice(""); setPdfOpener(event.currentTarget); }} disabled={!snapshot}>Gerar PDF</button>
        <a className="manual-button manual-back" href="#/" aria-label="Voltar ao Clube dos Gamers"><Icon name="home" /></a>
        <details className="manual-mobile-options"><summary className="manual-button">Opções</summary><div>
          <button type="button" onClick={event => { event.currentTarget.closest("details")?.removeAttribute("open"); void copy(); }}>Copiar link</button>
          {canEdit && <a href="#/manual/editar">Editar manual</a>}
          <a href="#/">Voltar ao Clube dos Gamers</a>
        </div></details>
      </div>
      <div className="manual-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
    </header>
    {pdfOpener && <PdfDialog opener={pdfOpener} close={() => setPdfOpener(null)} generated={() => setNotice("PDF gerado. Confira os downloads do navegador.")} />}
    <div className="manual-notice" role="status">{notice}</div>
    {error ? <div className="manual-status" role="alert"><p>{error}</p><button className="manual-button" onClick={() => void get()}>Tentar novamente</button></div> : !snapshot ? <div className="manual-status" role="status">Carregando manual…</div> : <div className="manual-reader-grid">
      <aside className="manual-sidebar" ref={sidebar}>
        <div className="manual-sidebar-heading"><p className="manual-sidebar-kicker">{snapshot.document.edition}</p><h2>Sumário</h2>{snapshot.publishedAt && <p className="manual-date">Atualizado em {date(snapshot.publishedAt)}</p>}</div>
        <button className="manual-mobile-toc manual-button" type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? "Fechar sumário" : "Abrir sumário e pesquisa"}</button>
        <button className="manual-mobile-copy manual-button" type="button" onClick={copy}>Copiar link</button>
        <div className={`manual-toc${expanded ? " manual-toc-open" : ""}`}>
          <label className="manual-search">Pesquisar no manual<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Ex. Final Score" /></label>
          <nav aria-label="Capítulos do manual">
            {filtered.map(({ chapter, snippet, blockIndex }) => <a key={chapter.slug} aria-current={chapter.slug === current ? "location" : undefined} className={"manual-toc-link" + (chapter.slug === current ? " is-current" : "")} href={`#/manual/${chapter.slug}`} onClick={() => {
              setExpanded(false); setResume("");
              const target = blockIndex >= 0 ? `${chapter.slug}-bloco-${blockIndex}` : chapter.slug;
              if (selected === chapter.slug) { const element = document.getElementById(target); element?.scrollIntoView({ block: "start" }); element?.focus({ preventScroll: true }); }
              else searchTarget.current = target;
            }}><span><Highlight text={chapter.label} query={query} /></span><strong><Highlight text={chapter.title} query={query} /></strong>{snippet && <small><Highlight text={snippet} query={query} /></small>}</a>)}
            {!filtered.length && <p>Nenhum capítulo encontrado.</p>}
          </nav>
        </div>
      </aside>
      <main id="main-content" className="manual-content" tabIndex={-1}>
        {resumeChapter && <div className="manual-resume"><span>Continue de onde parou</span><a href={`#/manual/${resumeChapter.slug}`} onClick={() => setResume("")}>{resumeChapter.title} →</a><button type="button" onClick={() => setResume("")} aria-label="Dispensar sugestão">×</button></div>}
        {snapshot.document.chapters.map((chapter, index, chapters) => <div className="manual-chapter-wrapper" key={chapter.slug}><Chapter chapter={chapter} index={index} snapshot={snapshot} eager={false} />
          <nav className="manual-chapter-nav" aria-label={`Navegação de ${chapter.title}`}>
            {index > 0 ? <a href={`#/manual/${chapters[index - 1].slug}`}><small>Anterior</small><strong>← {chapters[index - 1].title}</strong></a> : <span />}
            {index < chapters.length - 1 && <a href={`#/manual/${chapters[index + 1].slug}`}><small>Próximo capítulo</small><strong>{chapters[index + 1].title} →</strong></a>}
          </nav>
        </div>)}
        <details className="manual-version"><summary>Sobre esta versão</summary><p>{snapshot.document.edition} · Revisão digital {snapshot.id.slice(0, 8)}</p>{snapshot.publishedAt && <p>Atualizado em {date(snapshot.publishedAt)}</p>}{snapshot.summary && <p>{snapshot.summary}</p>}</details>
        <div className="manual-bottom"><a href="#/manual">Voltar ao início do manual</a><a href="#/">Voltar ao Clube dos Gamers</a></div>
      </main>
    </div>}
  </div>;
}

function Editor() {
  const [management, setManagement] = useState<Management>();
  const [document, setDocument] = useState<ManualDocument>();
  const [source, setSource] = useState<string>();
  const [chapterIndex, setChapterIndex] = useState(0);
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState(false);
  const [localImages, setLocalImages] = useState<Record<string, string>>({});
  const [manifestFile, setManifestFile] = useState<File>();
  const [packageImages, setPackageImages] = useState<File[]>([]);
  const urls = useRef<string[]>([]);
  async function load() {
    const data = await api<Management>("/admin/manual");
    setManagement(data); setDocument(data.snapshot?.document); setSource(data.snapshot?.id); setDirty(false); setPreview(false);
  }
  useEffect(() => { void load().catch(e => setMessage((e as Error).message)); return () => urls.current.forEach(URL.revokeObjectURL); }, []);
  const chapter = document?.chapters[chapterIndex];
  const change = (patch: Partial<ManualChapter>) => {
    if (!document || !chapter) return;
    setDocument({ ...document, chapters: document.chapters.map((item, i) => i === chapterIndex ? { ...item, ...patch } : item) }); setDirty(true);
  };
  async function perform(task: () => Promise<void>) {
    setBusy(true); setMessage("");
    try { await task(); } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); }
  }
  const save = () => perform(async () => {
    if (!document || !management) return;
    const result = await api<{ id: string }>("/admin/manual/draft", "PUT", { expected: management.draft, document, summary });
    await load(); setSource(result.id); setSummary(""); setMessage("Rascunho salvo. Os membros continuam vendo a versão publicada.");
  });
  const publish = () => perform(async () => {
    if (!management?.draft || dirty) return;
    await api("/admin/manual/publish", "POST", { revision: management.draft });
    await load(); setMessage("Nova revisão publicada para os integrantes.");
  });
  const importPackage = () => perform(async () => {
    if (!manifestFile || !management) return;
    const manifest = manualPackage.parse(JSON.parse(await manifestFile.text()));
    const files = new Map(packageImages.map(file => [file.name, file]));
    const images = await Promise.all(manualAssets(manifest.document).map(async asset => {
      const file = files.get(manifest.assets[asset]);
      if (!file || file.size > 512 * 1024) throw Error("Imagem do pacote ausente ou maior que 512 KiB.");
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer())), byte => byte.toString(16).padStart(2, "0")).join("");
      if (hash !== asset) throw Error(`Imagem diferente do manifesto: ${file.name}`);
      return { asset, file };
    }));
    for (const [index, item] of images.entries()) {
      setMessage(`Importando imagens ${index + 1} de ${images.length}…`);
      const blob = new Blob([item.file], { type: /\.webp$/i.test(item.file.name) ? "image/webp" : "image/jpeg" });
      const uploaded = await api<{ asset: string }>("/admin/manual/media", "POST", blob);
      if (uploaded.asset !== item.asset) throw Error("Imagem importada com identificador inesperado.");
    }
    await api("/admin/manual/draft", "PUT", { expected: management.draft, summary: manifest.summary, document: manifest.document });
    await load(); setMessage("Pacote importado como rascunho. Confira a prévia e publique quando estiver pronto.");
  });
  const upload = (file: File, index?: number) => perform(async () => {
    if (!chapter) return;
    const blob = await compressImage(file);
    const { asset } = await api<{ asset: string }>("/admin/manual/media", "POST", blob);
    const url = URL.createObjectURL(blob); urls.current.push(url); setLocalImages(images => ({ ...images, [asset]: url }));
    const images = chapter.images.slice();
    const item = { asset, alt: index === undefined ? file.name.replace(/\.[^.]+$/, "") : images[index].alt };
    if (index === undefined) images.push(item); else images[index] = item;
    change({ images });
  });
  const reorder = (offset: number) => {
    if (!document || chapterIndex < 1 || chapterIndex >= document.chapters.length - 1) return;
    const next = chapterIndex + offset;
    if (next < 1 || next >= document.chapters.length - 1) return;
    const chapters = document.chapters.slice(); [chapters[chapterIndex], chapters[next]] = [chapters[next], chapters[chapterIndex]];
    setDocument({ ...document, chapters }); setChapterIndex(next); setDirty(true);
  };
  return <div id="manual-reader" className="manual-editor">
    <header className="manual-toolbar"><a href="#/manual" className="manual-brand"><img src="/brand/arcade-dark.svg" alt="Clube dos Gamers" /></a><span className="manual-toolbar-title">Gerenciar manual</span><a className="manual-button" href="#/manual">Voltar à leitura</a></header>
    <main className="manual-editor-main" id="main-content">
      <h1>Gerenciar Manual do Jogador</h1><p role="status">{message}</p>
      {!management ? <p>Carregando…</p> : !document || !chapter ? <div className="manual-editor-fields"><h2>Importar edição inicial</h2><p>Selecione o manifesto JSON e as imagens WebP ou JPEG do pacote privado.</p><label>Manifesto<input type="file" accept="application/json,.json" onChange={e => setManifestFile(e.target.files?.[0])} /></label><label>Imagens do pacote<input type="file" accept="image/webp,image/jpeg" multiple onChange={e => setPackageImages(Array.from(e.target.files ?? []))} /></label><button className="manual-button" disabled={busy || !manifestFile || !packageImages.length} onClick={importPackage}>Importar rascunho</button></div> : <>
        <div className="manual-editor-actions">
          <label>Edição<input disabled={busy} value={document.edition} onChange={e => { setDocument({ ...document, edition: e.target.value }); setDirty(true); }} /></label>
          <label>Resumo da revisão<input disabled={busy} value={summary} onChange={e => setSummary(e.target.value)} maxLength={200} placeholder="O que mudou?" /></label>
          <button className="manual-button" disabled={busy || !dirty || !summary.trim()} onClick={save}>Salvar rascunho</button>
          <button className="manual-button manual-print" disabled={busy || dirty || !management.draft || management.draft === management.published} onClick={publish}>Publicar revisão</button>
          <button className="manual-button" disabled={busy || dirty || !source} onClick={() => setPreview(value => !value)}>{preview ? "Editar" : "Prévia do rascunho salvo"}</button>
        </div>
        <p>{dirty ? "Alterações ainda não salvas." : management.draft === management.published ? "A revisão atual está publicada." : "Há um rascunho separado da versão publicada."}</p>
        {preview && source ? <Chapter chapter={chapter} index={chapterIndex} snapshot={{ id: source, created: 0, publishedAt: null, summary: "Prévia", document }} eager /> : <fieldset className="manual-editor-grid" disabled={busy}>
          <aside><label>Capítulo<select value={chapterIndex} onChange={e => setChapterIndex(Number(e.target.value))}>{document.chapters.map((item, index) => <option value={index} key={index}>{item.title}</option>)}</select></label>
            <div className="manual-editor-row"><button className="manual-button" disabled={chapterIndex <= 1} onClick={() => reorder(-1)}>Subir</button><button className="manual-button" disabled={chapterIndex >= document.chapters.length - 2 || chapterIndex === 0} onClick={() => reorder(1)}>Descer</button></div>
            <button className="manual-button" disabled={document.chapters.length >= 32} onClick={() => { const chapters = [...document.chapters]; const slug = `capitulo-${Date.now()}`; chapters.splice(chapters.length - 1, 0, { slug, title: "Novo capítulo", label: "CAPÍTULO", intro: "", theme: "paper", layout: "article", images: [], blocks: [{ title: "", text: "Novo texto" }] }); setChapterIndex(chapters.length - 2); setDocument({ ...document, chapters }); setDirty(true); }}>Adicionar capítulo</button>
            <button className="manual-button" disabled={chapterIndex === 0 || chapterIndex === document.chapters.length - 1} onClick={() => { setDocument({ ...document, chapters: document.chapters.filter((_, i) => i !== chapterIndex) }); setChapterIndex(Math.max(0, chapterIndex - 1)); setDirty(true); }}>Remover capítulo</button>
            <h2>Histórico de revisões</h2>{management.history.map(item => <button className="manual-history" key={item.id} disabled={busy || dirty} onClick={() => perform(async () => { const old = await api<ManualSnapshot>(`/admin/manual/revisions/${item.id}`); setDocument(old.document); setSource(old.id); setChapterIndex(0); setDirty(true); setSummary("Restaurar: " + old.summary.slice(0, 160)); })}>{date(item.created)} · {item.summary}</button>)}
          </aside>
          <div className="manual-editor-fields">
            <label>Nome no sumário<input value={chapter.title} maxLength={160} onChange={e => change({ title: e.target.value })} /></label>
            <label>Identificação editorial<input value={chapter.label} maxLength={60} onChange={e => change({ label: e.target.value })} /></label>
            <label>Introdução<textarea value={chapter.intro} maxLength={600} onChange={e => change({ intro: e.target.value })} /></label>
            {chapter.layout !== "cover" && chapter.layout !== "closing" && <div className="manual-editor-row"><label>Cor<select value={chapter.theme} onChange={e => change({ theme: e.target.value as ManualChapter["theme"] })}><option value="paper">Papel</option><option value="dark">Preto</option><option value="red">Vermelho</option></select></label><label>Composição<select value={chapter.layout} onChange={e => change({ layout: e.target.value as ManualChapter["layout"] })}><option value="article">Artigo</option><option value="columns">Duas colunas</option><option value="split">Imagem lateral</option></select></label></div>}
            <h2>Imagens</h2>
            {chapter.images.map((image, i) => <div className="manual-edit-asset" key={i}>
              <img src={localImages[image.asset] ?? (source ? manualImagePath(source, image.asset) : undefined)} alt={image.alt} />
              <label>Descrição da imagem<input value={image.alt} maxLength={240} onChange={e => change({ images: chapter.images.map((item, j) => i === j ? { ...item, alt: e.target.value } : item) })} /></label>
              <label>Substituir imagem<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) void upload(file, i); }} /></label>
              <button className="manual-button" onClick={() => change({ images: chapter.images.filter((_, j) => i !== j) })}>Remover imagem</button>
            </div>)}
            {chapter.images.length < 3 && <label>Adicionar imagem<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) void upload(file); }} /></label>}
            <h2>Texto</h2>
            {chapter.blocks.map((block, i) => <div className="manual-edit-block" key={i}>
              <label>Título do bloco<input value={block.title} maxLength={160} onChange={e => change({ blocks: chapter.blocks.map((item, j) => i === j ? { ...item, title: e.target.value } : item) })} /></label>
              <label>Texto<textarea rows={5} value={block.text} maxLength={3000} onChange={e => change({ blocks: chapter.blocks.map((item, j) => i === j ? { ...item, text: e.target.value } : item) })} /></label>
              <label className="manual-check"><input type="checkbox" checked={Boolean(block.emphasis)} onChange={e => change({ blocks: chapter.blocks.map((item, j) => i === j ? { ...item, emphasis: e.target.checked } : item) })} /> Destaque</label>
              <button className="manual-button" onClick={() => change({ blocks: chapter.blocks.filter((_, j) => i !== j) })}>Remover bloco</button>
            </div>)}
            <button className="manual-button" disabled={chapter.blocks.length >= 20} onClick={() => change({ blocks: [...chapter.blocks, { title: "", text: "Novo texto" }] })}>Adicionar bloco</button>
          </div>
        </fieldset>}
      </>}
    </main>
  </div>;
}

export default function ManualPage({ route, canEdit }: { route: string; canEdit: boolean }) {
  useEffect(() => { const previous = window.document.title; window.document.title = title; return () => { window.document.title = previous; }; }, []);
  const editing = route === "/manual/editar";
  if (editing && !canEdit) return <div id="manual-reader"><main className="manual-status"><p>Esta área é reservada à administração.</p><a href="#/manual">Voltar ao manual</a></main></div>;
  return editing ? <Editor /> : <Reader route={route} canEdit={canEdit} />;
}
