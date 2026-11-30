import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { FeedPost } from "../shared/contracts";
import { api, ApiError, date, relativeDate, imageUrl, invalidateQueries, useQuery } from "./api";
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
import type { Person } from "./api";
import { ReactionPicker } from "./reaction-picker";
import type { ReactionKind } from "../shared/social";
import { AchievementSprite } from "./achievement-icon";
import { clearFeedCache, readFeedCache, subscribeFeedCache, writeFeedCache, type CachedFeed } from "./feed-cache";
import { announceFeedPost } from "./feed-events";
type Page = { items: FeedPost[]; next: string | null; revision: number };
interface Comment {
  id: number;
  author: string;
  authorName?: string;
  authorNickname?: string | null;
  authorAvatar?: number | null;
  authorCharacter?: string | null;
  body: string;
  created: number;
  parent: number | null;
  myReaction: ReactionKind | null;
  reactionCounts: Record<string, number>;
  reactionMembers: { kind: string; name: string; member: string }[];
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
function Comments({ postId, focusComment, onClose, onCommentCount }: { postId: number; focusComment?: number; onClose: () => void; onCommentCount: (count: number) => void }) {
  const { people: clubPeople, member, version } = useClub();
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
  const query = useQuery<Comment[]>("/posts/" + postId + "/comments", version),
    directory = useQuery<Person[]>(mentionSearch !== null && !clubPeople.length ? "/members" : null, version),
    people = clubPeople.length ? clubPeople : directory.data ?? [];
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
    <Avatar person={{ id: comment.author, name: comment.authorName ?? "Integrante", nickname: comment.authorNickname ?? null,
      profile: "{}", avatar: comment.authorAvatar ?? null, cover: null, character: comment.authorCharacter ?? null }} still />
    <div>
      <strong>{comment.authorName ?? "Integrante"}</strong>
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
            invalidateQueries("/posts/" + postId + "/comments");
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
    {replyTo && <p className="muted replying-to">Respondendo a {replyTo.authorName ?? "um integrante"} <button className="text-button" type="button" onClick={() => setReplyTo(null)}>Cancelar</button></p>}
    <ActionForm label={replyTo ? "Responder" : "Comentar"} done={() => { invalidateQueries("/posts/" + postId + "/comments"); setCommentText(""); setMentionIds([]); setMentionSearch(null); setReplyTo(null); }} submit={async (data) => {
      const result = await api<{ comments: number }>("/posts/" + postId + "/comments", "POST", { body: data.get("body"), parent: replyTo?.id ?? null, mentions: mentionIds });
      onCommentCount(result.comments);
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
    {edit && <Modal title="Editar comentário" close={() => setEdit(null)}><ActionForm done={() => { setEdit(null); invalidateQueries("/posts/" + postId + "/comments"); }} submit={(data) => api("/comments/" + edit.id, "PATCH", { body: data.get("body") })}>
      <TextArea label="Comentário" name="body" required defaultValue={edit.body} />
    </ActionForm></Modal>}
    {remove && <Modal title="Excluir comentário?" close={() => setRemove(null)}><p>O comentário e suas respostas serão removidos da conversa.</p><ActionForm label="Excluir comentário" done={() => { setRemove(null); invalidateQueries("/posts/" + postId + "/comments"); }} submit={async () => {
      const result = await api<{ comments: number }>("/comments/" + remove.id, "DELETE"); onCommentCount(result.comments);
    }} /></Modal>}
  </div>;
}
const PostCard = memo(function PostCard({ post: p, focusComment, onChange, onDelete }: { post: FeedPost; focusComment?: number; onChange: (id: number, patch: Partial<FeedPost>) => void; onDelete: (id: number) => void }) {
  const { member, notify } = useClub();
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
  const person: Person = { id: p.author, name: p.authorName ?? "Integrante", nickname: p.authorNickname ?? null,
    profile: "{}", avatar: p.authorAvatar ?? null, cover: null, character: p.authorCharacter ?? null };
  async function like() {
    if (busy) return;
    setBusy(true);
    setError("");
    setOptimistic({ liked: !liked, count: count + (liked ? -1 : 1) });
    try {
      const result = await api<{ likes: number; likedByMe: boolean; myReaction: ReactionKind | null; reactionCounts: Record<string, number> }>("/posts/" + p.id + "/like", liked ? "DELETE" : "PUT");
      setOptimistic({ liked: result.likedByMe, count: result.likes });
      setCustomReaction(null);
      onChange(p.id, result);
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
      const result = reaction
        ? await api<{ likedByMe: boolean; likes: number; reactionCounts: Record<string, number>; reaction: ReactionKind }>("/posts/" + p.id + "/reaction", "PUT", { reaction })
        : await api<{ likedByMe: boolean; likes: number; reactionCounts: Record<string, number>; reaction: null }>("/posts/" + p.id + "/reaction", "DELETE");
      onChange(p.id, { ...result, myReaction: result.reaction });
    } catch (failure) { setCustomReaction(previous); setError((failure as Error).message); }
    finally { setReactionBusy(false); }
  }
  async function toggleSaved() {
    if (saveBusy) return;
    const previous = saved; setSaved(!saved); setSaveBusy(true); setError("");
    try {
      const result = await api<{ saved: boolean }>("/posts/" + p.id + "/save", saved ? "DELETE" : "PUT");
      onChange(p.id, { savedByMe: result.saved });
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
          <Avatar person={person} still />
          <span>
            <strong>{person?.name ?? "Integrante"}</strong>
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
              {p.mentionDetails?.find((person) => person.id === id)?.name ??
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
        <ReactionPicker selected={customReaction} counts={reactionCounts} disabled={reactionBusy}
          loadMembers={() => api<{ kind: string; name: string }[]>("/posts/" + p.id + "/reactions")}
          onSelect={(reaction) => void react(reaction)} />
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
      {comments && <><button type="button" className="comments-backdrop" aria-label="Fechar comentários" onClick={() => setComments(false)} /><Comments postId={p.id} focusComment={focusComment} onClose={() => setComments(false)} onCommentCount={(comments) => onChange(p.id, { comments })} /></>}
      {edit && (
        <Modal title={p.isReview ? "Editar resenha" : "Editar publicação"} close={() => setEdit(false)}>
          <ActionForm
            done={async () => {
              setEdit(false);
              const updated = await api<FeedPost>("/posts/" + p.id);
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
type FeedUpdate = { reset: boolean; revision: number; posts: FeedPost[]; deleted: number[]; hasMore?: boolean; next?: string | null };
const sortPosts = (posts: FeedPost[]) => [...new Map(posts.map((post) => [post.id, post])).values()]
  .sort((a, b) => b.created - a.created || b.id - a.id);
const newerThan = (a: FeedPost, b?: FeedPost) => !b || a.created > b.created || a.created === b.created && a.id > b.id;
const feedPageUrl = (filter: string, cursor?: string) => {
  const params = new URLSearchParams(filter);
  params.set("limit", "10");
  if (cursor) params.set("cursor", cursor);
  return "/posts?" + params.toString();
};
const authorizationFailed = (failure: unknown) => failure instanceof ApiError && (failure.status === 401 || failure.status === 403);

export function Feed({ filter = "", focus, focusComment, onReady }: {
  filter?: string; focus?: number; focusComment?: number; onReady?: () => void;
}) {
  const { member } = useClub();
  const [items, setItems] = useState<FeedPost[]>([]), [newPosts, setNewPosts] = useState<FeedPost[]>([]),
    [target, setTarget] = useState<FeedPost>(), [next, setNext] = useState<string | null>(null),
    [revision, setRevision] = useState(0), [ready, setReady] = useState(false),
    [loading, setLoading] = useState(true), [loadingMore, setLoadingMore] = useState(false), [error, setError] = useState("");
  const itemsRef = useRef(items), nextRef = useRef(next), revisionRef = useRef(revision), pendingRef = useRef(false),
    loadMoreRef = useRef<() => void>(() => {}), sentinel = useRef<HTMLDivElement>(null),
    readyRef = useRef(false), callbackRef = useRef(onReady), activeController = useRef<AbortController | null>(null);
  itemsRef.current = items; nextRef.current = next; revisionRef.current = revision; callbackRef.current = onReady;
  const normalizedFilter = new URLSearchParams(filter).toString(), globalFeed = !normalizedFilter;
  const signalReady = useCallback(() => {
    setReady(true); setLoading(false);
    if (!readyRef.current) { readyRef.current = true; callbackRef.current?.(); }
  }, []);
  const clearForUnauthorized = useCallback(async () => {
    await clearFeedCache(member.id);
    setItems([]); setNewPosts([]); setTarget(undefined); setNext(null); setRevision(0); setReady(false); setLoading(false);
    setError("Sua sessão ou autorização do clube expirou. Atualize a página para confirmar o acesso.");
    window.dispatchEvent(new Event("clube-auth-invalid"));
  }, [member.id]);
  const updatePost = useCallback((id: number, patch: Partial<FeedPost>) => {
    setItems((current) => current.map((post) => post.id === id ? { ...post, ...patch } : post));
    setNewPosts((current) => current.map((post) => post.id === id ? { ...post, ...patch } : post));
    setTarget((post) => post?.id === id ? { ...post, ...patch } : post);
  }, []);
  const removePost = useCallback((id: number) => {
    setItems((current) => current.filter((post) => post.id !== id));
    setNewPosts((current) => current.filter((post) => post.id !== id));
    setTarget((post) => post?.id === id ? undefined : post);
  }, []);
  const applyUpdate = useCallback((update: FeedUpdate) => {
    if (update.reset) {
      revisionRef.current = update.revision;
      setItems(sortPosts(update.posts)); setNewPosts([]); setNext(update.next ?? null);
      setRevision(update.revision); return;
    }
    const current = itemsRef.current, currentIds = new Set(current.map((post) => post.id));
    const changed = new Map(update.posts.map((post) => [post.id, post]));
    const updatedCurrent = current.map((post) => changed.get(post.id) ?? post).filter((post) => !update.deleted.includes(post.id));
    const newestLoaded = current[0];
    const additions = update.posts.filter((post) => !currentIds.has(post.id) && newerThan(post, newestLoaded));
    setItems(sortPosts([...updatedCurrent, ...(window.scrollY < 120 ? additions : [])]));
    if (window.scrollY >= 120 && additions.length) setNewPosts((existing) => sortPosts([...existing, ...additions]));
    revisionRef.current = update.revision;
    setRevision(update.revision);
  }, []);

  useEffect(() => {
    activeController.current?.abort();
    const controller = new AbortController(); activeController.current = controller;
    let active = true;
    readyRef.current = false;
    setItems([]); setNewPosts([]); setTarget(undefined); setNext(null); setRevision(0);
    setReady(false); setLoading(true); setError("");
    void (async () => {
      const cached = await readFeedCache(member.id, normalizedFilter);
      if (!active) return;
      if (cached) {
        setItems(sortPosts(cached.items)); setNext(cached.next); setRevision(cached.revision); signalReady();
      }
      try {
        const page = await api<Page>(feedPageUrl(normalizedFilter), "GET", undefined, controller.signal);
        if (!active) return;
        const merged = sortPosts([...page.items, ...(cached?.items ?? [])]);
        setItems(merged); setNext(cached?.next ?? page.next); setRevision(page.revision); setError(""); signalReady();
      } catch (failure) {
        if (!active || (failure as Error).name === "AbortError") return;
        if (authorizationFailed(failure)) { await clearForUnauthorized(); return; }
        setLoading(false); setError((failure as Error).message);
        if (!cached) setItems([]);
      }
    })();
    return () => { active = false; controller.abort(); };
  }, [member.id, normalizedFilter, clearForUnauthorized, signalReady]);

  useEffect(() => {
    if (!ready) return;
    const value: CachedFeed = { items, next, revision };
    void writeFeedCache(member.id, normalizedFilter, value);
  }, [member.id, normalizedFilter, items, next, revision, ready]);

  const sync = useCallback(async () => {
    if (!globalFeed || !readyRef.current || document.hidden || !navigator.onLine) return;
    let more = true;
    while (more && !document.hidden && navigator.onLine) {
      const response = await api<FeedUpdate>("/posts/updates?since=" + revisionRef.current);
      applyUpdate(response); more = Boolean(response.hasMore);
    }
  }, [applyUpdate, globalFeed]);
  useEffect(() => {
    if (!ready || !globalFeed) return;
    let stopped = false, timer: number | undefined, failures = 0;
    const schedule = (immediate = false) => {
      if (timer !== undefined) clearTimeout(timer);
      if (document.hidden || !navigator.onLine) return;
      const delay = immediate ? 0 : Math.min(300000, 45000 * 2 ** failures) * (0.8 + Math.random() * 0.4);
      timer = window.setTimeout(run, delay);
    };
    const run = async () => {
      if (stopped || document.hidden || !navigator.onLine) return;
      try { await sync(); failures = 0; }
      catch (failure) {
        if (authorizationFailed(failure)) { await clearForUnauthorized(); return; }
        failures = Math.min(4, failures + 1);
      }
      if (!stopped) schedule();
    };
    const visibility = () => { if (!document.hidden) schedule(true); else if (timer !== undefined) clearTimeout(timer); };
    const online = () => schedule(true);
    const refresh = () => { void run(); };
    document.addEventListener("visibilitychange", visibility); window.addEventListener("online", online);
    window.addEventListener("pageshow", online); window.addEventListener("clube-feed-refresh", refresh);
    schedule();
    return () => { stopped = true; if (timer !== undefined) clearTimeout(timer); document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", online); window.removeEventListener("pageshow", online); window.removeEventListener("clube-feed-refresh", refresh); };
  }, [ready, globalFeed, sync, clearForUnauthorized]);

  useEffect(() => subscribeFeedCache((account, view) => {
    if (account !== member.id) return;
    if (view === "__cleared__") { setItems([]); setNewPosts([]); setReady(false); setError("A sessão foi encerrada."); return; }
    if (view !== normalizedFilter) return;
    void readFeedCache(member.id, normalizedFilter).then((cached) => {
      if (!cached || cached.revision <= revisionRef.current) return;
      setItems(sortPosts(cached.items)); setNext(cached.next); setRevision(cached.revision);
    });
  }), [member.id, normalizedFilter]);

  useEffect(() => {
    const announce = async (event: Event) => {
      const id = (event as CustomEvent<{ id?: number }>).detail?.id;
      if (!Number.isSafeInteger(id) || !id) return;
      try {
        const post = await api<FeedPost>("/posts/" + id);
        const existing = itemsRef.current.some((item) => item.id === post.id);
        if (existing) updatePost(post.id, post);
        else if (!globalFeed || window.scrollY < 120) setItems((current) => sortPosts([post, ...current]));
        else setNewPosts((current) => sortPosts([post, ...current]));
      } catch (failure) {
        if (authorizationFailed(failure)) await clearForUnauthorized();
        else setError((failure as Error).message);
      }
    };
    window.addEventListener("clube-feed-post", announce);
    return () => window.removeEventListener("clube-feed-post", announce);
  }, [updatePost, clearForUnauthorized, globalFeed]);

  useEffect(() => {
    if (!focus || !ready) { setTarget(undefined); return; }
    const existing = items.find((post) => post.id === focus);
    if (existing) { setTarget(undefined); requestAnimationFrame(() => document.getElementById("post-" + focus)?.scrollIntoView()); return; }
    let active = true;
    void api<FeedPost>("/posts/" + focus).then((post) => {
      if (active) { setTarget(post); setError(""); }
    }).catch(async (failure) => {
      if (!active) return;
      if (authorizationFailed(failure)) await clearForUnauthorized();
      else setError(failure instanceof ApiError && failure.status === 404 ? "Esta publicação foi removida ou está indisponível." : (failure as Error).message);
    });
    return () => { active = false; };
  }, [focus, ready, items, clearForUnauthorized]);

  const loadMore = useCallback(async () => {
    if (!nextRef.current || pendingRef.current) return;
    pendingRef.current = true; setLoadingMore(true); setError("");
    try {
      const page = await api<Page>(feedPageUrl(normalizedFilter, nextRef.current));
      setItems((current) => sortPosts([...current, ...page.items])); setNext(page.next); setRevision(page.revision);
    } catch (failure) {
      if (authorizationFailed(failure)) await clearForUnauthorized(); else setError((failure as Error).message);
    } finally { pendingRef.current = false; setLoadingMore(false); }
  }, [normalizedFilter, clearForUnauthorized]);
  loadMoreRef.current = () => { void loadMore(); };
  useEffect(() => {
    const node = sentinel.current;
    if (!node || typeof IntersectionObserver !== "function") return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) loadMoreRef.current(); }, { rootMargin: "500px 0px" });
    observer.observe(node); return () => observer.disconnect();
  }, [ready]);

  const posts = sortPosts(items), hasVisiblePosts = posts.length > 0;
  return <>
    <ErrorBox error={error} />
    {loading && !ready && <div className="feed-skeletons" role="status" aria-label="Carregando publicações">
      {[0, 1].map((index) => <article className="feed-skeleton" key={index}><div className="feed-skeleton-author"><span className="skeleton-block avatar" /><span className="feed-skeleton-lines"><i /><i /></span></div><i className="feed-skeleton-line" /><i className="feed-skeleton-line short" />{index === 0 && <span className="feed-skeleton-media" />}<div className="feed-skeleton-footer"><i /><i /></div></article>)}
    </div>}
    {target && <section className="focused-post" aria-label="Publicação solicitada"><p className="muted small">Publicação aberta por link</p><PostCard post={target} focusComment={focusComment} onChange={updatePost} onDelete={removePost} /></section>}
    {ready && !loading && !hasVisiblePosts && !target && <Empty icon="comment">Laços começam com uma boa conversa. Compartilhe sua primeira experiência.</Empty>}
    {newPosts.length > 0 && <button className="new-posts-indicator" type="button" onClick={() => {
      setItems((current) => sortPosts([...newPosts, ...current])); setNewPosts([]); window.scrollTo({ top: 0, behavior: "smooth" });
    }}>{newPosts.length} {newPosts.length === 1 ? "nova publicação" : "novas publicações"}</button>}
    {posts.map((post) => <PostCard key={post.id} post={post} focusComment={post.id === focus ? focusComment : undefined} onChange={updatePost} onDelete={removePost} />)}
    <div ref={sentinel} aria-hidden="true" />
    {next && <button className="secondary wide" disabled={loadingMore} onClick={() => void loadMore()}>{loadingMore ? "Carregando…" : "Mais conversas do clube"}</button>}
    {loadingMore && <p className="muted small" role="status">Carregando conversas…</p>}
  </>;
}
