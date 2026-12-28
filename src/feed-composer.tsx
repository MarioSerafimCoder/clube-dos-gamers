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
    setFiles(current => current.filter((_, i) => i !== index));
    setOriginals(current => current.filter((_, i) => i !== index));
    setActiveImage(current => Math.max(0, Math.min(current > index ? current - 1 : current, files.length - 2)));
    setImageError("");
  }
  async function rotateImage() {
    if (!files[activeImage] || editing) return;
    const index = activeImage;
    setEditing(true);
    setImageError("");
    try {
      const bitmap = await createImageBitmap(files[index]);
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        canvas.width = height;
        canvas.height = width;
        const context = canvas.getContext("2d");
        if (!context) throw Error("Não foi possível editar a foto.");
        context.translate(canvas.width, 0);
        context.rotate(Math.PI / 2);
        context.drawImage(bitmap, 0, 0, width, height);
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.95));
        if (!blob || blob.size > 12 * 1024 * 1024) throw Error("Não foi possível editar a foto.");
        const file = new File([blob], "foto-editada", { type: blob.type });
        setFiles(current => current.map((value, i) => i === index ? file : value));
      } finally { bitmap.close(); }
    } catch {
      setImageError("Não foi possível girar a foto. Tente outra imagem.");
    } finally { setEditing(false); }
  }
  const disabled = !draft.trim() && !files.length && !(showLink && link.trim());
  const sending = uploadProgress !== null && uploadProgress < 1 ? Math.floor(uploadProgress * 100) + "%" : "Enviando…";
  return (
    <Modal title="Nova publicação" close={close} locked={busy || editing} className="composer-dialog"
      headerAction={step === "finish" && <button type="submit" form="composer-post-form" className="primary composer-publish" disabled={busy || disabled} aria-busy={busy}>{busy ? sending : "Publicar"}</button>}>
      <ActionForm
        id="composer-post-form" closeOnSuccess onBusy={setBusy} disabled={disabled || step !== "finish"}
        className="composer-form"
        label="Publicar"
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
              {([["gallery", "Galeria"], ["edit", "Edição"], ["finish", "Finalização"]] as const).map(([value, label], index) => (
                <li key={value} aria-current={step === value ? "step" : undefined}>
                  <span aria-hidden="true">{index + 1}</span>{label}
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
                {previews[activeImage] && <img src={previews[activeImage]} alt={"Prévia da foto " + (activeImage + 1)} />}
              </div>
              <div className="composer-thumbnails">
                {previews.map((src, i) => <div key={src}>
                  <button type="button" className="composer-thumb" aria-label={"Editar foto " + (i + 1)} aria-pressed={activeImage === i} onClick={() => setActiveImage(i)}>
                    <img src={src} alt="" />
                  </button>
                </div>)}
              </div>
              <div className="composer-edit-actions">
                <button type="button" className="secondary" onClick={() => void rotateImage()}>Girar foto à direita</button>
                <button type="button" className="secondary" onClick={() => setFiles(current => current.map((file, i) => i === activeImage ? originals[i] : file))}
                  disabled={files[activeImage] === originals[activeImage]}>Restaurar foto original</button>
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
            {step !== "gallery" && <button type="button" className="secondary" onClick={() => { setImageError(""); setStep(step === "finish" && files.length ? "edit" : "gallery"); }}>Voltar</button>}
            {step === "gallery" && !files.length && <button type="button" className="secondary" onClick={() => setStep("finish")}>Continuar sem foto</button>}
            {step === "gallery" && files.length > 0 && <button type="button" className="primary" onClick={() => { setActiveImage(0); setStep("edit"); }}>Avançar</button>}
            {step === "edit" && <button type="button" className="primary" onClick={() => setStep("finish")}>Avançar</button>}
          </div>
          <small className="composer-hint">Texto salvo neste dispositivo por 7 dias ou até sair da conta</small>
        </fieldset>
      </ActionForm>
      {draft && <button type="button" className="text-button composer-discard" onClick={() => setDiscardOpen(true)}>Descartar rascunho</button>}
      {discardOpen && <Modal title="Descartar rascunho?" close={() => setDiscardOpen(false)}><p>O texto salvo neste dispositivo será removido.</p><div className="row between"><button type="button" className="secondary" onClick={() => setDiscardOpen(false)}>Continuar editando</button><button type="button" className="danger" onClick={() => { clearFeedDraft(member.id); setDraft(""); setDiscardOpen(false); close(); }}>Descartar</button></div></Modal>}
    </Modal>
  );
}
