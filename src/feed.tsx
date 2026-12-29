import { newestFeedPost, visually } from "./feed-order";
import { dismissPanel, scrollMotion, usePanel } from "./motion";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { diagnostic, performanceEnabled, useDiagnosticLifecycle } from "./performance";
import type { FeedPost } from "../shared/contracts";
import { api, ApiError, date, relativeDate, imageUrl, invalidateQueries, useQuery, membershipLost } from "./api";
import { useClub, useSession } from "./context";
import type { ReactionKind } from "../shared/social";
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
import type { Person } from "./api";
import { ReactionPicker } from "./reaction-picker";
import { AchievementSprite } from "./achievement-icon";
import { applyFeedAuthor, clearFilteredFeedViews, patchFeedAuthor, patchFeedBatch, acceptFeedPage, feedFence, hasStoredGlobalFeed, mergeFeedPosts, patchFeedViews, availableFeedPosts, clearFeedCache, currentFeed, readFeedCache, subscribePostState, rememberFeed, subscribeFeedCache, writeFeedCache, type CachedFeed } from "./feed-cache";
import { watchForeground } from "./foreground-refresh";
import { ViewportImage } from "./viewport-image";
import { prefetch, usefulFeedReady } from "./prefetch";
type Page = { items: FeedPost[]; next: string | null; revision: number };
interface Comment {
  id: number;
  author: string;
  authorName?: string;
  authorNickname?: string | null;
  authorAvatar?: number | null;
  body: string;
  created: number;
  parent: number | null;
  myReaction: ReactionKind | null;
  reactionCounts: Record<string, number>;
  reactionMembers: { kind: string; name: string; member: string }[];
}
function ProfileThumbnail({ id }: { id: number }) {
  return <ViewportImage src={imageUrl(id, "thumb")} alt="Fotografia da publicação" />;
}
function Gallery({ images, priority = false, onLike }: { images: number[]; priority?: boolean; onLike?: () => void }) {
  const lastTap = useRef<{ image: number; timer: number } | null>(null);
  useEffect(() => () => window.clearTimeout(lastTap.current?.timer), []);
  const [pulse, setPulse] = useState(0);
  const [position, setPosition] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const swipeStart = useRef<React.Touch | null>(null);
  return (
    <>
      <div className="post-carousel" onScroll={({ currentTarget }) => {
        const { scrollLeft, clientWidth } = currentTarget;
        if (clientWidth) setPosition(Math.max(0, Math.min(images.length - 1, Math.round(scrollLeft / clientWidth))));
      }}>
        {images.map((id, i) => (
          <button
            className="image-button"
            key={id}
            aria-label={"Ampliar foto " + (i + 1)}
            onClick={(event) => {
              const previous = lastTap.current;
              window.clearTimeout(previous?.timer);
              lastTap.current = null;
              if (!event.detail || !onLike) {
                setActive(i);
              } else if (previous?.image === id) {
                onLike();
                setPulse(Date.now());
              } else {
                // A second tap likes the photo before the lightbox opens.
                const timer = window.setTimeout(() => {
                  lastTap.current = null;
                  setActive(i);
                }, 280);
                lastTap.current = { image: id, timer };
              }
            }}
          >
            <ViewportImage
              src={imageUrl(id)}
              priority={priority && i === 0}
              alt={"Foto " + (i + 1) + " da publicação"}
            />
          </button>
        ))}
      </div>
      {images.length > 1 && <small className="gallery-controls" aria-live="polite">{position + 1} / {images.length}</small>}
      {pulse > 0 && <span key={pulse} className="photo-like-pulse" aria-hidden="true">♥</span>}
      {active !== null && (
        <Modal
          title={"Foto " + (active + 1) + " de " + images.length}
          close={() => setActive(null)}
        >
          <div
            className="lightbox"
            onTouchStart={(e) => { swipeStart.current = e.touches.length === 1 ? e.touches[0] : null; }}
            onTouchCancel={() => { swipeStart.current = null; }}
            onTouchEnd={(e) => {
              const start = swipeStart.current;
              swipeStart.current = null;
              if (!start || e.touches.length || images.length < 2) return;
              const end = e.changedTouches[0];
              const delta = end.clientX - start.clientX;
              if (Math.abs(delta) > Math.max(40, Math.abs(end.clientY - start.clientY)))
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
          {images.length > 1 && <div className="row between">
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
          </div>}
        </Modal>
      )}
    </>
  );
}
type CommentMention = { id: string; start: number; token: string };

// Keep the selected occurrence, not every matching display name in the text.
function updateMentions(mentions: CommentMention[], previous: string, next: string, caret: number) {
  let start = 0, suffix = 0;
  // With identical names on both sides of a deletion, the caret disambiguates the occurrence.
  while (start < caret && start < previous.length && previous[start] === next[start]) start++;
  while (suffix < Math.min(previous.length, next.length) - start &&
    previous.at(-1 - suffix) === next.at(-1 - suffix)) suffix++;
  return mentions.flatMap(mention => {
    const end = mention.start + mention.token.length;
    const offset = end <= start ? mention.start :
      mention.start >= previous.length - suffix ? mention.start + next.length - previous.length : -1;
    if (offset < 0 || (offset && !/\s/u.test(next[offset - 1])) ||
      /[\p{L}\p{N}_-]/u.test(next[offset + mention.token.length] ?? "")) return [];
    return [{ ...mention, start: offset }];
  });
}

function Comments({ postId, focusComment, onClose, onCommentCount }: { postId: number; focusComment?: number; onClose: () => void; onCommentCount: (count: number) => void }) {
  const { ref, drag, dismiss } = usePanel<HTMLDivElement>(onClose);
  useLayoutEffect(() => {
    const viewport = window.visualViewport, panel = ref.current;
    if (!viewport || !panel) return;
    const resize = () => {
      const inset = Math.max(0, innerHeight - viewport.height - viewport.offsetTop);
      panel.style.setProperty("--keyboard-inset", viewport.scale === 1 ? inset + "px" : "0px");
      panel.style.setProperty("--conversation-height", viewport.scale === 1 ? viewport.height + "px" : "100dvh");
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
    };
  }, [ref]);
  useEffect(() => {
    const Watcher = (window as Window & { CloseWatcher?: new () => EventTarget & { destroy(): void } }).CloseWatcher;
    const watcher = Watcher ? new Watcher() : undefined;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) dismiss();
    };
    if (watcher) watcher.addEventListener("close", dismiss);
    else document.addEventListener("keydown", escape);
    return () => { watcher?.destroy(); document.removeEventListener("keydown", escape); };
  }, [ref]);
  const { people: clubPeople, member, version, playFeedback } = useClub();
  const [older, setOlder] = useState<Comment[]>([]),
    [before, setBefore] = useState<number | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [edit, setEdit] = useState<Comment | null>(null),
    [remove, setRemove] = useState<Comment | null>(null),
    [replyTo, setReplyTo] = useState<Comment | null>(null),
    [posting, setPosting] = useState(false),
    [commentText, setCommentText] = useState(""),
    [mentionSearch, setMentionSearch] = useState<string | null>(null),
    [mentions, setMentions] = useState<CommentMention[]>([]),
    [deleted, setDeleted] = useState<Set<number>>(() => new Set());
  const query = useQuery<Comment[]>("/posts/" + postId + "/comments" + (focusComment ? "?focus=" + focusComment : ""), version),
    directory = useQuery<Person[]>(mentionSearch !== null && !clubPeople.length ? "/members" : null, version),
    people = clubPeople.length ? clubPeople : directory.data ?? [];
  const submission = useRef<{ text: string; id: string } | null>(null);
  const [drafts, setDrafts] = useState<Comment[]>([]);
  const comments = [
    ...drafts.filter((draft) => !query.data?.some((item) => item.id === draft.id)),
    ...(query.data ?? []),
    ...older.filter((c) => !query.data?.some((n) => n.id === c.id)),
  ].filter(item => !deleted.has(item.id) && !deleted.has(item.parent ?? 0));
  const hasFocusedComment = comments.some((comment) => comment.id === focusComment);
  useEffect(() => {
    if (focusComment && hasFocusedComment)
      ref.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ behavior: scrollMotion(), block: "center" });
  }, [focusComment, hasFocusedComment]);
  const roots = comments.filter((comment) => !comment.parent);
  const candidates = mentionSearch === null ? [] : people.filter((person) => person.id !== member.id &&
    (person.nickname ?? person.name).toLocaleLowerCase("pt-BR").startsWith(mentionSearch.toLocaleLowerCase("pt-BR"))).slice(0, 5);
  const renderComment = (comment: Comment, nested = false) => <div className={"comment" + (nested ? " comment-reply" : "")} aria-current={comment.id === focusComment || undefined} aria-busy={comment.id < 0} key={comment.id} id={"comment-" + comment.id}>
    <Avatar person={{ id: comment.author, name: comment.authorName ?? "Integrante", nickname: comment.authorNickname ?? null,
      profile: "{}", avatar: comment.authorAvatar ?? null, cover: null }} />
    <div>
      <strong className="member-display-name">{comment.authorName ?? "Integrante"}</strong>
      <p>{comment.body}</p>
      <small>{comment.id < 0 ? "Enviando…" : date(comment.created)}</small>
      {comment.id > 0 && !nested && <button className="text-button" disabled={posting} onClick={() => {
        setReplyTo(comment);
        ref.current?.querySelector<HTMLTextAreaElement>(".comment-editor textarea")?.focus();
      }}>Responder</button>}
      {comment.id > 0 && (comment.author === member.id || member.role === "admin") && <button className="text-button" onClick={() => setEdit(comment)}>Editar comentário</button>}
      {comment.id > 0 && (comment.author === member.id || member.role === "admin") && <button className="text-button" onClick={() => setRemove(comment)}>Excluir comentário</button>}
      <button className="text-button comment-share" aria-label="Compartilhar comentário" onClick={() => {
        navigator.clipboard.writeText(location.origin + "/#/?post=" + postId + "&comment=" + comment.id)
          .then(() => setError("Link do comentário copiado"), () => setError("Não foi possível copiar o link"));
      }}>Compartilhar</button>
      <ReactionPicker disabled={comment.id < 0} selected={comment.myReaction} counts={comment.reactionCounts ?? {}} members={comment.reactionMembers ?? []}
        onSelect={async (reaction) => {
          try {
            if (reaction) await api("/comments/" + comment.id + "/reaction", "PUT", { reaction });
            else await api("/comments/" + comment.id + "/reaction", "DELETE");
            invalidateQueries("/posts/" + postId + "/comments");
            playFeedback("select");
            return true;
          } catch (failure) { playFeedback("error"); setError((failure as Error).message); return false; }
        }} />
    </div>
  </div>;
  return <div ref={ref} tabIndex={-1} className="comments" role="region" aria-label="Comentários">
    <header className="comments-heading" {...drag}><h3>Conversa</h3><button type="button" className="icon-button" aria-label="Fechar comentários" onClick={dismiss}><Icon name="close" /></button></header>
    <div className="comment-list">
    <ErrorBox error={query.error} retry={query.retry} />
    {query.loading && <Loading />}
    {focusComment && query.data && !hasFocusedComment && <p role="status">Este comentário não está mais disponível.</p>}
    {roots.map((root) => <section className="comment-thread" key={root.id}>
      {renderComment(root)}
      {comments.filter((comment) => comment.parent === root.id).map((reply) => renderComment(reply, true))}
    </section>)}
    {((query.data?.length ?? 0) >= 30 || older.length > 0) && before !== 0 && <button className="secondary" disabled={loading} onClick={async () => {
      setLoading(true);
      try {
        // Context rows for an old notification follow the regular 30 rows.
        const page = await api<Comment[]>("/posts/" + postId + "/comments?before=" + (before ?? query.data?.[29]?.id));
        setOlder((current) => [...current, ...page]); setBefore(page.length === 30 ? page.at(-1)!.id : 0);
      } catch (failure) { setError((failure as Error).message); } finally { setLoading(false); }
    }}>Comentários anteriores</button>}
    <ErrorBox error={error} />
    </div>
    <div className="comment-editor">
    {replyTo && <p className="muted replying-to">Respondendo a {replyTo.authorName ?? "um integrante"} <button className="text-button" type="button" onClick={() => setReplyTo(null)}>Cancelar</button></p>}
    <ActionForm onBusy={setPosting} label={replyTo ? "Responder" : "Comentar"} done={() => { invalidateQueries("/posts/" + postId + "/comments"); setCommentText(""); setMentions([]); setMentionSearch(null); setReplyTo(null); }} submit={async (data) => {
      const temporary = -Date.now();
      const draft: Comment = { id: temporary, author: member.id, authorName: member.name, body: String(data.get("body")), created: Date.now() / 1000, parent: replyTo?.id ?? null, myReaction: null, reactionCounts: {}, reactionMembers: [] };
      const mentionIds = [...new Set(mentions.filter(m => draft.body.startsWith(m.token, m.start)).map(m => m.id))];
      const signature = JSON.stringify([draft.body, draft.parent, mentionIds]);
      if (submission.current?.text !== signature) submission.current = { text: signature, id: crypto.randomUUID() };
      setDrafts((items) => [...items, draft]); setCommentText("");
      try {
        const result = await api<{ id: number; comments: number }>("/posts/" + postId + "/comments", "POST", { body: draft.body, parent: draft.parent, mentions: mentionIds, requestId: submission.current.id });
        submission.current = null;
        setDrafts((items) => items.map((item) => item.id === temporary ? { ...item, id: result.id } : item));
        onCommentCount(result.comments);
      } catch (failure) { setDrafts((items) => items.filter((item) => item.id !== temporary)); setCommentText(draft.body); throw failure; }
    }}>
      <TextArea label="Seu comentário" readOnly={posting} name="body" required rows={2} value={commentText} onChange={(event) => {
        const { value, selectionStart } = event.currentTarget;
        setCommentText(value);
        setMentions(current => updateMentions(current, commentText, value, selectionStart));
        const match = value.match(/(?:^|\s)@([\w-]*)$/u); setMentionSearch(match ? match[1] : null);
      }} />
      {candidates.length > 0 && <div className="mention-suggestions" role="listbox" aria-label="Integrantes para mencionar">
        {candidates.map((person) => <button type="button" key={person.id} onClick={() => {
          const start = commentText.lastIndexOf("@"), token = "@" + (person.nickname ?? person.name);
          setCommentText(commentText.slice(0, start) + token + " ");
          setMentions(current => [...current, { id: person.id, token, start }]);
          setMentionSearch(null);
        }}>@{person.nickname ?? person.name}</button>)}
      </div>}
    </ActionForm>
    </div>
    {edit && <Modal title="Editar comentário" close={() => setEdit(null)}><ActionForm done={() => { setEdit(null); invalidateQueries("/posts/" + postId + "/comments"); }} submit={(data) => api("/comments/" + edit.id, "PATCH", { body: data.get("body") })}>
      <TextArea label="Comentário" name="body" required defaultValue={edit.body} />
    </ActionForm></Modal>}
    {remove && <Modal title="Excluir comentário?" close={() => setRemove(null)}><p>O comentário e suas respostas serão removidos da conversa.</p><ActionForm label="Excluir comentário" done={() => { setRemove(null); invalidateQueries("/posts/" + postId + "/comments"); }} submit={async () => {
      const result = await api<{ comments: number }>("/comments/" + remove.id, "DELETE");
      setDeleted(current => new Set(current).add(remove.id));
      setDrafts(items => items.filter(item => item.id !== remove.id && item.parent !== remove.id));
      setReplyTo(current => current?.id === remove.id ? null : current);
      onCommentCount(result.comments);
    }} /></Modal>}
  </div>;
}
const PostCard = memo(function PostCard({ priority = false, post: p, focusComment, onChange, onDelete }: { priority?: boolean; post: FeedPost; focusComment?: number; onChange: (id: number, patch: Partial<FeedPost>) => void; onDelete: (id: number) => void }) {
  const { member, notify, playFeedback } = useSession();
  const commentTrigger = useRef<HTMLButtonElement>(null);
  const finishComments = () => {
    setComments(false);
    requestAnimationFrame(() => {
      const opener = commentTrigger.current;
      if (opener?.isConnected && opener.getClientRects().length && !opener.closest("[hidden], [inert]"))
        opener.focus({ preventScroll: true });
    });
  };
  const closeComments = (button: HTMLElement) =>
    dismissPanel(button.closest("article")?.querySelector(".comments") ?? null, finishComments);
  const [sharing, setSharing] = useState(false);
  const [comments, setComments] = useState(Boolean(focusComment)),
    [spoilerOpen, setSpoilerOpen] = useState(false),
    [edit, setEdit] = useState(false),
    [remove, setRemove] = useState(false),
    [busy, setBusy] = useState(false),
    [saveBusy, setSaveBusy] = useState(false),
    [error, setError] = useState(""),
    [optimistic, setOptimistic] = useState<{ liked: boolean; count: number } | null>(null),
    [saved, setSaved] = useState(Boolean(p.savedByMe));
  const liked = optimistic?.liked ?? p.likedByMe;
  useEffect(() => { setComments(Boolean(focusComment)); }, [focusComment]);
  const count = optimistic?.count ?? p.likes;
  useEffect(() => { setOptimistic(null); }, [p.likedByMe, p.likes]);
  useEffect(() => { setSaved(Boolean(p.savedByMe)); }, [p.savedByMe]);
  const likeLock = useRef(false), saveLock = useRef(false);
  const [likePulse, setLikePulse] = useState(0), [savePulse, setSavePulse] = useState(0);
  const person: Person = { id: p.author, name: p.authorName ?? "Integrante", nickname: p.authorNickname ?? null,
    profile: "{}", avatar: p.authorAvatar ?? null, cover: null };
  async function like() {
    if (likeLock.current) return;
    likeLock.current = true;
    setBusy(true);
    setError("");
    setOptimistic({ liked: !liked, count: count + (liked ? -1 : 1) });
    playFeedback("select");
    setLikePulse((pulse) => pulse + 1);
    try {
      const result = await api<{ likes: number; likedByMe: boolean }>("/posts/" + p.id + "/like", liked ? "DELETE" : "PUT");
      setOptimistic({ liked: result.likedByMe, count: result.likes });
      onChange(p.id, result);
    } catch (e) {
      setOptimistic(null);
      playFeedback("error");
      setError((e as Error).message);
    } finally {
      likeLock.current = false; setBusy(false);
    }
  }
  async function toggleSaved() {
    if (saveLock.current) return;
    saveLock.current = true;
    const previous = saved; setSaved(!saved); setSaveBusy(true); setError("");
    playFeedback("select");
    setSavePulse((pulse) => pulse + 1);
    try {
      const result = await api<{ saved: boolean }>("/posts/" + p.id + "/save", saved ? "DELETE" : "PUT");
      onChange(p.id, { savedByMe: result.saved });
    } catch (failure) { playFeedback("error"); setSaved(previous); setError((failure as Error).message); }
    finally { saveLock.current = false; setSaveBusy(false); }
  }
  const activityLabels: Record<string, string> = {
    "final.score": "Final Score", "cycle.winner": "Jogo do mês escolhido", "catalog.playing": "Começou a jogar", "catalog.finished": "Jogo zerado", "cycle.played": "Jogo do mês iniciado",
    "cycle.finished": "Jogo do mês concluído", achievement: "Conquista desbloqueada", mission: "Missão concluída",
    challenge: "Desafio", level: "Nível novo", list: "Lista compartilhada", meeting: "Presença confirmada", recommendation: "Recomendação de jogo",
    "meeting.confirmed": "Comunicado oficial do encontro", "meeting.plan": "Planejamento do encontro",
  };
  const activityReference = p.activityRef?.split(":").at(-1);
  const activityDestination = p.activityKind === "cycle.winner" ? "#/jogos/votacoes" : ["meeting", "meeting.confirmed", "meeting.plan", "final.score"].includes(p.activityKind ?? "") && p.meeting ? "#/encontro/" + p.meeting
    : p.activityKind === "list" && activityReference ? "#/listas/" + activityReference
        : p.activityKind === "cycle.played" || p.activityKind === "cycle.finished" ? "#/ciclo/" + activityReference
          : ["catalog.playing", "catalog.finished", "recommendation"].includes(p.activityKind ?? "")
            ? "#/jogo/" + (p.externalGameId != null ? "igdb-" + p.externalGameId : p.game)
            : ["achievement", "mission", "level"].includes(p.activityKind ?? "") ? "#/perfil/" + p.author + "/jornada" : undefined;
  const winnerMonth = p.activityKind === "cycle.winner" && activityReference && /^\d{4}-(0[1-9]|1[0-2])$/.test(activityReference)
    ? new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(activityReference + "-01T00:00:00Z")) : null;
  const content = (
    <>
      <p className="post-body">{winnerMonth ? "Escolha de " + winnerMonth + "." : p.body}</p>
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
      {p.images.length > 0 && <Gallery key={p.images.join(",")} priority={priority} images={p.images} onLike={() => { if (!liked) void like(); }} />}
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
          : <Icon name={p.activityKind === "mission" || p.activityKind === "cycle.finished" || p.activityKind === "catalog.finished" ? "check" : p.activityKind === "challenge" ? "shield" : p.activityKind === "level" || p.activityKind === "cycle.winner" ? "trophy" : p.activityKind === "meeting" ? "calendar" : "game"} />}</span>
        <span>{activityDestination ? <a href={activityDestination}><strong>{activityLabels[p.activityKind] ?? "Atividade do clube"}</strong>{p.activityTitle && <small>{p.activityTitle}</small>}</a>
          : <><strong>{activityLabels[p.activityKind] ?? "Atividade do clube"}</strong>{p.activityTitle && <small>{p.activityTitle}</small>}</>}</span>
      </div>}
      <header className="row">
        <a href={"#/perfil/" + p.author} className="row author">
          <Avatar person={person} />
          <span>
            <strong className="member-display-name">{person?.name ?? "Integrante"}</strong>
            <small>
              <time dateTime={new Date(p.created * 1000).toISOString()} aria-label={date(p.created)} title={date(p.created)}>
                {relativeDate(p.created)}
              </time>
              {p.gameTitle && " · " + p.gameTitle}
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
                    patchFeedViews(member.id, p.id, { pinned: p.pinned ? 0 : 1 });
                    onChange(p.id, { pinned: p.pinned ? 0 : 1 });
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
        <details className="spoiler" onToggle={(event) => setSpoilerOpen(event.currentTarget.open)}>
          <summary>
            <Icon name="shield" /> Esta publicação contém spoilers{" "}
            <span>Toque para revelar</span>
          </summary>
          {spoilerOpen && content}
        </details>
      ) : (
        content
      )}
      {p.mentions.length > 0 && (
        <p className="muted">
          {p.mentions.map((id) => (
            <a key={id} href={"#/perfil/" + id}>
              @
              {p.mentionDetails?.find((person) => person.id === id)?.name ??
                "integrante"}{" "}
            </a>
          ))}
        </p>
      )}
      <footer className="post-footer">
        <button
          className="text-button post-like"
          aria-busy={busy} disabled={busy}
          onClick={like}
          aria-label={count + " Curtidas"}
          aria-pressed={liked === true}
        >
          <span key={likePulse} className={`post-action-icon${likePulse ? " post-action-pulse" : ""}`} aria-hidden="true"><Icon name="heart" /></span> {count} <span>Curtidas</span>
        </button>
        <button
          className="text-button"
          ref={commentTrigger}
          onClick={event => { event.currentTarget.focus({ preventScroll: true }); if (comments) closeComments(event.currentTarget); else setComments(true); }}
          aria-label={p.comments + " Comentários"}
          aria-expanded={comments}
        >
          <Icon name="comment" /> {p.comments} <span>Comentários</span>
        </button>
        <button className="text-button post-save"
          aria-label={saved ? "Remover dos salvos" : "Salvar publicação"} title={saved ? "Remover dos salvos" : "Salvar publicação"}
          aria-pressed={saved} aria-busy={saveBusy} disabled={saveBusy} onClick={() => void toggleSaved()}>
          <span key={savePulse} className={`post-action-icon${savePulse ? " post-action-pulse" : ""}`} aria-hidden="true"><Icon name="bookmark" /></span> <span>{saved ? "Salvo" : "Salvar"}</span>
        </button>
        <button
          className="icon-button share-action" disabled={sharing} aria-busy={sharing}
          aria-label="Compartilhar publicação"
          onClick={async () => {
            setSharing(true);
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
            } finally { setSharing(false); }
          }}
        >
          <Icon name="share" />
        </button>
      </footer>
      <ErrorBox error={error} />
      {comments && <><button type="button" className="comments-backdrop" aria-label="Fechar comentários" onClick={event => closeComments(event.currentTarget)} /><Comments postId={p.id} focusComment={focusComment} onClose={finishComments} onCommentCount={(comments) => { patchFeedViews(member.id, p.id, { comments }); onChange(p.id, { comments }); }} /></>}
      {edit && (
        <Modal title={p.isReview ? "Editar resenha" : "Editar publicação"} close={() => setEdit(false)}>
          <ActionForm
            done={async () => {
              setEdit(false);
              const updated = await api<FeedPost>("/posts/" + p.id);
              patchFeedViews(member.id, p.id, updated);
              onChange(p.id, updated);
              if (p.externalGameId != null) invalidateQueries("/catalog/games/" + p.externalGameId);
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
              onDelete(p.id);
              notify(p.isReview ? "Resenha excluída" : "Publicação excluída");
            }}
            submit={() => p.isReview ? api("/catalog/reviews/" + p.id, "DELETE") : api("/posts/" + p.id, "DELETE")}
          />
        </Modal>
      )}
    </article>
  );
});
type FeedUpdate = { reset: boolean; revision: number; posts: FeedPost[]; deleted: number[]; authors?: ({ id: string } & Pick<FeedPost, "authorName" | "authorNickname" | "authorAvatar">)[]; hasMore?: boolean; next?: string | null };
const sortPosts = (posts: FeedPost[]) => [...new Map(availableFeedPosts(posts).map((post) => [post.id, post])).values()]
  .sort(visually);
