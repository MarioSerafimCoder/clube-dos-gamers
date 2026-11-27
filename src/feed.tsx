import { useEffect, useState } from "react";
import type { FeedPost } from "../shared/contracts";
import { post as postSchema } from "../shared/contracts";
import { api, date, imageUrl, useQuery } from "./api";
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
import { compressImage } from "./images";
type Page = { items: FeedPost[]; next: string | null };
interface Comment {
  id: number;
  author: string;
  body: string;
  created: number;
}
export async function upload(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size) return undefined;
  return (
    await api<{ id: number }>("/images", "POST", await compressImage(file))
  ).id;
}
export function Composer({
  close,
  meeting,
}: {
  close: () => void;
  meeting?: number;
}) {
  const { games, people, member, refresh, notify } = useClub();
  const [files, setFiles] = useState<File[]>([]),
    [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach(URL.revokeObjectURL);
  }, [files]);
  return (
    <Modal title="Compartilhe uma experiência" close={close}>
      <ActionForm
        label="Publicar"
        done={() => {
          refresh();
          notify("Publicação compartilhada com o clube");
          close();
        }}
        submit={async (d) => {
          if (files.length > 4) throw Error("Escolha até quatro imagens");
          const input = {
            body: String(d.get("body") ?? ""),
            link: d.get("link") || null,
            game: Number(d.get("game")) || null,
            meeting,
            spoiler: d.has("spoiler"),
            mentions: d.getAll("mentions").map(String),
            images: [] as number[],
          };
          if (!input.body && !input.link && !files.length)
            throw Error("Escreva algo ou adicione uma foto");
          for (const f of files) input.images.push((await upload(f))!);
          await api("/posts", "POST", postSchema.parse(input));
        }}
      >
        <TextArea
          autoFocus
          label="O que você anda jogando?"
          name="body"
          placeholder="Uma descoberta, uma lembrança, aquela fase impossível…"
        />
        <label className="upload">
          <Icon name="photo" /> Adicionar fotos{" "}
          <span className="muted">Até 4 · galeria ou câmera</span>
          <input
            aria-label="Adicionar fotos"
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
        </label>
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
        <Field
          label="Link (opcional)"
          name="link"
          type="url"
          placeholder="https://"
        />
        <label>
          Jogo relacionado
          <select name="game">
            <option value="">Sem jogo relacionado</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        </label>
        <details>
          <summary>Mencionar integrantes</summary>
          {people
            .filter((p) => p.id !== member.id)
            .map((p) => (
              <label className="check" key={p.id}>
                <input type="checkbox" name="mentions" value={p.id} />
                {p.name}
              </label>
            ))}
        </details>
        <label className="check">
          <input type="checkbox" name="spoiler" /> Contém spoilers — ocultar até
          a pessoa revelar
        </label>
      </ActionForm>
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
function Comments({ postId }: { postId: number }) {
  const { people, member, refresh, version } = useClub(),
    query = useQuery<Comment[]>("/posts/" + postId + "/comments", version);
  const [older, setOlder] = useState<Comment[]>([]),
    [before, setBefore] = useState<number | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [edit, setEdit] = useState<Comment | null>(null),
    [remove, setRemove] = useState<Comment | null>(null);
  const comments = [
    ...(query.data ?? []),
    ...older.filter((c) => !query.data?.some((n) => n.id === c.id)),
  ];
  return (
    <div className="comments">
      <ErrorBox error={query.error} retry={query.retry} />
      {query.loading && <Loading />}
      {comments.map((c) => (
        <div className="comment" key={c.id}>
          <Avatar person={people.find((p) => p.id === c.author)} />
          <div>
            <strong>
              {people.find((p) => p.id === c.author)?.name ?? "Integrante"}
            </strong>
            <p>{c.body}</p>
            <small>{date(c.created)}</small>
            {c.author === member.id && (
              <button className="text-button" onClick={() => setEdit(c)}>
                Editar comentário
              </button>
            )}
            {(c.author === member.id || member.role === "admin") && (
              <button className="text-button" onClick={() => setRemove(c)}>
                Excluir comentário
              </button>
            )}
          </div>
        </div>
      ))}
      {(query.data?.length === 30 || older.length > 0) && before !== 0 && (
        <button
          className="secondary"
          disabled={loading}
          onClick={async () => {
            setLoading(true);
            try {
              const tail = comments.at(-1);
              const page = await api<Comment[]>(
                "/posts/" + postId + "/comments?before=" + (before ?? tail?.id),
              );
              setOlder((v) => [...v, ...page]);
              setBefore(page.length === 30 ? page.at(-1)!.id : 0);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setLoading(false);
            }
          }}
        >
          Comentários anteriores
        </button>
      )}
      <ErrorBox error={error} />
      <ActionForm
        label="Comentar"
        done={refresh}
        submit={async (d) => {
          await api("/posts/" + postId + "/comments", "POST", {
            body: d.get("body"),
          });
        }}
      >
        <TextArea label="Seu comentário" name="body" required rows={2} />
      </ActionForm>
      {edit && (
        <Modal title="Editar comentário" close={() => setEdit(null)}>
          <ActionForm
            done={() => {
              setEdit(null);
              refresh();
            }}
            submit={(d) =>
              api("/comments/" + edit.id, "PATCH", { body: d.get("body") })
            }
          >
            <TextArea
              label="Comentário"
              name="body"
              required
              defaultValue={edit.body}
            />
          </ActionForm>
        </Modal>
      )}
      {remove && (
        <Modal title="Excluir comentário?" close={() => setRemove(null)}>
          <p>O comentário será removido da conversa.</p>
          <ActionForm
            label="Excluir comentário"
            done={() => {
              setRemove(null);
              refresh();
            }}
            submit={() => api("/comments/" + remove.id, "DELETE")}
          />
        </Modal>
      )}
    </div>
  );
}
function PostCard({ post: p }: { post: FeedPost }) {
  const { people, games, member, refresh, notify } = useClub();
  const [comments, setComments] = useState(false),
    [edit, setEdit] = useState(false),
    [remove, setRemove] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [liked, setLiked] = useState<boolean | null>(null),
    [count, setCount] = useState(p.likes);
  useEffect(() => setCount(p.likes), [p.likes]);
  const person = people.find((n) => n.id === p.author),
    game = games.find((g) => g.id === p.game);
  async function like() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/posts/" + p.id + "/like", liked ? "DELETE" : "PUT");
      setLiked(!liked);
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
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
      <header className="row">
        <a href={"#/perfil/" + p.author} className="row author">
          <Avatar person={person} />
          <span>
            <strong>{person?.name ?? "Integrante"}</strong>
            <small>
              <time dateTime={new Date(p.created * 1000).toISOString()}>
                {date(p.created)}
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
            <button
              onClick={async () => {
                try {
                  await api("/posts/" + p.id + "/like", "DELETE");
                  setLiked(false);
                  refresh();
                  notify("Curtida removida");
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Retirar minha curtida
            </button>
            {p.author === member.id && (
              <button onClick={() => setEdit(true)}>Editar publicação</button>
            )}
            {(p.author === member.id || member.role === "admin") && (
              <button onClick={() => setRemove(true)}>
                Excluir publicação
              </button>
            )}
            {member.role === "admin" && (
              <button
                onClick={async () => {
                  try {
                    await api("/posts/" + p.id + "/pin", "PUT", {
                      pinned: !p.pinned,
                    });
                    refresh();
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
          aria-pressed={liked === true}
        >
          <Icon name="heart" /> {count} <span>Curtidas</span>
        </button>
        <button
          className="text-button"
          onClick={() => setComments((v) => !v)}
          aria-expanded={comments}
        >
          <Icon name="comment" /> {p.comments} <span>Comentários</span>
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
      {comments && <Comments postId={p.id} />}
      {edit && (
        <Modal title="Editar publicação" close={() => setEdit(false)}>
          <ActionForm
            done={() => {
              setEdit(false);
              refresh();
            }}
            submit={(d) =>
              api("/posts/" + p.id, "PATCH", {
                body: d.get("body"),
                link: d.get("link") || null,
                spoiler: d.has("spoiler"),
              })
            }
          >
            <TextArea label="Publicação" name="body" defaultValue={p.body} />
            <Field
              label="Link"
              name="link"
              type="url"
              defaultValue={p.link ?? ""}
            />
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
        <Modal title="Excluir publicação?" close={() => setRemove(false)}>
          <p>A publicação, as fotos e os comentários serão removidos.</p>
          <ActionForm
            label="Excluir publicação"
            done={() => {
              setRemove(false);
              refresh();
              notify("Publicação excluída");
            }}
            submit={() => api("/posts/" + p.id, "DELETE")}
          />
        </Modal>
      )}
    </article>
  );
}
export function Feed({
  filter = "",
  focus,
}: {
  filter?: string;
  focus?: number;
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
      {query.loading && <Loading />}
      {!query.loading && !query.error && !posts.length && (
        <Empty icon="comment">
          Laços começam com uma boa conversa. Compartilhe sua primeira
          experiência.
        </Empty>
      )}
      {posts.map((p) => (
        <PostCard key={p.id} post={p} />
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
