import { useEffect, useState } from "react";
import type { FeedPost } from "../shared/contracts";
import { post as postSchema } from "../shared/contracts";
import { api, date, relativeDate, imageUrl, invalidateQueries, useQuery } from "./api";
import { useClub } from "./context";
import {
  ActionForm,
  Avatar,
  Empty,
  ErrorBox,
  Field,
  Icon,
  Loading,
  Modal,
  TextArea,
} from "./ui";
import { CatalogSearch } from "./catalog";
import type { Game } from "./api";
import { compressImage, sendImage } from "./images";
import { ReactionPicker } from "./social";
import type { ReactionKind } from "../shared/social";
import { AchievementSprite } from "./achievement-icon";
type Page = { items: FeedPost[]; next: string | null };
interface Comment {
  id: number;
  author: string;
  body: string;
  created: number;
  parent: number | null;
  myReaction: ReactionKind | null;
  reactionCounts: Record<string, number>;
  reactionMembers: { kind: string; name: string; member: string }[];
}
export async function upload(file: FormDataEntryValue | null, progress?: (amount: number) => void) {
  if (!(file instanceof File) || !file.size) return undefined;
  return sendImage(await compressImage(file), progress);
}
export function Composer({
  close,
  meeting,
  externalGame,
}: {
  close: () => void;
  meeting?: number;
  externalGame?: { provider: "igdb"; id: number; title: string };
}) {
  const { games, people, member, notify } = useClub();
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const draftKey = "club-feed-draft:" + member.id;
  const [draft, setDraft] = useState(() => { try { return localStorage.getItem(draftKey) ?? ""; } catch { return ""; } });
  const [showLink, setShowLink] = useState(false), [showGame, setShowGame] = useState(false),
    [showMentions, setShowMentions] = useState(false), [showSpoiler, setShowSpoiler] = useState(false),
    [discardOpen, setDiscardOpen] = useState(false);
  const [selectedGame, selectGame] = useState<Game | null>(null);
  const [files, setFiles] = useState<File[]>([]),
    [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach(URL.revokeObjectURL);
  }, [files]);
  return (
    <Modal title="Nova publicação" close={close} className="composer-dialog" headerAction={<button type="submit" form="composer-post-form" className="primary composer-publish">Publicar</button>}>
      <ActionForm
        id="composer-post-form"
        className="composer-form"
        label="Publicar"
        done={() => {
          invalidateQueries("/posts");
          notify("Publicação compartilhada com o clube");
          close();
        }}
        submit={async (d) => {
          if (files.length > 4) throw Error("Escolha até quatro imagens");
          const input = {
            body: String(d.get("body") ?? ""),
            link: d.get("link") || null,
            game: Number(d.get("game")) || null,
            externalGame: externalGame ? { provider: externalGame.provider, id: externalGame.id } : undefined,
            meeting,
            spoiler: d.has("spoiler"),
            mentions: d.getAll("mentions").map(String),
            images: [] as number[],
          };
          if (!input.body && !input.link && !files.length)
            throw Error("Escreva algo ou adicione uma foto");
          try {
            if (files.length) setUploadProgress(0);
            for (const [index, file] of files.entries()) {
              const id = await upload(file, (amount) => setUploadProgress((index + amount) / files.length));
              if (id) input.images.push(id);
            }
            await api("/posts", "POST", postSchema.parse(input));
            try { localStorage.removeItem(draftKey); } catch { /* Optional storage. */ }
            setDraft("");
          } finally {
            setUploadProgress(null);
          }
        }}
      >
        <TextArea
          autoFocus
          label="O que você anda jogando?"
          name="body"
          defaultValue={draft}
          onChange={(event) => { setDraft(event.currentTarget.value); try { localStorage.setItem(draftKey, event.currentTarget.value); } catch { /* Optional storage. */ } }}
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
          <button type="button" className="composer-tool" aria-pressed={showGame} onClick={() => setShowGame((value) => !value)}><Icon name="game" /><span>Jogo</span></button>
          <button type="button" className="composer-tool" aria-pressed={showLink} onClick={() => setShowLink((value) => !value)}><Icon name="link" /><span>Link</span></button>
          <button type="button" className="composer-tool" aria-pressed={showMentions} onClick={() => setShowMentions((value) => !value)}><Icon name="people" /><span>Mencionar</span></button>
          <button type="button" className="composer-tool" aria-pressed={showSpoiler} onClick={() => setShowSpoiler((value) => !value)}><Icon name="more" /><span>Spoiler</span></button>
        </div>
        <small className="composer-hint">Até 4 fotos · rascunho salvo neste dispositivo</small>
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
          type="url"
          placeholder="https://"
        />}
        {showGame && <><label>
          Jogo relacionado
          <select name="game" disabled={!!externalGame} value={selectedGame?.id ?? ""} onChange={(e) => selectGame(games.find((g) => g.id === Number(e.target.value)) ?? null)}>
            {selectedGame && !games.some((g) => g.id === selectedGame.id) && <option value={selectedGame.id}>{selectedGame.title}</option>}
            <option value="">Sem jogo relacionado</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        </label>
        <details><summary>Buscar jogo na IGDB</summary><CatalogSearch onImport={selectGame} /></details></>}
        {externalGame && <p className="muted small">Associada a <strong>{externalGame.title}</strong> · IGDB</p>}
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
      </ActionForm>
      {draft && <button type="button" className="text-button composer-discard" onClick={() => setDiscardOpen(true)}>Descartar rascunho</button>}
      {discardOpen && <Modal title="Descartar rascunho?" close={() => setDiscardOpen(false)}><p>O texto salvo neste dispositivo será removido.</p><div className="row between"><button type="button" className="secondary" onClick={() => setDiscardOpen(false)}>Continuar editando</button><button type="button" className="danger" onClick={() => { try { localStorage.removeItem(draftKey); } catch { /* Optional storage. */ } setDraft(""); setDiscardOpen(false); close(); }}>Descartar</button></div></Modal>}
    </Modal>
  );
}
function Gallery({ images }: { images: number[] }) {
  const [active, setActive] = useState<number | null>(null),
    [touch, setTouch] = useState<number | null>(null);
  return (
    <>
      <div className={"gallery images-" + images.length}>
        {images.map((id, i) => (
          <button
            className="image-button"
            key={id}
            aria-label={"Ampliar foto " + (i + 1)}
            onClick={() => setActive(i)}
          >
            <img
              src={imageUrl(id)}
              loading="lazy"
              alt={"Foto " + (i + 1) + " da publicação"}
            />
          </button>
        ))}
      </div>
      {active !== null && (
        <Modal
          title={"Foto " + (active + 1) + " de " + images.length}
          close={() => setActive(null)}
        >
          <div
            className="lightbox"
            onTouchStart={(e) => setTouch(e.touches[0].clientX)}
            onTouchEnd={(e) => {
              if (touch === null) return;
              const delta = e.changedTouches[0].clientX - touch;
              if (Math.abs(delta) > 40)
                setActive(
                  (active + (delta > 0 ? -1 : 1) + images.length) %
                    images.length,
                );
            }}
          >
            <img
              src={imageUrl(images[active])}
              alt={"Foto " + (active + 1) + " ampliada"}
            />
          </div>
          <div className="row between">
            <button
              className="secondary"
              onClick={() =>
                setActive((active - 1 + images.length) % images.length)
              }
            >
              Anterior
            </button>
            <button
              className="secondary"
              onClick={() => setActive((active + 1) % images.length)}
            >
              Próxima
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function Comments({ postId, focusComment, onClose }: { postId: number; focusComment?: number; onClose: () => void }) {
  const { people, member, version } = useClub(),
    query = useQuery<Comment[]>("/posts/" + postId + "/comments", version);
  const refresh = () => invalidateQueries("/posts", "/posts/" + postId + "/comments");
  const [older, setOlder] = useState<Comment[]>([]),
    [before, setBefore] = useState<number | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [edit, setEdit] = useState<Comment | null>(null),
    [remove, setRemove] = useState<Comment | null>(null),
    [replyTo, setReplyTo] = useState<Comment | null>(null),
    [commentText, setCommentText] = useState(""),
    [mentionSearch, setMentionSearch] = useState<string | null>(null),
    [mentionIds, setMentionIds] = useState<string[]>([]);
  const comments = [
    ...(query.data ?? []),
    ...older.filter((c) => !query.data?.some((n) => n.id === c.id)),
  ];
  useEffect(() => {
    if (focusComment && comments.some((comment) => comment.id === focusComment))
      document.getElementById("comment-" + focusComment)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusComment, comments]);
  const roots = comments.filter((comment) => !comment.parent);
  const candidates = mentionSearch === null ? [] : people.filter((person) => person.id !== member.id &&
    (person.nickname ?? person.name).toLocaleLowerCase("pt-BR").startsWith(mentionSearch.toLocaleLowerCase("pt-BR"))).slice(0, 5);
  const renderComment = (comment: Comment, nested = false) => <div className={"comment" + (nested ? " comment-reply" : "")} key={comment.id} id={"comment-" + comment.id}>
    <Avatar person={people.find((person) => person.id === comment.author)} />
    <div>
      <strong>{people.find((person) => person.id === comment.author)?.name ?? "Integrante"}</strong>
      <p>{comment.body}</p>
      <small>{date(comment.created)}</small>
      {!nested && <button className="text-button" onClick={() => setReplyTo(comment)}>Responder</button>}
      {(comment.author === member.id || member.role === "admin") && <button className="text-button" onClick={() => setEdit(comment)}>Editar comentário</button>}
      {(comment.author === member.id || member.role === "admin") && <button className="text-button" onClick={() => setRemove(comment)}>Excluir comentário</button>}
      <button className="text-button comment-share" aria-label="Compartilhar comentário" onClick={() => {
        navigator.clipboard.writeText(location.origin + "/#/?post=" + postId + "&comment=" + comment.id)
          .then(() => setError("Link do comentário copiado"), () => setError("Não foi possível copiar o link"));
      }}>Compartilhar</button>
      <ReactionPicker selected={comment.myReaction} counts={comment.reactionCounts ?? {}} members={comment.reactionMembers ?? []}
        onSelect={async (reaction) => {
          try {
            if (reaction) await api("/comments/" + comment.id + "/reaction", "PUT", { reaction });
            else await api("/comments/" + comment.id + "/reaction", "DELETE");
            refresh();
          } catch (failure) { setError((failure as Error).message); }
        }} />
    </div>
  </div>;
  return <div className="comments" role="region" aria-label="Comentários">
    <header className="comments-heading"><h3>Conversa</h3><button type="button" className="icon-button" aria-label="Fechar comentários" onClick={onClose}><Icon name="close" /></button></header>
    <ErrorBox error={query.error} retry={query.retry} />
    {query.loading && <Loading />}
    {roots.map((root) => <section className="comment-thread" key={root.id}>
      {renderComment(root)}
      {comments.filter((comment) => comment.parent === root.id).map((reply) => renderComment(reply, true))}
    </section>)}
    {(query.data?.length === 30 || older.length > 0) && before !== 0 && <button className="secondary" disabled={loading} onClick={async () => {
      setLoading(true);
      try {
        const tail = comments.at(-1), page = await api<Comment[]>("/posts/" + postId + "/comments?before=" + (before ?? tail?.id));
        setOlder((current) => [...current, ...page]); setBefore(page.length === 30 ? page.at(-1)!.id : 0);
      } catch (failure) { setError((failure as Error).message); } finally { setLoading(false); }
    }}>Comentários anteriores</button>}
    <ErrorBox error={error} />
    {replyTo && <p className="muted replying-to">Respondendo a {people.find((person) => person.id === replyTo.author)?.name ?? "um integrante"} <button className="text-button" type="button" onClick={() => setReplyTo(null)}>Cancelar</button></p>}
    <ActionForm label={replyTo ? "Responder" : "Comentar"} done={() => { refresh(); setCommentText(""); setMentionIds([]); setMentionSearch(null); setReplyTo(null); }} submit={async (data) => {
      await api("/posts/" + postId + "/comments", "POST", { body: data.get("body"), parent: replyTo?.id ?? null, mentions: mentionIds });
    }}>
      <TextArea label="Seu comentário" name="body" required rows={2} value={commentText} onChange={(event) => {
        const value = event.currentTarget.value; setCommentText(value);
        const match = value.match(/(?:^|\s)@([\w-]*)$/u); setMentionSearch(match ? match[1] : null);
      }} />
      {candidates.length > 0 && <div className="mention-suggestions" role="listbox" aria-label="Integrantes para mencionar">
        {candidates.map((person) => <button type="button" key={person.id} onClick={() => {
          setCommentText((value) => value.replace(/@[\w-]*$/u, "@" + (person.nickname ?? person.name) + " "));
          setMentionIds((ids) => ids.includes(person.id) ? ids : [...ids, person.id]); setMentionSearch(null);
        }}>@{person.nickname ?? person.name}</button>)}
      </div>}
    </ActionForm>
    {edit && <Modal title="Editar comentário" close={() => setEdit(null)}><ActionForm done={() => { setEdit(null); refresh(); }} submit={(data) => api("/comments/" + edit.id, "PATCH", { body: data.get("body") })}>
      <TextArea label="Comentário" name="body" required defaultValue={edit.body} />
    </ActionForm></Modal>}
    {remove && <Modal title="Excluir comentário?" close={() => setRemove(null)}><p>O comentário e suas respostas serão removidos da conversa.</p><ActionForm label="Excluir comentário" done={() => { setRemove(null); refresh(); }} submit={() => api("/comments/" + remove.id, "DELETE")} /></Modal>}
  </div>;
}
function PostCard({ post: p, focusComment }: { post: FeedPost; focusComment?: number }) {
  const { people, games, member, notify } = useClub();
  const [comments, setComments] = useState(Boolean(focusComment)),
    [edit, setEdit] = useState(false),
    [remove, setRemove] = useState(false),
    [busy, setBusy] = useState(false),
    [saveBusy, setSaveBusy] = useState(false),
    [error, setError] = useState(""),
    [optimistic, setOptimistic] = useState<{ liked: boolean; count: number } | null>(null),
    [saved, setSaved] = useState(Boolean(p.savedByMe)),
    [customReaction, setCustomReaction] = useState<ReactionKind | null>(p.myReaction ?? null),
    [reactionBusy, setReactionBusy] = useState(false);
  const liked = optimistic?.liked ?? p.likedByMe;
  const count = optimistic?.count ?? p.likes;
  useEffect(() => { setOptimistic(null); }, [p.likedByMe, p.likes]);
  useEffect(() => { setSaved(Boolean(p.savedByMe)); }, [p.savedByMe]);
  useEffect(() => { setCustomReaction(p.myReaction ?? null); }, [p.myReaction]);
  const person = people.find((n) => n.id === p.author),
    game = games.find((g) => g.id === p.game);
  async function like() {
    if (busy) return;
    setBusy(true);
    setError("");
    setOptimistic({ liked: !liked, count: count + (liked ? -1 : 1) });
    try {
      const result = await api<{ likes: number; likedByMe: boolean }>("/posts/" + p.id + "/like", liked ? "DELETE" : "PUT");
      setOptimistic({ liked: result.likedByMe, count: result.likes });
      setCustomReaction(null);
      invalidateQueries("/posts");
    } catch (e) {
      setOptimistic(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function react(reaction: ReactionKind | null) {
    if (reactionBusy) return;
    const previous = customReaction;
    setCustomReaction(reaction); setReactionBusy(true); setError("");
    try {
      if (reaction) await api("/posts/" + p.id + "/reaction", "PUT", { reaction });
      else await api("/posts/" + p.id + "/reaction", "DELETE");
      invalidateQueries("/posts");
    } catch (failure) { setCustomReaction(previous); setError((failure as Error).message); }
    finally { setReactionBusy(false); }
  }
  async function toggleSaved() {
    if (saveBusy) return;
    const previous = saved; setSaved(!saved); setSaveBusy(true); setError("");
    try {
      await api("/posts/" + p.id + "/save", saved ? "DELETE" : "PUT");
      invalidateQueries("/posts");
    } catch (failure) { setSaved(previous); setError((failure as Error).message); }
    finally { setSaveBusy(false); }
  }
  const reactionCounts = { ...(p.reactionCounts ?? {}) };
  if (customReaction !== (p.myReaction ?? null)) {
    if (p.myReaction) reactionCounts[p.myReaction] = Math.max(0, (reactionCounts[p.myReaction] ?? 1) - 1);
    if (customReaction) reactionCounts[customReaction] = (reactionCounts[customReaction] ?? 0) + 1;
  }
  const activityLabels: Record<string, string> = {
    "catalog.playing": "Começou a jogar", "catalog.finished": "Jogo zerado", "cycle.played": "Jogo do mês iniciado",
    "cycle.finished": "Jogo do mês concluído", achievement: "Conquista desbloqueada", mission: "Missão concluída",
    challenge: "Desafio", level: "Nível novo", list: "Lista compartilhada", meeting: "Presença confirmada", recommendation: "Recomendação de jogo",
  };
  const activityReference = p.activityRef?.split(":").at(-1);
  const activityDestination = p.activityKind === "meeting" && p.meeting ? "#/encontro/" + p.meeting
    : p.activityKind === "list" && activityReference ? "#/listas/" + activityReference
      : p.activityKind === "challenge" && activityReference ? "#/desafios/" + activityReference
        : p.activityKind === "cycle.played" || p.activityKind === "cycle.finished" ? "#/ciclo/" + activityReference
          : ["catalog.playing", "catalog.finished", "recommendation"].includes(p.activityKind ?? "")
            ? "#/jogo/" + (p.externalGameId != null ? "igdb-" + p.externalGameId : p.game)
            : ["achievement", "mission", "level"].includes(p.activityKind ?? "") ? "#/perfil/" + p.author + "/jornada" : undefined;
  const content = (
    <>
      <p className="post-body">{p.body}</p>
      {p.link && (
        <a
          className="link-preview"
          href={p.link}
          target="_blank"
          rel="noreferrer"
        >
          <Icon name="link" />
          <span>
            <strong>{new URL(p.link).hostname}</strong>
            <small>{p.link}</small>
          </span>
          <Icon name="arrow" />
        </a>
      )}
      {p.images.length > 0 && <Gallery images={p.images} />}
    </>
  );
  return (
    <article className="card post" id={"post-" + p.id}>
      {p.pinned === 1 && (
        <div className="pinned">
          <Icon name="pin" /> Fixado no clube
        </div>
      )}
      {p.activityKind && <div className="activity-banner" data-activity-kind={p.activityKind}>
        <span className="activity-sprite">{p.activityKind === "achievement" && p.activityRef
          ? <AchievementSprite code={p.activityRef.split(":").at(-1)!} size={38} recent />
          : <Icon name={p.activityKind === "mission" || p.activityKind === "cycle.finished" || p.activityKind === "catalog.finished" ? "check" : p.activityKind === "challenge" ? "shield" : p.activityKind === "level" ? "people" : "game"} />}</span>
        <span>{activityDestination ? <a href={activityDestination}><strong>{activityLabels[p.activityKind] ?? "Atividade do clube"}</strong>{p.activityTitle && <small>{p.activityTitle}</small>}</a>
          : <><strong>{activityLabels[p.activityKind] ?? "Atividade do clube"}</strong>{p.activityTitle && <small>{p.activityTitle}</small>}</>}</span>
      </div>}
      <header className="row">
        <a href={"#/perfil/" + p.author} className="row author">
          <Avatar person={person} />
          <span>
            <strong>{person?.name ?? "Integrante"}</strong>
            <small>
              <time dateTime={new Date(p.created * 1000).toISOString()} aria-label={date(p.created)} title={date(p.created)}>
                {relativeDate(p.created)}
              </time>
              {game && " · " + game.title}
            </small>
          </span>
        </a>
        <details className="actions">
          <summary aria-label="Ações da publicação">
            <Icon name="more" />
          </summary>
          <div className="action-menu">
            {p.author === member.id && (
              <button onClick={() => setEdit(true)}>{p.isReview ? "Editar resenha" : "Editar publicação"}</button>
            )}
            {(p.author === member.id || member.role === "admin") && (
              <button onClick={() => setRemove(true)}>
                {p.isReview ? "Excluir resenha" : "Excluir publicação"}
              </button>
            )}
            {member.role === "admin" && (
              <button
                onClick={async () => {
                  try {
                    await api("/posts/" + p.id + "/pin", "PUT", {
                      pinned: !p.pinned,
                    });
                    invalidateQueries("/posts");
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                {p.pinned ? "Desafixar" : "Fixar"}
              </button>
            )}
            <button
              onClick={() => {
                navigator.clipboard
                  .writeText(location.origin + "/#/?post=" + p.id)
                  .then(() => notify("Link da publicação copiado"))
                  .catch(() => setError("Não foi possível copiar o link"));
              }}
            >
              Copiar link privado
            </button>
          </div>
        </details>
      </header>
      {p.isReview && p.reviewScore != null && (
        <p className="badge review-score" aria-label={"Avaliação da resenha: " + p.reviewScore + " de 5"}>
          {"★".repeat(p.reviewScore)} {p.reviewScore}/5
        </p>
      )}
      {p.externalGameId != null && (
        <p className="small"><a href={"#/jogo/igdb-" + p.externalGameId}>Ficha do jogo relacionado →</a></p>
      )}
      {p.spoiler ? (
        <details className="spoiler">
          <summary>
            <Icon name="shield" /> Esta publicação contém spoilers{" "}
            <span>Toque para revelar</span>
          </summary>
          {content}
        </details>
      ) : (
        content
      )}
      {p.mentions.length > 0 && (
        <p className="muted">
          {p.mentions.map((id) => (
            <a key={id} href={"#/perfil/" + id}>
              @
              {people.find((n) => n.id === id)?.nickname ??
                people.find((n) => n.id === id)?.name ??
                "integrante"}{" "}
            </a>
          ))}
        </p>
      )}
      <footer className="post-footer">
        <button
          className={liked ? "selected text-button" : "text-button"}
          disabled={busy}
          onClick={like}
          aria-label={count + " Curtidas"}
          aria-pressed={liked === true}
        >
          <Icon name="heart" /> {count} <span>Curtidas</span>
        </button>
        <ReactionPicker selected={customReaction} counts={reactionCounts} members={p.reactionMembers ?? []} disabled={reactionBusy} onSelect={(reaction) => void react(reaction)} />
        <button
          className="text-button"
          onClick={() => setComments((v) => !v)}
          aria-label={p.comments + " Comentários"}
          aria-expanded={comments}
        >
          <Icon name="comment" /> {p.comments} <span>Comentários</span>
        </button>
        <button className={saved ? "selected text-button post-save" : "text-button post-save"}
          aria-label={saved ? "Remover dos salvos" : "Salvar publicação"} title={saved ? "Remover dos salvos" : "Salvar publicação"}
          aria-pressed={saved} disabled={saveBusy} onClick={() => void toggleSaved()}>
          <Icon name="pin" /> <span>{saved ? "Salvo" : "Salvar"}</span>
        </button>
        <button
          className="icon-button"
          aria-label="Compartilhar publicação"
          onClick={async () => {
            const url = location.origin + "/#/?post=" + p.id;
            try {
              if (navigator.share)
                await navigator.share({ title: "Clube dos Gamers", url });
              else {
                await navigator.clipboard.writeText(url);
                notify("Link privado copiado");
              }
            } catch (e) {
              if ((e as Error).name !== "AbortError")
                setError("Não foi possível compartilhar");
            }
          }}
        >
          <Icon name="share" />
        </button>
      </footer>
      <ErrorBox error={error} />
      {comments && <><button type="button" className="comments-backdrop" aria-label="Fechar comentários" onClick={() => setComments(false)} /><Comments postId={p.id} focusComment={focusComment} onClose={() => setComments(false)} /></>}
      {edit && (
        <Modal title={p.isReview ? "Editar resenha" : "Editar publicação"} close={() => setEdit(false)}>
          <ActionForm
            done={() => {
              setEdit(false);
              invalidateQueries("/posts", "/catalog/games/" + p.externalGameId);
            }}
            submit={(d) => p.isReview
              ? api("/catalog/reviews/" + p.id, "PATCH", {
                  body: d.get("body"), spoiler: d.has("spoiler"),
                  score: d.get("score") ? Number(d.get("score")) : null,
                })
              : api("/posts/" + p.id, "PATCH", {
                  body: d.get("body"), link: d.get("link") || null, spoiler: d.has("spoiler"),
                })}
          >
            <TextArea label={p.isReview ? "Resenha" : "Publicação"} name="body" defaultValue={p.body} />
            {p.isReview ? <label>Avaliação opcional<select name="score" defaultValue={p.reviewScore ?? ""}><option value="">Sem avaliação</option>{[5,4,3,2,1].map((score) => <option key={score} value={score}>{"★".repeat(score)} · {score} de 5</option>)}</select></label> : <Field label="Link" name="link" type="url" defaultValue={p.link ?? ""} />}
            <label className="check">
              <input
                type="checkbox"
                name="spoiler"
                defaultChecked={!!p.spoiler}
              />
              Contém spoilers
            </label>
          </ActionForm>
        </Modal>
      )}
      {remove && (
        <Modal title={p.isReview ? "Excluir resenha?" : "Excluir publicação?"} close={() => setRemove(false)}>
          <p>A publicação, as fotos e os comentários serão removidos.</p>
          <ActionForm
            label="Excluir publicação"
            done={() => {
              setRemove(false);
              invalidateQueries("/posts");
              notify(p.isReview ? "Resenha excluída" : "Publicação excluída");
            }}
            submit={() => p.isReview ? api("/catalog/reviews/" + p.id, "DELETE") : api("/posts/" + p.id, "DELETE")}
          />
        </Modal>
      )}
    </article>
  );
}
export function Feed({
  filter = "",
  focus,
  focusComment,
}: {
  filter?: string;
  focus?: number;
  focusComment?: number;
}) {
  const { version } = useClub(),
    query = useQuery<Page>("/posts" + (filter ? "?" + filter : ""), version),
    [older, setOlder] = useState<FeedPost[]>([]),
    [next, setNext] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    setOlder([]);
    setNext(null);
  }, [filter]);
  useEffect(() => {
    if (query.data) setNext(query.data.next);
  }, [query.data]);
  const posts = [
    ...(query.data?.items ?? []),
    ...older.filter((p) => !query.data?.items.some((n) => n.id === p.id)),
  ];
  useEffect(() => {
    if (!focus || !query.data) return;
    if (query.data.items.some((p) => p.id === focus)) {
      document.getElementById("post-" + focus)?.scrollIntoView();
      return;
    }
    let active = true;
    (async () => {
      let cursor = query.data!.next;
      const found: FeedPost[] = [];
      while (cursor) {
        const page = await api<Page>(
          "/posts?" +
            (filter ? filter + "&" : "") +
            "cursor=" +
            encodeURIComponent(cursor),
        );
        if (!active) return;
        found.push(...page.items);
        cursor = page.next;
        if (found.some((p) => p.id === focus)) break;
      }
      if (!active) return;
      setOlder(found);
      setNext(cursor);
      if (!found.some((p) => p.id === focus))
        setError("Esta publicação foi removida ou está indisponível.");
    })().catch((e) => {
      if (active) setError(e.message);
    });
    return () => {
      active = false;
    };
  }, [focus, query.data, filter]);
  useEffect(() => {
    if (focus && older.some((p) => p.id === focus))
      document.getElementById("post-" + focus)?.scrollIntoView();
  }, [focus, older]);
  return (
    <>
      <ErrorBox error={query.error} retry={query.retry} />
      {query.loading && !query.data && <div className="feed-skeletons" role="status" aria-label="Carregando publicações">
        {[0, 1].map((item) => <article className="feed-skeleton" key={item}>
          <div className="feed-skeleton-author"><span className="skeleton-block avatar" /><span className="feed-skeleton-lines"><i /><i /></span></div>
          <i className="feed-skeleton-line" /><i className="feed-skeleton-line short" />
          {item === 0 && <span className="feed-skeleton-media" />}
          <div className="feed-skeleton-footer"><i /><i /></div>
        </article>)}
      </div>}
      {!query.loading && !query.error && !posts.length && (
        <Empty icon="comment">
          Laços começam com uma boa conversa. Compartilhe sua primeira
          experiência.
        </Empty>
      )}
      {posts.map((p) => (
        <PostCard key={p.id} post={p} focusComment={p.id === focus ? focusComment : undefined} />
      ))}
      <ErrorBox error={error} />
      {next && (
        <button
          className="secondary wide"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const page = await api<Page>(
                "/posts?" +
                  (filter ? filter + "&" : "") +
                  "cursor=" +
                  encodeURIComponent(next),
              );
              setOlder((v) => [...v, ...page.items]);
              setNext(page.next);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Carregando…" : "Mais conversas do clube"}
        </button>
      )}
    </>
  );
}