const newerThan = (a: FeedPost, b?: FeedPost) => !b || a.created > b.created || a.created === b.created && a.id > b.id;
const feedPageUrl = (filter: string, cursor?: string) => {
  const params = new URLSearchParams(filter);
  params.set("limit", "10");
  if (cursor) params.set("cursor", cursor);
  return "/posts?" + params.toString();
};
const authorizationFailed = membershipLost;

const feedFailure = (failure: unknown) => failure instanceof ApiError && failure.status === 429
  ? failure.message : "Não foi possível carregar as publicações";

interface FeedProps {
  emptyMessage?: string; onEmptyAction?: () => void; grid?: boolean; active?: boolean; filter?: string; focus?: number; focusComment?: number; onReady?: () => void; onStarted?: () => void;
}
export function Feed(props: FeedProps) {
  if (performanceEnabled) useDiagnosticLifecycle("feed");
  const { member } = useSession();
  const normalizedFilter = new URLSearchParams(props.filter).toString();
  return <FeedView key={member.id + ":" + normalizedFilter} {...props} filter={normalizedFilter} memberId={member.id} />;
}
function FeedView({ emptyMessage, onEmptyAction, grid = false, active = true, filter: normalizedFilter = "", focus, focusComment, onReady, onStarted, memberId }: FeedProps & { memberId: string }) {
  const [opened, setOpened] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [refreshState, setRefreshState] = useState<"idle" | "refreshing" | "complete" | "failed">("idle");
  const manual = useRef(false);
  const initializing = useRef(false);
  const refreshRegion = useRef<HTMLDivElement>(null);
  const refreshAction = useRef<() => void>(() => {});
  const globalFeed = !normalizedFilter;
  const [snapshot] = useState(() => currentFeed(memberId, normalizedFilter));
  const [items, setItems] = useState<FeedPost[]>(snapshot?.items ?? []), [newPosts, setNewPosts] = useState<FeedPost[]>([]),
    [target, setTarget] = useState<FeedPost>(), [next, setNext] = useState<string | null>(snapshot?.next ?? null),
    [revision, setRevision] = useState(snapshot?.revision ?? 0), [ready, setReady] = useState(!!snapshot),
    [loading, setLoading] = useState(!snapshot), [loadingMore, setLoadingMore] = useState(false), [error, setError] = useState("");
  const itemsRef = useRef(items), nextRef = useRef(next), revisionRef = useRef(revision), pendingRef = useRef(false),
    loadMoreRef = useRef<() => void>(() => {}), sentinel = useRef<HTMLDivElement>(null),
    readyRef = useRef(false), callbackRef = useRef(onReady), startedRef = useRef(onStarted), activeController = useRef<AbortController | null>(null);
  itemsRef.current = items; nextRef.current = next; revisionRef.current = revision; callbackRef.current = onReady; startedRef.current = onStarted;
  useEffect(() => { if (globalFeed && active && items.length) usefulFeedReady(); }, [globalFeed, active, items.length]);
  useEffect(() => { prefetch.claim("feed:" + normalizedFilter); }, [normalizedFilter]);
  const signalReady = useCallback(() => {
    setReady(true); setLoading(false);
    if (!readyRef.current) { readyRef.current = true; callbackRef.current?.(); }
  }, []);
  useLayoutEffect(() => {
    pendingRef.current = false; setLoadingMore(false);
    const prune = (rows: FeedPost[]) => { const next = availableFeedPosts(rows); return next.length === rows.length ? rows : next; };
    setItems(prune); setNewPosts(prune);
    setTarget(post => post && !availableFeedPosts([post]).length ? undefined : post);
  }, [memberId, normalizedFilter]);
  const clearForUnauthorized = useCallback(async () => {
    await clearFeedCache(memberId);
    setItems([]); setNewPosts([]); setTarget(undefined); setNext(null); setRevision(0); setReady(false); setLoading(false);
    setError("Sua sessão ou autorização do clube expirou. Atualize a página para confirmar o acesso.");
  }, [memberId]);
  const updatePost = useCallback((id: number, patch: Partial<FeedPost>) => {
    setItems((current) => current.map((post) => post.id === id ? { ...post, ...patch } : post));
    setNewPosts((current) => current.map((post) => post.id === id ? { ...post, ...patch } : post));
    setTarget((post) => post?.id === id ? { ...post, ...patch } : post);
  }, []);
  useEffect(() => subscribePostState((account, id, patch) => {
    if (account !== memberId) return;
    if (patch.authorOnly) {
      const { authorOnly, ...fields } = patch;
      const update = (rows: FeedPost[]) => rows.map(post => applyFeedAuthor(post, authorOnly, fields));
      setItems(update); setNewPosts(update); setTarget(post => post && applyFeedAuthor(post, authorOnly, fields));
    } else if (patch.deleted) {
      setItems(current => current.filter(post => post.id !== id));
      setNewPosts(current => current.filter(post => post.id !== id));
      setTarget(post => post?.id === id ? undefined : post); setOpened(opened => opened === id ? null : opened);
    } else if (patch.savedByMe !== undefined && new URLSearchParams(normalizedFilter).has("saved")) {
      const remembered = currentFeed(memberId, normalizedFilter);
      if (remembered) setItems(remembered.items);
      if (remembered?.syncedAt === 0) setAttempt(value => value + 1);
    } else {
      updatePost(id, patch);
    }
  }), [memberId, normalizedFilter, updatePost]);
  const removePost = useCallback((id: number) => {
    setItems((current) => current.filter((post) => post.id !== id));
    setNewPosts((current) => current.filter((post) => post.id !== id));
    setTarget((post) => post?.id === id ? undefined : post);
  }, []);
  const applyUpdate = useCallback((incoming: FeedUpdate, fence: number) => {
    const update = { ...incoming, posts: mergeFeedPosts(incoming.posts, fence) };
    for (const { id, ...fields } of update.authors ?? []) patchFeedAuthor(memberId, id, fields);
    patchFeedBatch(memberId, update.posts, update.deleted);
    if (update.reset) {
      clearFilteredFeedViews(memberId);
      revisionRef.current = update.revision;
      const accepted = acceptFeedPage(memberId, normalizedFilter, { items: update.posts, next: update.next ?? null, revision: update.revision }, fence);
      itemsRef.current = accepted.items; nextRef.current = accepted.next;
      setItems(accepted.items); setNewPosts([]); setNext(accepted.next);
      setRevision(update.revision); return;
    }
    if (!update.posts.length && !update.deleted.length && !update.authors?.length) {
      revisionRef.current = update.revision; setRevision(update.revision); return;
    }
    const deleted = new Set(update.deleted);
    const current = itemsRef.current.map(post => (update.authors ?? []).reduce((row, { id, ...fields }) => applyFeedAuthor(row, id, fields), post)), currentIds = new Set(current.map((post) => post.id));
    const changed = new Map(update.posts.map((post) => [post.id, post]));
    const updatedCurrent = current.map((post) => changed.get(post.id) ?? post).filter((post) => !deleted.has(post.id));
    const newestLoaded = newestFeedPost(current);
    const additions = update.posts.filter((post) => !currentIds.has(post.id) && newerThan(post, newestLoaded));
    const atTop = manual.current || window.scrollY < 120;
    itemsRef.current = sortPosts([...updatedCurrent, ...(atTop ? additions : [])]);
    setItems(itemsRef.current);
    setNewPosts((existing) => {
      const pending = existing.filter((post) => !deleted.has(post.id) && !(atTop && changed.has(post.id)))
        .map((post) => changed.get(post.id) ?? post);
      return sortPosts(atTop ? pending : [...pending, ...additions]);
    });
    revisionRef.current = update.revision;
    setRevision(update.revision);
  }, [memberId, normalizedFilter]);

  useEffect(() => {
    activeController.current?.abort();
    const controller = new AbortController(); activeController.current = controller;
    let active = true;
    const remembered = currentFeed(memberId, normalizedFilter) ?? (readyRef.current ? undefined : snapshot);
    if (remembered) {
      if (performanceEnabled) diagnostic("feed:memory-hit");
      if (readyRef.current && remembered.items !== itemsRef.current) {
        setItems(sortPosts(remembered.items)); setNext(remembered.next); setRevision(remembered.revision);
      }
      signalReady();
      if (!attempt && Date.now() - (remembered.syncedAt ?? 0) < 60000) { startedRef.current?.(); return () => controller.abort(); }
    }
    initializing.current = true;
    const initial = new AbortController();
    const signal = AbortSignal.any([controller.signal, initial.signal]);
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; initial.abort(); }, 15000);
    const setSnapshot = (cached: CachedFeed) => {
      itemsRef.current = cached.items; nextRef.current = cached.next; revisionRef.current = cached.revision;
      setItems(itemsRef.current); setNext(cached.next); setRevision(cached.revision); signalReady();
    };
    void (async () => {
      try {
        // Give local storage a short head start. Slow or blocked storage never blocks the network.
        let disk: CachedFeed | undefined;
        let received = false;
        const reading = readFeedCache(memberId, normalizedFilter).then(cached => {
          if (performanceEnabled) diagnostic(cached ? "feed:disk-hit" : "feed:miss");
          disk = cached;
          if (active && !received && !remembered && cached) {
            rememberFeed(memberId, normalizedFilter, cached);
            setSnapshot(cached);
          }
          return cached;
        });
        const cached = remembered ?? await Promise.race([reading, new Promise<undefined>(resolve => setTimeout(resolve, globalFeed && hasStoredGlobalFeed(memberId) ? 250 : 35))]);
        if (!active || signal.aborted) return;
        startedRef.current?.();
        const fence = feedFence();
        // A warm global feed is validated by the existing revision protocol, including deletions.
        if (globalFeed && cached?.revision && cached.validationVersion === 1) {
          const update = await api<FeedUpdate>("/posts/updates?since=" + revisionRef.current, "GET", undefined, signal);
          if (!active || signal.aborted) return;
          const newest = newestFeedPost(itemsRef.current);
          applyUpdate(update, fence);
          const additions = update.reset ? [] : mergeFeedPosts(update.posts, fence).filter(post => newerThan(post, newest));
          rememberFeed(memberId, normalizedFilter, { items: sortPosts([...itemsRef.current, ...additions]), next: nextRef.current,
            revision: revisionRef.current }, update.hasMore ? 0 : Date.now());
          received = true;
          const live = currentFeed(memberId, normalizedFilter);
          if (live) void writeFeedCache(memberId, normalizedFilter, live);
        } else {
          const page = await api<Page>(feedPageUrl(normalizedFilter), "GET", undefined, signal);
          if (!active || signal.aborted) return;
          if (!Array.isArray(page?.items) || !Number.isFinite(page.revision)) throw Error();
          received = true;
          const previous = currentFeed(memberId, normalizedFilter) ?? disk;
          const retained = previous && previous.revision === page.revision && !new URLSearchParams(normalizedFilter).has("saved");
          const merged = retained ? { ...page, items: sortPosts([...previous.items, ...page.items]), next: previous.next } : page;
          const accepted = acceptFeedPage(memberId, normalizedFilter, merged, fence);
          setSnapshot(accepted);
          void writeFeedCache(memberId, normalizedFilter, accepted);
        }
        setError(""); signalReady();
      } catch (failure) {
        if (!active || (!timedOut && (failure as Error).name === "AbortError")) return;
        startedRef.current?.();
        if (authorizationFailed(failure)) { await clearForUnauthorized(); return; }
        setLoading(false); setError(timedOut ? "O feed demorou para responder." : feedFailure(failure));
        callbackRef.current?.();
      } finally { clearTimeout(timeout); if (active) initializing.current = false; }
    })();
    return () => { active = false; clearTimeout(timeout); controller.abort(); initializing.current = false; };
  }, [memberId, normalizedFilter, globalFeed, clearForUnauthorized, signalReady, snapshot, attempt, applyUpdate]);

  const lastSync = useRef(Date.now());
  const sync = useCallback(async (signal: AbortSignal) => {
    if (!globalFeed || !readyRef.current || document.hidden || initializing.current) return;
    let more = true;
    for (let page = 0; page < 2 && more && !signal.aborted && !document.hidden; page++) {
      if (!navigator.onLine) throw Error();
      const fence = feedFence();
      const response = await api<FeedUpdate>("/posts/updates?since=" + revisionRef.current, "GET", undefined, signal);
      if (signal.aborted) return;
      applyUpdate(response, fence); more = Boolean(response.hasMore);
      const remembered = currentFeed(memberId, normalizedFilter);
      if (remembered) rememberFeed(memberId, normalizedFilter, { ...remembered,
        items: sortPosts([...itemsRef.current, ...mergeFeedPosts(response.posts, fence).filter(post => newerThan(post, newestFeedPost(remembered.items)))]),
        next: nextRef.current, revision: response.revision }, response.hasMore ? undefined : Date.now());
      const live = currentFeed(memberId, normalizedFilter);
      if (live) void writeFeedCache(memberId, normalizedFilter, live);
    }
  }, [applyUpdate, globalFeed, memberId, normalizedFilter]);
  useEffect(() => {
    if (!ready || !globalFeed || !active) return;
    const controller = new AbortController();
    let running: Promise<void> | undefined;
    const run = () => {
      if (!running) running = sync(controller.signal).then(() => { lastSync.current = Date.now(); })
        .catch(async failure => {
          if (authorizationFailed(failure)) await clearForUnauthorized();
          throw failure;
        }).finally(() => { running = undefined; });
      return running;
    };
    const refresh = async () => {
      if (manual.current) return;
      if (!navigator.onLine) return setRefreshState("failed");
      manual.current = true;
      setRefreshState("refreshing");
      try {
        await run();
        if (controller.signal.aborted) return;
        setRefreshState("complete");
        setError("");
      } catch {
        if (!controller.signal.aborted) setRefreshState("failed");
      } finally { manual.current = false; }
    };
    refreshAction.current = refresh;
    const main = refreshRegion.current?.closest("main");
    let start: {x: number; y: number} | undefined;
    let armed = false;
    const cancel = () => {
      refreshRegion.current?.style.removeProperty("--pull");
      start = undefined; armed = false;
    };
    const begin = (e: TouchEvent) => {
      cancel();
      if (manual.current || window.scrollY > 0 || e.touches.length !== 1 || document.querySelector("dialog[open]") ||
        (e.target instanceof Element && e.target.closest("input, textarea, select, .comments, .post-carousel, dialog"))) return;
      start = {x: e.touches[0].clientX, y: e.touches[0].clientY};
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      if (e.touches.length !== 1) return cancel();
      const dx = e.touches[0].clientX - start.x, dy = e.touches[0].clientY - start.y;
      if (dy < 0 || (Math.abs(dx) > 6 && Math.abs(dx) >= dy)) return cancel();
      refreshRegion.current?.style.setProperty("--pull", String(Math.min(1, dy / 72)));
      if (dy < 6) { armed = false; return; }
      if (e.cancelable) e.preventDefault();
      armed = dy >= 72;
    };
    const end = (event: TouchEvent) => {
      const point = event.changedTouches[0];
      const accepted = armed && start && point && !event.touches.length &&
        point.clientY - start.y >= 72 && point.clientY - start.y > Math.abs(point.clientX - start.x);
      cancel();
      if (accepted) void refresh();
    };
    main?.addEventListener("touchstart", begin, { passive: true });
    main?.addEventListener("touchmove", move, { passive: false });
    main?.addEventListener("touchend", end);
    main?.addEventListener("touchcancel", cancel);
    const stop = watchForeground(run, 60_000, "feed:" + memberId);
    if (Date.now() - lastSync.current > 45000) void run().catch(() => {});
    return () => {
      cancel(); stop(); controller.abort(); setRefreshState("idle");
      main?.removeEventListener("touchstart", begin);
      main?.removeEventListener("touchmove", move);
      main?.removeEventListener("touchend", end);
      main?.removeEventListener("touchcancel", cancel);
    };
  }, [ready, globalFeed, sync, clearForUnauthorized, snapshot, active]);

  useEffect(() => subscribeFeedCache((account, view) => {
    if (account !== memberId) return;
    if (view === "__cleared__") return;
    if (view === "__filters_cleared__" && normalizedFilter) {
      setItems([]); setNewPosts([]); setTarget(undefined); setNext(null); setOpened(null);
      setLoading(true); setAttempt(value => value + 1);
      return;
    }
    if (view !== normalizedFilter) return;
    const live = currentFeed(memberId, normalizedFilter);
    if (live) { setItems(sortPosts(live.items)); setNext(live.next); setRevision(live.revision); return; }
    void readFeedCache(memberId, normalizedFilter).then((cached) => {
      if (!cached || cached.revision < revisionRef.current || initializing.current) return;
      rememberFeed(memberId, normalizedFilter, cached);
      setItems(sortPosts(cached.items)); setNext(cached.next); setRevision(cached.revision);
    });
  }), [memberId, normalizedFilter]);

  useEffect(() => {
    if (refreshState !== "complete" && refreshState !== "failed") return;
    const timer = window.setTimeout(() => setRefreshState("idle"), refreshState === "failed" ? 2500 : 700);
    return () => clearTimeout(timer);
  }, [refreshState]);
  useEffect(() => {
    if (refreshState === "complete" && newPosts.length) {
      setItems(current => sortPosts([...newPosts, ...current]));
      setNewPosts([]);
    }
  }, [refreshState, newPosts]);

  const focusInTimeline = !!focus && items.some((post) => post.id === focus);
  useEffect(() => {
    if (!focus || !ready) { setTarget(undefined); return; }
    if (focusInTimeline || target?.id === focus) {
      if (focusInTimeline && target) setTarget(undefined);
      const frame = requestAnimationFrame(() => document.getElementById("post-" + focus)?.scrollIntoView());
      return () => cancelAnimationFrame(frame);
    }
    setTarget(undefined);
    let active = true;
    void api<FeedPost>("/posts/" + focus).then((post) => {
      if (active) { setTarget(post); setError(""); }
    }).catch(async (failure) => {
      if (!active) return;
      if (authorizationFailed(failure)) await clearForUnauthorized();
      else setError(failure instanceof ApiError && failure.status === 404 ? "Esta publicação foi removida ou está indisponível." : (failure as Error).message);
    });
    return () => { active = false; };
  }, [focus, ready, focusInTimeline, target?.id === focus, clearForUnauthorized]);

  const loadMore = useCallback(async () => {
    const cursor = nextRef.current, owner = activeController.current, signal = owner?.signal;
    if (!cursor || !owner || signal?.aborted || pendingRef.current || initializing.current) return;
    pendingRef.current = true; setLoadingMore(true); setError("");
    try {
      const fence = feedFence();
      const page = await api<Page>(feedPageUrl(normalizedFilter, cursor), "GET", undefined, AbortSignal.any([owner.signal, AbortSignal.timeout(15000)]));
      if (signal?.aborted || nextRef.current !== cursor) return;
      const accepted = sortPosts([...mergeFeedPosts(page.items, fence), ...itemsRef.current]);
      rememberFeed(memberId, normalizedFilter, { items: accepted, next: page.next, revision: revisionRef.current });
      setItems(accepted);
      setNext(page.next);
      void writeFeedCache(memberId, normalizedFilter, { items: accepted, next: page.next, revision: revisionRef.current });
      return page.items.find((post) => !itemsRef.current.some((loaded) => loaded.id === post.id))?.id;
    } catch (failure) {
      if (signal?.aborted) return;
      if (authorizationFailed(failure)) await clearForUnauthorized(); else setError((failure as Error).message);
    } finally { if (activeController.current === owner) { pendingRef.current = false; setLoadingMore(false); } }
  }, [memberId, normalizedFilter, clearForUnauthorized]);
  loadMoreRef.current = () => { void loadMore(); };
  useEffect(() => {
    const node = sentinel.current;
    if (!active || grid || !node || typeof IntersectionObserver !== "function") return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) loadMoreRef.current(); }, { rootMargin: "500px 0px" });
    observer.observe(node); return () => observer.disconnect();
  }, [ready, active, grid]);

  const posts = items, hasVisiblePosts = posts.length > 0;
  const firstPhoto = posts.find(post => !post.spoiler && post.images.length)?.id;
  useEffect(() => {
    if (!active || grid || typeof IntersectionObserver !== "function") return;
    const root = sentinel.current?.closest("main");
    const cards = root?.querySelectorAll<HTMLElement>("article.post") ?? [];
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const card = entry.target as HTMLElement;
        if (entry.isIntersecting) { card.removeAttribute("data-offscreen"); continue; }
        if (entry.boundingClientRect.height > 0 && card.dataset.offscreen !== "true") {
          card.style.setProperty("--post-height", entry.boundingClientRect.height + "px");
          card.dataset.offscreen = "true";
        }
      }
    }, { rootMargin: "1000px 0px" });
    for (const card of cards) observer.observe(card);
    return () => observer.disconnect();
  }, [active, grid, posts.length]);
  return <>
    {globalFeed && ready && <div className="feed-refresh" ref={refreshRegion}>
      <span className="pull-indicator" data-state={refreshState} aria-hidden={refreshState === "idle"}
        role={refreshState === "failed" ? "alert" : "img"}
        aria-live="polite" aria-label={refreshState === "failed" ? "Não foi possível atualizar o feed. Verifique a conexão." :
          refreshState === "complete" ? "Feed atualizado" : "Atualizando feed"} />
      <button className="refresh-access" onClick={() => refreshAction.current()}
        disabled={refreshState === "refreshing"}>Atualizar feed</button>
    </div>}
    <ErrorBox error={error} retry={!ready ? () => { setError(""); setLoading(true); setAttempt((value) => value + 1); } : undefined} />
    {loading && !ready && <div className="feed-skeletons" role="status" aria-label="Carregando publicações">
      {[0, 1].map((index) => <article className="feed-skeleton" key={index}><div className="feed-skeleton-author"><span className="skeleton-block avatar" /><span className="feed-skeleton-lines"><i /><i /></span></div><i className="feed-skeleton-line" /><i className="feed-skeleton-line short" />{index === 0 && <span className="feed-skeleton-media" />}<div className="feed-skeleton-footer"><i /><i /></div></article>)}
    </div>}
    {target && target.id === focus && !focusInTimeline && <section className="focused-post" aria-label="Publicação solicitada"><p className="muted small">Publicação aberta por link</p><PostCard key={target.id} post={target} focusComment={focusComment} onChange={updatePost} onDelete={removePost} /></section>}
    {ready && !loading && !hasVisiblePosts && !target && <Empty icon="comment"
      action={onEmptyAction && <button type="button" className="primary" onClick={onEmptyAction}>Criar publicação</button>}>
      {emptyMessage ?? "Ainda não há publicações."}
    </Empty>}
    {newPosts.length > 0 && <button className="new-posts-indicator" type="button" onClick={() => {
      setItems((current) => sortPosts([...newPosts, ...current])); setNewPosts([]); window.scrollTo({ top: 0, behavior: scrollMotion() });
    }}>{newPosts.length} {newPosts.length === 1 ? "nova publicação" : "novas publicações"}</button>}
    {grid ? <div className="profile-post-grid">{posts.map((post) => <button className="profile-post-tile" key={post.id}
      aria-label={post.spoiler ? "Abrir publicação com spoiler" : "Abrir publicação de " + post.authorName} onClick={() => setOpened(post.id)}>
      {post.spoiler ? <span><Icon name="shield" />Spoiler</span> : post.images.length ? <ProfileThumbnail key={post.images[0]} id={post.images[0]} /> : <span className="profile-text-tile"><Icon name="comment" /><span>Publicação de texto</span></span>}
      {post.images.length > 1 && <span className="profile-gallery-count" aria-label={post.images.length + " fotografias"}>▣ {post.images.length}</span>}
    </button>)}</div> : posts.map((post) => <PostCard priority={post.id === firstPhoto} key={post.id} post={post} focusComment={post.id === focus ? focusComment : undefined} onChange={updatePost} onDelete={removePost} />)}
    {opened !== null && posts.some((post) => post.id === opened) && <Modal title="Publicação" className="profile-post-dialog" close={() => setOpened(null)}>
      <div className="row between"><button className="secondary" disabled={posts[0]?.id === opened} onClick={() => setOpened(posts[posts.findIndex((post) => post.id === opened) - 1].id)}>Publicação anterior</button>
      <button className="secondary" disabled={loadingMore || (posts.at(-1)?.id === opened && !next)} onClick={async () => {
        const post = posts[posts.findIndex((item) => item.id === opened) + 1];
        if (post) setOpened(post.id);
        else {
          const nextId = await loadMore();
          if (nextId !== undefined) setOpened((current) => current === opened ? nextId : current);
        }
      }}>Próxima publicação</button></div>
      <PostCard key={opened} post={posts.find((post) => post.id === opened)!} onChange={updatePost} onDelete={(id) => { removePost(id); setOpened(null); }} />
    </Modal>}
    <div ref={sentinel} aria-hidden="true" />
    {next && <button className="secondary wide" disabled={loadingMore} onClick={() => void loadMore()}>{loadingMore ? "Carregando…" : "Mais conversas do clube"}</button>}
    {loadingMore && <p className="muted small" role="status">Carregando conversas…</p>}
  </>;
}
