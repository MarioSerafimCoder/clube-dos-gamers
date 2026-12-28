import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { post as postSchema } from "../shared/contracts";
import { api, type Game } from "./api";
import { useClub, type SharedGame } from "./context";
import { ActionForm, Field, Icon, Modal, TextArea } from "./ui";
import { MoreGames } from "./game-options";
import { uploadPublication } from "./images";
import { clearFeedDraft, readFeedDraft, saveFeedDraft } from "./feed-draft";
import { announceFeedPost } from "./feed-events";
import "./feed-composer.css";
const CatalogSearch = lazy(() => import("./catalog").then((module) => ({ default: module.CatalogSearch })));
type CropRatio = "free" | "square" | "landscape" | "portrait";
type CropSettings = { ratio: CropRatio; zoom: number; width: number; height: number; x: number; y: number };
const initialCrop: CropSettings = { ratio: "free", zoom: 1, width: 100, height: 100, x: 50, y: 50 };

function cropBounds(settings: CropSettings, width: number, height: number) {
  let w = settings.width / 100, h = settings.height / 100;
  if (settings.ratio !== "free") {
    const ratio = settings.ratio === "square" ? 1 : settings.ratio === "landscape" ? 4 / 3 : 3 / 4;
    w = Math.min(1, ratio * height / width) / settings.zoom;
    h = Math.min(1, width / (ratio * height)) / settings.zoom;
  }
  return { x: (1 - w) * settings.x / 100, y: (1 - h) * settings.y / 100, w, h };
}

