import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { post as postSchema } from "../shared/contracts";
import { api, type Game } from "./api";
import { useClub, type SharedGame } from "./context";
import { ActionForm, Field, Icon, Modal, TextArea } from "./ui";
import { MoreGames } from "./game-options";
import { uploadPublication } from "./images";
import { clearFeedDraft, readFeedDraft, saveFeedDraft } from "./feed-draft";
import { announceFeedPost } from "./feed-events";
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
  const [files, setFiles] = useState<File[]>(initialFiles ?? []),
    [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach(URL.revokeObjectURL);
  }, [files]);
  const disabled = !draft.trim() && !files.length && !(showLink && link.trim());
  const sending = uploadProgress !== null && uploadProgress < 1 ? Math.floor(uploadProgress * 100) + "%" : "Enviando…";
  return (
    <Modal title="Nova publicação" close={close} locked={busy} className="composer-dialog" headerAction={<button type="submit" form="composer-post-form" className="primary composer-publish" disabled={busy || disabled} aria-busy={busy}>{busy ? sending : "Publicar"}</button>}>
      <ActionForm
        id="composer-post-form" closeOnSuccess onBusy={setBusy} disabled={disabled}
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
        <fieldset className="composer-fields" disabled={busy}>
        <TextArea
          autoFocus={window.matchMedia("(pointer: fine)").matches}
          label="O que você anda jogando?"
          name="body"
          defaultValue={draft}
          onChange={(event) => { setDraft(event.currentTarget.value); saveFeedDraft(member.id, event.currentTarget.value); }}
          placeholder="Uma descoberta, uma lembrança, aquela fase impossível…"
        />
        <div className="composer-toolbar" aria-label="Adicionar à publicação">
          <label className="composer-tool composer-upload">
            <Icon name="photo" /><span>Foto</span>
          <input
            aria-label="Adicionar fotos"
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
          </label>
          {!game && <button type="button" className="composer-tool" aria-pressed={showGame} onClick={() => setShowGame((value) => !value)}><Icon name="game" /><span>Jogo</span></button>}
          <button type="button" className="composer-tool" aria-pressed={showLink} onClick={() => setShowLink((value) => !value)}><Icon name="link" /><span>Link</span></button>
          <button type="button" className="composer-tool" aria-pressed={showMentions} onClick={() => setShowMentions((value) => !value)}><Icon name="people" /><span>Mencionar</span></button>
          <button type="button" className="composer-tool" aria-pressed={showSpoiler} onClick={() => setShowSpoiler((value) => !value)}><Icon name="more" /><span>Spoiler</span></button>
        </div>
        <small className="composer-hint">Até 4 fotos · texto salvo neste dispositivo por 7 dias ou até sair da conta</small>
        {uploadProgress !== null && (
          <label>Enviando imagens <progress value={uploadProgress} max={1} /></label>
        )}
        {previews.length > 0 && (
          <div className="preview-strip">
            {previews.map((src, i) => (
              <div key={src}>
                <img src={src} alt={"Prévia " + (i + 1)} />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={"Remover foto " + (i + 1)}
                  onClick={() => setFiles((f) => f.filter((_, j) => i !== j))}
                >
                  <Icon name="close" />
                </button>
              </div>
            ))}
          </div>
        )}
        {showLink && <Field
          label="Link (opcional)"
          name="link"
          type="url" value={link} onChange={event => setLink(event.currentTarget.value)}
          placeholder="https://"
        />}
        {showGame && <><label>
          Jogo relacionado
          <select name="game" value={selectedGame?.id ?? ""} onChange={(e) => selectGame(games.find((g) => g.id === Number(e.target.value)) ?? null)}>
            {selectedGame && !games.some((g) => g.id === selectedGame.id) && <option value={selectedGame.id}>{selectedGame.title}</option>}
            <option value="">Sem jogo relacionado</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        </label>
        <MoreGames />
        <details onToggle={(event) => setCatalogOpen(event.currentTarget.open)}><summary>Buscar jogo na IGDB</summary>{catalogOpen && <Suspense fallback={<span className="muted">Carregando busca…</span>}><CatalogSearch onImport={selectGame} /></Suspense>}</details></>}
        {game && <p className="muted small">Jogo relacionado <strong>{game.title}</strong></p>}
        {showMentions && <details open>
          <summary>Mencionar integrantes</summary>
          {people
            .filter((p) => p.id !== member.id)
            .map((p) => (
              <label className="check" key={p.id}>
                <input type="checkbox" name="mentions" value={p.id} />
                {p.name}
              </label>
            ))}
        </details>}
        {showSpoiler && <label className="check">
          <input type="checkbox" name="spoiler" /> Contém spoilers — ocultar até
          a pessoa revelar
        </label>}
        </fieldset>
      </ActionForm>
      {draft && <button type="button" className="text-button composer-discard" onClick={() => setDiscardOpen(true)}>Descartar rascunho</button>}
      {discardOpen && <Modal title="Descartar rascunho?" close={() => setDiscardOpen(false)}><p>O texto salvo neste dispositivo será removido.</p><div className="row between"><button type="button" className="secondary" onClick={() => setDiscardOpen(false)}>Continuar editando</button><button type="button" className="danger" onClick={() => { clearFeedDraft(member.id); setDraft(""); setDiscardOpen(false); close(); }}>Descartar</button></div></Modal>}
    </Modal>
  );
}
