import { lazy, Suspense, useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { note, post as postSchema, url as linkSchema } from "../shared/contracts";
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
type CropSettings = { ratio: CropRatio; zoom: number; x: number; y: number };
const initialCrop: CropSettings = { ratio: "square", zoom: 1, x: 50, y: 50 };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function cropBounds(settings: CropSettings, width: number, height: number) {
  let w = 1 / settings.zoom, h = 1 / settings.zoom;
  if (settings.ratio !== "free") {
    const ratio = settings.ratio === "square" ? 1 : settings.ratio === "landscape" ? 4 / 3 : 3 / 4;
    w = Math.min(1, ratio * height / width) / settings.zoom;
    h = Math.min(1, width / (ratio * height)) / settings.zoom;
  }
  return { x: (1 - w) * settings.x / 100, y: (1 - h) * settings.y / 100, w, h };
}

function positionedCrop(settings: CropSettings, width: number, height: number, x: number, y: number): CropSettings {
  const { w, h } = cropBounds(settings, width, height);
  return { ...settings,
    x: w >= 1 ? 50 : clamp(x / (1 - w) * 100, 0, 100),
    y: h >= 1 ? 50 : clamp(y / (1 - h) * 100, 0, 100),
  };
}

type Point = { x: number; y: number };
const midpoint = (points: Point[]): Point => points.length > 1
  ? { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 }
  : points[0];
const distance = (points: Point[]) => points.length > 1
  ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0;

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
  registerBack,
}: {
  initialFiles?: File[];
  close: () => void;
  meeting?: number;
  game?: SharedGame;
  registerBack?: (handler: (() => boolean) | null) => void;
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
  const [mentions, setMentions] = useState<string[]>([]);
  const [spoiler, setSpoiler] = useState(false);
  const [linkTouched, setLinkTouched] = useState(false);
  const [step, setStep] = useState<"gallery" | "edit" | "finish">(initialFiles?.length ? "edit" : "gallery");
  const [activeImage, setActiveImage] = useState(0), [editing, setEditing] = useState(false), [imageError, setImageError] = useState("");
  const [crops, setCrops] = useState<CropSettings[]>(() => (initialFiles ?? []).map(() => ({ ...initialCrop })));
  const [outputFiles, setOutputFiles] = useState<File[] | null>(null);
  const [outputPreviews, setOutputPreviews] = useState<{ files: File[]; urls: string[] } | null>(null);
  const crop = crops[activeImage] ?? initialCrop;
  const cropRef = useRef(crop);
  cropRef.current = crop;
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ crop: CropSettings; points: Point[] } | null>(null);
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
    const urls = (outputFiles ?? []).map(file => URL.createObjectURL(file));
    setOutputPreviews(outputFiles ? { files: outputFiles, urls } : null);
    return () => urls.forEach(URL.revokeObjectURL);
  }, [outputFiles]);
  useEffect(() => {
    if (previousStep.current !== step) {
      previousStep.current = step;
      stepHeading.current?.focus();
    }
  }, [step]);
  const goBack = useCallback(() => {
    if (busy || editing) return true;
    if (discardOpen) { setDiscardOpen(false); return true; }
    if (step === "gallery") return false;
    setImageError("");
    setStep(step === "finish" && files.length ? "edit" : "gallery");
    return true;
  }, [step, files.length, discardOpen, busy, editing]);
  useEffect(() => {
    registerBack?.(goBack);
    return () => registerBack?.(null);
  }, [registerBack, goBack]);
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
    setCrops(current => [...current, ...incoming.map(() => ({ ...initialCrop }))]);
    setOutputFiles(null);
  }
  function removeFile(index: number) {
    setFiles(current => current.filter((_, i) => i !== index));
    setOriginals(current => current.filter((_, i) => i !== index));
    setCrops(current => current.filter((_, i) => i !== index));
    setOutputFiles(null);
    setActiveImage(current => Math.max(0, Math.min(current > index ? current - 1 : current, files.length - 2)));
    setImageError("");
  }
  function updateCrop(next: CropSettings) {
    cropRef.current = next;
    setCrops(current => current.map((value, i) => i === activeImage ? next : value));
    setOutputFiles(null);
  }
  function setZoom(zoom: number) {
    const current = cropRef.current;
    const before = cropBounds(current, imageSize.width, imageSize.height);
    const next = { ...current, zoom: clamp(zoom, 1, 4) };
    const after = cropBounds(next, imageSize.width, imageSize.height);
    updateCrop(positionedCrop(next, imageSize.width, imageSize.height,
      before.x + (before.w - after.w) / 2, before.y + (before.h - after.h) / 2));
  }
  function resetGesture() {
    gesture.current = pointers.current.size
      ? { crop: cropRef.current, points: [...pointers.current.values()] } : null;
  }
  function pointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    resetGesture();
  }
  function pointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const start = gesture.current;
    const points = [...pointers.current.values()];
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const before = cropBounds(start.crop, imageSize.width, imageSize.height);
    const startDistance = distance(start.points);
    const zoom = startDistance > 0 && points.length > 1
      ? clamp(start.crop.zoom * distance(points) / startDistance, 1, 4) : start.crop.zoom;
    const next = { ...start.crop, zoom };
    const after = cropBounds(next, imageSize.width, imageSize.height);
    const from = midpoint(start.points), to = midpoint(points);
    const anchorX = before.x + (from.x - rect.left) / rect.width * before.w;
    const anchorY = before.y + (from.y - rect.top) / rect.height * before.h;
    updateCrop(positionedCrop(next, imageSize.width, imageSize.height,
      anchorX - (to.x - rect.left) / rect.width * after.w,
      anchorY - (to.y - rect.top) / rect.height * after.h));
  }
  function pointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
    resetGesture();
  }
  async function advanceWithCrops() {
    if (editing) return;
    setEditing(true);
    setImageError("");
    try {
      const result: File[] = [];
      for (const [index, file] of files.entries()) {
        const { image, release } = await loadLocalImage(file);
        try {
          const bounds = cropBounds(crops[index] ?? initialCrop, image.naturalWidth, image.naturalHeight);
          if (bounds.w >= 0.999999 && bounds.h >= 0.999999) {
            result.push(file);
            continue;
          }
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
          result.push(new File([blob], "foto-recortada", { type: blob.type }));
        } finally { release(); }
      }
      setOutputFiles(result);
      setStep("finish");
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
        setCrops(current => current.map((value, i) => i === index ? { ...initialCrop } : value));
        setOutputFiles(null);
      } finally { release(); }
    } catch {
      setImageError("Não foi possível girar a foto. Tente outra imagem.");
    } finally { setEditing(false); }
  }
  const bodyError = note.safeParse(draft).success ? "" : "O texto pode ter até 3.000 caracteres.";
  const linkError = showLink && link.trim() && !linkSchema.safeParse(link.trim()).success
    ? "Informe um endereço completo iniciado por http:// ou https://, com até 1.500 caracteres." : "";
  const mentionsError = showMentions && (mentions.length > 10 || mentions.some(id => id.length > 80))
    ? "Escolha até dez integrantes." : "";
  const disabled = !draft.trim() && !files.length && !(showLink && link.trim());
  const sending = uploadProgress !== null && uploadProgress < 1 ? Math.floor(uploadProgress * 100) + "%" : "Enviando…";
  const bounds = cropBounds(crop, imageSize.width, imageSize.height);
  const cropAspect = bounds.w * imageSize.width / (bounds.h * imageSize.height);
  function cropKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    const current = cropRef.current;
    const b = cropBounds(current, imageSize.width, imageSize.height);
    const step = event.shiftKey ? 0.1 : 0.025;
    const directions: Record<string, Point> = {
      ArrowLeft: { x: step * b.w, y: 0 }, ArrowRight: { x: -step * b.w, y: 0 },
      ArrowUp: { x: 0, y: step * b.h }, ArrowDown: { x: 0, y: -step * b.h },
    };
    const direction = directions[event.key];
    if (direction) {
      event.preventDefault();
      updateCrop(positionedCrop(current, imageSize.width, imageSize.height, b.x + direction.x, b.y + direction.y));
    } else if (["+", "=", "-", "_"].includes(event.key)) {
      event.preventDefault();
      setZoom(current.zoom + (["+", "="].includes(event.key) ? 0.1 : -0.1));
    }
  }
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
          const publishFiles = outputFiles ?? files;
          if (publishFiles.length > 4) throw Error("Escolha até quatro imagens");
          const input = {
            body: String(d.get("body") ?? ""),
            link: String(d.get("link") ?? "").trim() || null,
            game: game?.provider === "club" ? game.id : Number(d.get("game")) || null,
            externalGame: game?.provider === "igdb" ? { provider: "igdb" as const, id: game.id } : undefined,
            meeting,
            spoiler: d.has("spoiler"),
            mentions: d.getAll("mentions").map(String),
            images: [] as number[],
          };
          // Validate all publication fields before sending any media. The real image IDs
          // are assigned by the upload endpoint only after this local check succeeds.
          const validation = postSchema.safeParse({ ...input, images: publishFiles.map((_, index) => index + 1) });
          if (!validation.success) {
            setLinkTouched(true);
            throw Error("Revise os detalhes da publicação antes de compartilhar.");
          }
          try {
            const fields = JSON.stringify(input);
            if (!submission.current || submission.current.fields !== fields || submission.current.files !== publishFiles) {
              const textOnly = !publishFiles.length && !input.link && !input.game && !input.externalGame &&
                !input.meeting && !input.spoiler && !input.mentions.length;
              const operation = !submission.current && textOnly && draft === stored.text ? stored.operation : undefined;
              submission.current = { fields, files: publishFiles, operation: operation ?? crypto.randomUUID(), images: [] };
              if (textOnly) saveFeedDraft(member.id, draft, submission.current.operation);
            }
            const attempt = submission.current;
            if (publishFiles.length) setUploadProgress(0);
            for (let index = attempt.images.length; index < publishFiles.length; index++) {
              const id = await uploadPublication(publishFiles[index], (amount) => setUploadProgress((index + amount) / publishFiles.length));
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
            {draft.trim() && <p className="composer-hint">Seu rascunho de texto será retomado ao continuar.</p>}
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
                {previews[activeImage] && <div className="composer-crop-viewport" role="group" aria-label="Ajustar enquadramento"
                  aria-describedby="composer-crop-help" tabIndex={0}
                  style={{ aspectRatio: cropAspect, width: `min(100%, calc(min(42dvh, 340px) * ${cropAspect}))` }}
                  onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd}
                  onPointerCancel={pointerEnd} onLostPointerCapture={pointerEnd} onKeyDown={cropKey}>
                  <img draggable={false} src={previews[activeImage]} alt={"Prévia da foto " + (activeImage + 1)}
                    style={{ width: `${100 / bounds.w}%`, height: `${100 / bounds.h}%`,
                      left: `${-100 * bounds.x / bounds.w}%`, top: `${-100 * bounds.y / bounds.h}%` }}
                    onLoad={event => {
                    setImageSize({ width: event.currentTarget.naturalWidth || 1, height: event.currentTarget.naturalHeight || 1 });
                  }} />
                </div>}
              </div>
              <p className="composer-crop-help" id="composer-crop-help">Arraste a foto para enquadrar. Use dois dedos para ampliar ou reduzir. Pelo teclado, use as setas e as teclas + e −.</p>
              <div className="composer-thumbnails">
                {previews.map((src, i) => <div key={src}>
                  <button type="button" className="composer-thumb" aria-label={"Editar foto " + (i + 1)} aria-pressed={activeImage === i} onClick={() => { pointers.current.clear(); gesture.current = null; setActiveImage(i); }}>
                    <img src={src} alt="" />
                  </button>
                </div>)}
              </div>
              <div className="composer-crop-controls">
                <label>Proporção
                  <select value={crop.ratio} onChange={event => updateCrop({ ...initialCrop, ratio: event.currentTarget.value as CropRatio })}>
                    <option value="free">Original</option><option value="square">Quadrado</option>
                    <option value="landscape">Paisagem</option><option value="portrait">Retrato</option>
                  </select>
                </label>
                <div className="composer-zoom-actions" aria-label="Zoom">
                  <button type="button" className="secondary" disabled={crop.zoom <= 1} onClick={() => setZoom(crop.zoom - 0.25)}>Reduzir</button>
                  <button type="button" className="secondary" disabled={crop.zoom >= 4} onClick={() => setZoom(crop.zoom + 0.25)}>Ampliar</button>
                </div>
              </div>
              <div className="composer-edit-actions">
                <button type="button" className="secondary" onClick={() => void rotateImage()}>Girar foto à direita</button>
                <button type="button" className="secondary" onClick={() => {
                  setFiles(current => current.map((file, i) => i === activeImage ? originals[i] : file));
                  updateCrop({ ...initialCrop, ratio: "free" });
                }} disabled={files[activeImage] === originals[activeImage] && crop.ratio === "free" && crop.zoom === 1}>Restaurar foto original</button>
                <button type="button" className="text-button" aria-label={"Remover foto " + (activeImage + 1)} onClick={() => {
                  removeFile(activeImage);
                  if (files.length === 1) setStep("gallery");
                }}>Remover foto</button>
              </div>
            </> : <p className="muted">Sua publicação pode ser compartilhada apenas com texto ou link.</p>}

          </section>
          <section hidden={step !== "finish"} className="composer-finish" aria-label="Finalização">
            <p className="muted">Revise os detalhes e escolha o que deseja adicionar.</p>
            {previews[0] && <div className="composer-summary">
              {outputFiles && outputPreviews?.files !== outputFiles
                ? <span role="status">Preparando prévia…</span>
                : <img src={outputPreviews?.urls[0] ?? previews[0]} alt="Prévia da publicação" />}
              <span>{previews.length} {previews.length === 1 ? "foto selecionada" : "fotos selecionadas"}</span>
            </div>}
            <TextArea label="O que você anda jogando?" name="body" value={draft} aria-invalid={Boolean(bodyError)}
              aria-describedby={bodyError ? "composer-body-error" : "composer-body-limit"}
              onChange={event => { setDraft(event.currentTarget.value); saveFeedDraft(member.id, event.currentTarget.value); }}
              placeholder="Uma descoberta, uma lembrança, aquela fase impossível…" />
            <small id="composer-body-limit" className="composer-hint">{draft.length.toLocaleString("pt-BR")} de 3.000 caracteres</small>
            {bodyError && <p id="composer-body-error" role="alert" className="composer-error">{bodyError}</p>}
            <div className="composer-toolbar" aria-label="Adicionar à publicação">
              {!game && <button type="button" className="composer-tool" aria-pressed={showGame} onClick={() => setShowGame(value => !value)}><Icon name="game" /><span>Jogo</span></button>}
              <button type="button" className="composer-tool" aria-pressed={showLink} onClick={() => setShowLink(value => !value)}><Icon name="link" /><span>Link</span></button>
              <button type="button" className="composer-tool" aria-pressed={showMentions} onClick={() => setShowMentions(value => !value)}><Icon name="people" /><span>Mencionar</span></button>
              <button type="button" className="composer-tool" aria-pressed={showSpoiler} onClick={() => setShowSpoiler(value => !value)}><Icon name="more" /><span>Spoiler</span></button>
            </div>
            {showLink && <>
              <Field label="Link (opcional)" name="link" type="text" inputMode="url" autoCapitalize="none" value={link}
                aria-invalid={Boolean(linkError && linkTouched)} aria-describedby={linkError && linkTouched ? "composer-link-error" : undefined}
                onBlur={() => setLinkTouched(true)} onChange={event => setLink(event.currentTarget.value)} placeholder="https://" />
              {linkError && linkTouched && <p id="composer-link-error" role="alert" className="composer-error">{linkError}</p>}
            </>}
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
              <small id="composer-mentions-limit" className="composer-hint">{mentions.length} de 10 integrantes</small>
              {people.filter(p => p.id !== member.id).map(p => <label className="check" key={p.id}><input type="checkbox" name="mentions" value={p.id}
                checked={mentions.includes(p.id)} aria-describedby={mentionsError ? "composer-mentions-error" : "composer-mentions-limit"}
                onChange={event => {
                  const checked = event.currentTarget.checked;
                  setMentions(current => checked ? [...current, p.id] : current.filter(id => id !== p.id));
                }} />{p.name}</label>)}
              {mentionsError && <p id="composer-mentions-error" role="alert" className="composer-error">{mentionsError}</p>}
            </details>}
            {showSpoiler && <label className="check"><input type="checkbox" name="spoiler" checked={spoiler} onChange={event => setSpoiler(event.currentTarget.checked)} /> Contém spoilers — ocultar até a pessoa revelar</label>}
          </section>
          {imageError && <p role="alert" className="composer-error">{imageError}</p>}
          {uploadProgress !== null && <label>Enviando imagens <progress value={uploadProgress} max={1} /></label>}
          <div className="composer-step-actions">
            {step !== "gallery" && <button type="button" className="secondary" onClick={goBack}>Voltar</button>}
            {step === "gallery" && <button type="button" className="primary" onClick={() => { setActiveImage(0); setStep(files.length ? "edit" : "finish"); }}>{files.length ? "Avançar" : "Escrever sem foto"}</button>}
            {step === "edit" && <button type="button" className="primary" disabled={editing} onClick={() => void advanceWithCrops()}>Avançar</button>}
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