function loadLocalImage(file: File): Promise<{ image: HTMLImageElement; release: () => void }> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ image, release: () => URL.revokeObjectURL(url) });
    image.onerror = () => { URL.revokeObjectURL(url); reject(Error("Não foi possível abrir a foto.")); };
    image.src = url;
  });
}
export function Composer({
  close,
  initialFiles,
  meeting,
  game,
}: {
  initialFiles?: File[];
  close: () => void;
  meeting?: number;
  game?: SharedGame;
}) {
  const { games, people, member, notify } = useClub();
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false), [link, setLink] = useState("");
  const [stored] = useState(() => readFeedDraft(member.id));
  const [draft, setDraft] = useState(stored.text);
  const submission = useRef<{ fields: string; files: File[]; operation: string; images: number[] } | null>(null);
  const [showLink, setShowLink] = useState(false), [showGame, setShowGame] = useState(false),
    [showMentions, setShowMentions] = useState(false), [showSpoiler, setShowSpoiler] = useState(false),
    [discardOpen, setDiscardOpen] = useState(false), [catalogOpen, setCatalogOpen] = useState(false);
  const [selectedGame, selectGame] = useState<Game | null>(null);
  const [step, setStep] = useState<"gallery" | "edit" | "finish">(initialFiles?.length ? "edit" : "gallery");
  const [activeImage, setActiveImage] = useState(0), [editing, setEditing] = useState(false), [imageError, setImageError] = useState("");
  const [cropping, setCropping] = useState(false), [crop, setCrop] = useState<CropSettings>(initialCrop);
  const [imageSize, setImageSize] = useState({ width: 1, height: 1 });
  const [originals, setOriginals] = useState<File[]>(initialFiles ?? []);
  const stepHeading = useRef<HTMLHeadingElement>(null), previousStep = useRef(step);
  const [files, setFiles] = useState<File[]>(initialFiles ?? []),
    [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach(URL.revokeObjectURL);
  }, [files]);
  useEffect(() => {
    if (previousStep.current !== step) {
      previousStep.current = step;
      stepHeading.current?.focus();
    }
  }, [step]);
  function addFiles(incoming: File[]) {
    if (incoming.length + files.length > 4) {
      setImageError("Escolha até quatro fotos.");
      return;
    }
    if (incoming.some(file => !file.type.startsWith("image/") || file.size > 12 * 1024 * 1024)) {
      setImageError("Escolha imagens de até 12 MiB cada.");
      return;
    }
    setImageError("");
    setFiles(current => [...current, ...incoming]);
    setOriginals(current => [...current, ...incoming]);
  }
  function removeFile(index: number) {
    setCropping(false);
    setFiles(current => current.filter((_, i) => i !== index));
    setOriginals(current => current.filter((_, i) => i !== index));
    setActiveImage(current => Math.max(0, Math.min(current > index ? current - 1 : current, files.length - 2)));
    setImageError("");
  }
  async function applyCrop() {
    const file = files[activeImage];
    if (!file || editing) return;
    const index = activeImage;
    setEditing(true);
    setImageError("");
    try {
      const { image, release } = await loadLocalImage(file);
      try {
        const bounds = cropBounds(crop, image.naturalWidth, image.naturalHeight);
        const sx = Math.round(bounds.x * image.naturalWidth), sy = Math.round(bounds.y * image.naturalHeight);
        const sw = Math.max(1, Math.min(image.naturalWidth - sx, Math.round(bounds.w * image.naturalWidth)));
        const sh = Math.max(1, Math.min(image.naturalHeight - sy, Math.round(bounds.h * image.naturalHeight)));
        const scale = Math.min(1, 1920 / Math.max(sw, sh));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(sw * scale));
        canvas.height = Math.max(1, Math.round(sh * scale));
        const context = canvas.getContext("2d");
        if (!context) throw Error("Não foi possível recortar a foto.");
        context.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.95));
        if (!blob || blob.size > 12 * 1024 * 1024) throw Error("Não foi possível recortar a foto.");
        const result = new File([blob], "foto-recortada", { type: blob.type });
        setFiles(current => current.map((value, i) => i === index ? result : value));
        setCropping(false);
      } finally { release(); }
    } catch {
      setImageError("Não foi possível recortar a foto. Tente outra imagem.");
    } finally { setEditing(false); }
  }
  async function rotateImage() {
    if (!files[activeImage] || editing) return;
    const index = activeImage;
    setEditing(true);
    setImageError("");
    try {
      const { image, release } = await loadLocalImage(files[index]);
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight));
        const width = Math.max(1, Math.round(image.naturalWidth * scale));
        const height = Math.max(1, Math.round(image.naturalHeight * scale));
        canvas.width = height;
        canvas.height = width;
        const context = canvas.getContext("2d");
        if (!context) throw Error("Não foi possível editar a foto.");
        context.translate(canvas.width, 0);
        context.rotate(Math.PI / 2);
        context.drawImage(image, 0, 0, width, height);
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.95));
        if (!blob || blob.size > 12 * 1024 * 1024) throw Error("Não foi possível editar a foto.");
        const file = new File([blob], "foto-editada", { type: blob.type });
        setFiles(current => current.map((value, i) => i === index ? file : value));
      } finally { release(); }
    } catch {
      setImageError("Não foi possível girar a foto. Tente outra imagem.");
    } finally { setEditing(false); }
  }
  const disabled = !draft.trim() && !files.length && !(showLink && link.trim());
  const sending = uploadProgress !== null && uploadProgress < 1 ? Math.floor(uploadProgress * 100) + "%" : "Enviando…";
  const bounds = cropBounds(crop, imageSize.width, imageSize.height);
  return (
    <Modal title="Nova publicação" close={close} locked={busy || editing} className="composer-dialog">
      <ActionForm
        id="composer-post-form" closeOnSuccess onBusy={setBusy} disabled={disabled || step !== "finish"}
        className="composer-form"
        label="Compartilhar"
        done={() => {
          notify("Publicação compartilhada com o clube");
          close();
        }}
        submit={async (d) => {
          if (files.length > 4) throw Error("Escolha até quatro imagens");
          const input = {
            body: String(d.get("body") ?? ""),
            link: d.get("link") || null,
            game: game?.provider === "club" ? game.id : Number(d.get("game")) || null,
            externalGame: game?.provider === "igdb" ? { provider: "igdb" as const, id: game.id } : undefined,
            meeting,
            spoiler: d.has("spoiler"),
            mentions: d.getAll("mentions").map(String),
            images: [] as number[],
          };
          if (!input.body && !input.link && !files.length)
            throw Error("Escreva algo ou adicione uma foto");
          try {
            const fields = JSON.stringify(input);
            if (!submission.current || submission.current.fields !== fields || submission.current.files !== files) {
              const textOnly = !files.length && !input.link && !input.game && !input.externalGame &&
                !input.meeting && !input.spoiler && !input.mentions.length;
              const operation = !submission.current && textOnly && draft === stored.text ? stored.operation : undefined;
              submission.current = { fields, files, operation: operation ?? crypto.randomUUID(), images: [] };
              if (textOnly) saveFeedDraft(member.id, draft, submission.current.operation);
            }
            const attempt = submission.current;
            if (files.length) setUploadProgress(0);
            for (let index = attempt.images.length; index < files.length; index++) {
              const id = await uploadPublication(files[index], (amount) => setUploadProgress((index + amount) / files.length));
              if (!id) throw Error("Imagem indisponível");
              attempt.images.push(id);
            }
            const created = await api<{ id: number }>("/posts", "POST", postSchema.parse({
              ...input, images: attempt.images, operation: attempt.operation,
            }));
            void announceFeedPost(created.id);
            clearFeedDraft(member.id);
            setDraft("");
          } finally {
            setUploadProgress(null);
          }
        }}
      >
        <fieldset className="composer-fields" disabled={busy || editing}>
          <nav className="composer-steps" aria-label="Etapas da publicação">
            <ol>
              {([["gallery", "Galeria"], ["edit", "Edição"], ["finish", "Finalização"]] as const).map(([value, label]) => (
                <li key={value} aria-current={step === value ? "step" : undefined}>
                  {label}
                </li>
              ))}
            </ol>
          </nav>
          <h3 className="composer-step-heading" tabIndex={-1} ref={stepHeading}>
            {step === "gallery" ? "Escolher fotos" : step === "edit" ? "Editar publicação" : "Finalizar publicação"}
          </h3>
          {step === "gallery" && <section className="composer-gallery" aria-label="Galeria">
            <p className="muted">Adicione até quatro fotos do dispositivo ou continue com texto.</p>
            <label className="composer-picker">
              <Icon name="photo" /><strong>Selecionar fotos</strong><span>Até 12 MiB por foto</span>
              <input aria-label="Adicionar fotos" type="file" accept="image/*" multiple disabled={files.length >= 4}
                onChange={event => {
                  addFiles(Array.from(event.currentTarget.files ?? []));
                  event.currentTarget.value = "";
                }} />
            </label>
            {previews.length > 0 && <div className="composer-thumbnails">
              {previews.map((src, i) => <div key={src}>
                <img src={src} alt={"Foto " + (i + 1)} />
                <button type="button" className="icon-button" aria-label={"Remover foto " + (i + 1)} onClick={() => removeFile(i)}><Icon name="close" /></button>
              </div>)}
            </div>}
          </section>}
          <section hidden={step !== "edit"} className="composer-edit" aria-label="Edição">
            {previews.length > 0 ? <>
              <div className="composer-image-stage">
                {previews[activeImage] && <div className="composer-image-frame">
                  <img src={previews[activeImage]} alt={"Prévia da foto " + (activeImage + 1)} onLoad={event => {
                    setImageSize({ width: event.currentTarget.naturalWidth || 1, height: event.currentTarget.naturalHeight || 1 });
                  }} />
                  {cropping && <span className="composer-crop-box" aria-hidden="true" style={{
                    left: `${bounds.x * 100}%`, top: `${bounds.y * 100}%`, width: `${bounds.w * 100}%`, height: `${bounds.h * 100}%`,
                  }} />}
                </div>}
              </div>
              <div className="composer-thumbnails">
                {previews.map((src, i) => <div key={src}>
                  <button type="button" className="composer-thumb" disabled={cropping} aria-label={"Editar foto " + (i + 1)} aria-pressed={activeImage === i} onClick={() => setActiveImage(i)}>
                    <img src={src} alt="" />
                  </button>
                </div>)}
              </div>
              {cropping ? <div className="composer-crop-controls">
                <label>Proporção
                  <select value={crop.ratio} onChange={event => setCrop({ ...initialCrop, ratio: event.currentTarget.value as CropRatio })}>
                    <option value="free">Livre</option><option value="square">Quadrado</option>
                    <option value="landscape">Paisagem</option><option value="portrait">Retrato</option>
                  </select>
                </label>
                {crop.ratio === "free" ? <>
                  <label>Largura do recorte<input type="range" min="10" max="100" value={crop.width} onChange={event => setCrop({ ...crop, width: Number(event.currentTarget.value) })} /></label>
                  <label>Altura do recorte<input type="range" min="10" max="100" value={crop.height} onChange={event => setCrop({ ...crop, height: Number(event.currentTarget.value) })} /></label>
                </> : <label>Zoom<input type="range" min="1" max="4" step="0.1" value={crop.zoom} onChange={event => setCrop({ ...crop, zoom: Number(event.currentTarget.value) })} /></label>}
                <label>Posição horizontal<input type="range" min="0" max="100" value={crop.x} onChange={event => setCrop({ ...crop, x: Number(event.currentTarget.value) })} /></label>
                <label>Posição vertical<input type="range" min="0" max="100" value={crop.y} onChange={event => setCrop({ ...crop, y: Number(event.currentTarget.value) })} /></label>
                <div className="composer-edit-actions">
                  <button type="button" className="primary" onClick={() => void applyCrop()}>Aplicar recorte</button>
                  <button type="button" className="secondary" onClick={() => { setCropping(false); setImageError(""); }}>Cancelar recorte</button>
                </div>
              </div> : <div className="composer-edit-actions">
                <button type="button" className="secondary" onClick={() => { setCrop(initialCrop); setImageError(""); setCropping(true); }}>Recortar foto</button>
                <button type="button" className="secondary" onClick={() => void rotateImage()}>Girar foto à direita</button>
                <button type="button" className="secondary" onClick={() => setFiles(current => current.map((file, i) => i === activeImage ? originals[i] : file))}
                  disabled={files[activeImage] === originals[activeImage]}>Restaurar foto original</button>
                <button type="button" className="text-button" aria-label={"Remover foto " + (activeImage + 1)} onClick={() => {
                  removeFile(activeImage);
                  if (files.length === 1) setStep("gallery");
                }}>Remover foto</button>
              </div>}
            </> : <p className="muted">Sua publicação pode ser compartilhada apenas com texto ou link.</p>}

          </section>
          <section hidden={step !== "finish"} className="composer-finish" aria-label="Finalização">
            <p className="muted">Revise os detalhes e escolha o que deseja adicionar.</p>
            {previews[0] && <div className="composer-summary">
              <img src={previews[0]} alt="Prévia da publicação" />
              <span>{previews.length} {previews.length === 1 ? "foto selecionada" : "fotos selecionadas"}</span>
            </div>}
            <TextArea label="O que você anda jogando?" name="body" defaultValue={draft}
              onChange={event => { setDraft(event.currentTarget.value); saveFeedDraft(member.id, event.currentTarget.value); }}
              placeholder="Uma descoberta, uma lembrança, aquela fase impossível…" />
            <div className="composer-toolbar" aria-label="Adicionar à publicação">
              {!game && <button type="button" className="composer-tool" aria-pressed={showGame} onClick={() => setShowGame(value => !value)}><Icon name="game" /><span>Jogo</span></button>}
              <button type="button" className="composer-tool" aria-pressed={showLink} onClick={() => setShowLink(value => !value)}><Icon name="link" /><span>Link</span></button>
              <button type="button" className="composer-tool" aria-pressed={showMentions} onClick={() => setShowMentions(value => !value)}><Icon name="people" /><span>Mencionar</span></button>
              <button type="button" className="composer-tool" aria-pressed={showSpoiler} onClick={() => setShowSpoiler(value => !value)}><Icon name="more" /><span>Spoiler</span></button>
            </div>
            {showLink && <Field label="Link (opcional)" name="link" type="url" value={link} onChange={event => setLink(event.currentTarget.value)} placeholder="https://" />}
            {showGame && <><label>
              Jogo relacionado
              <select name="game" value={selectedGame?.id ?? ""} onChange={event => selectGame(games.find(g => g.id === Number(event.target.value)) ?? null)}>
                {selectedGame && !games.some(g => g.id === selectedGame.id) && <option value={selectedGame.id}>{selectedGame.title}</option>}
                <option value="">Sem jogo relacionado</option>
                {games.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
              </select>
            </label>
            <MoreGames />
            <details onToggle={event => setCatalogOpen(event.currentTarget.open)}><summary>Buscar jogo na IGDB</summary>{catalogOpen && <Suspense fallback={<span className="muted">Carregando busca…</span>}><CatalogSearch onImport={selectGame} /></Suspense>}</details></>}
            {game && <p className="muted small">Jogo relacionado <strong>{game.title}</strong></p>}
            {showMentions && <details open><summary>Mencionar integrantes</summary>
              {people.filter(p => p.id !== member.id).map(p => <label className="check" key={p.id}><input type="checkbox" name="mentions" value={p.id} />{p.name}</label>)}
            </details>}
            {showSpoiler && <label className="check"><input type="checkbox" name="spoiler" /> Contém spoilers — ocultar até a pessoa revelar</label>}
          </section>
          {imageError && <p role="alert" className="composer-error">{imageError}</p>}
          {uploadProgress !== null && <label>Enviando imagens <progress value={uploadProgress} max={1} /></label>}
          <div className="composer-step-actions">
            {step !== "gallery" && <button type="button" className="secondary" onClick={() => { setCropping(false); setImageError(""); setStep(step === "finish" && files.length ? "edit" : "gallery"); }}>Voltar</button>}
            {step === "gallery" && <button type="button" className="primary" onClick={() => { setActiveImage(0); setStep(files.length ? "edit" : "finish"); }}>Avançar</button>}
            {step === "edit" && <button type="button" className="primary" disabled={cropping} onClick={() => setStep("finish")}>Avançar</button>}
            {step === "finish" && <button type="submit" className="primary composer-publish" disabled={busy || disabled} aria-busy={busy}>{busy ? sending : "Compartilhar"}</button>}
          </div>
          <small className="composer-hint">Texto salvo neste dispositivo por 7 dias ou até sair da conta</small>
        </fieldset>
      </ActionForm>
      {draft && <button type="button" className="text-button composer-discard" onClick={() => setDiscardOpen(true)}>Descartar rascunho</button>}
      {discardOpen && <Modal title="Descartar rascunho?" close={() => setDiscardOpen(false)}><p>O texto salvo neste dispositivo será removido.</p><div className="row between"><button type="button" className="secondary" onClick={() => setDiscardOpen(false)}>Continuar editando</button><button type="button" className="danger" onClick={() => { clearFeedDraft(member.id); setDraft(""); setDiscardOpen(false); close(); }}>Descartar</button></div></Modal>}
    </Modal>
  );
}
