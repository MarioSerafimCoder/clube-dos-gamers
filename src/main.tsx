import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import type { Member, FeedPost } from "../shared/contracts";
import { compressImage } from "./images";
import "./style.css";
type Page = { items: FeedPost[]; next: string | null };
async function api<T = unknown>(path: string, method = "GET", data?: unknown) {
  const isImage = data instanceof Blob;
  const response = await fetch("/api" + path, {
    method,
    headers: data
      ? { "Content-Type": isImage ? "image/jpeg" : "application/json" }
      : {},
    body: isImage ? data : data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json();
  if (!response.ok) {
    const e = result as { error?: string; message?: string };
    throw Error(e.error ?? e.message ?? "Falha no pedido");
  }
  return result as T;
}
function App() {
  const [member, setMember] = useState<Member | null>(null),
    [register, setRegister] = useState(false),
    [google, setGoogle] = useState(false),
    [posts, setPosts] = useState<FeedPost[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [cursor, setCursor] = useState<string | null>(null);
  async function refresh() {
    const data = await api<Page>("/posts");
    setPosts(data.items);
    setCursor(data.next);
  }
  async function session() {
    const m = await api<Member>("/me");
    setMember(m);
    if (m.status === "active") await refresh();
  }
  useEffect(() => {
    api<{ google: boolean }>("/providers")
      .then((p) => setGoogle(p.google))
      .catch((e) => setError(e.message));
    session().catch(() => {});
  }, []);
  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha");
    } finally {
      setBusy(false);
    }
  }
  function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    void act(async () => {
      await api(register ? "/register" : "/auth/sign-in/email", "POST", data);
      await session();
    });
  }
  function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      values = new FormData(form);
    void act(async () => {
      const files = values
        .getAll("images")
        .filter((f): f is File => f instanceof File && f.size > 0);
      if (files.length > 4) throw Error("Escolha até quatro fotos");
      const images = [];
      for (const f of files)
        images.push(
          (await api<{ id: number }>("/images", "POST", await compressImage(f)))
            .id,
        );
      await api<Page>("/posts", "POST", {
        body: values.get("body"),
        spoiler: values.has("spoiler"),
        images,
      });
      form.reset();
      await refresh();
    });
  }
  return (
    <main>
      <header>
        <img src="/icon.svg" width="44" height="44" alt="" />
        <h1>Clube dos Gamers</h1>
      </header>
      {error && <p role="alert">{error}</p>}
      {!member ? (
        <section>
          <h2>{register ? "Usar convite" : "Entrar no clube"}</h2>
          <form onSubmit={login}>
            {register && (
              <>
                <label>
                  Nome
                  <input name="name" required maxLength={100} />
                </label>
                <label>
                  Convite
                  <input name="invite" required />
                </label>
              </>
            )}
            <label>
              E-mail
              <input type="email" name="email" autoComplete="email" required />
            </label>
            <label>
              Senha
              <input
                type="password"
                name="password"
                autoComplete={register ? "new-password" : "current-password"}
                minLength={register ? 12 : 1}
                maxLength={128}
                required
              />
            </label>
            <button disabled={busy}>{register ? "Cadastrar" : "Entrar"}</button>
          </form>
          <button className="secondary" onClick={() => setRegister(!register)}>
            {register ? "Já tenho conta" : "Tenho um convite"}
          </button>
          {google && (
            <button
              onClick={() =>
                act(async () => {
                  const { url } = await api<{ url: string }>(
                    "/google",
                    "POST",
                    {},
                  );
                  location.assign(url);
                })
              }
            >
              Entrar com Google
            </button>
          )}
        </section>
      ) : (
        <>
          <nav>
            <button
              className="secondary"
              onClick={() =>
                act(async () => {
                  await api("/auth/sign-out", "POST", {});
                  setMember(null);
                  setPosts([]);
                })
              }
            >
              Sair
            </button>
          </nav>
          {member.status !== "active" ? (
            <p>
              {member.status === "pending"
                ? "Cadastro recebido. Aguarde a aprovação do clube."
                : "Acesso bloqueado."}
            </p>
          ) : (
            <>
              <section>
                <h2>Feed do clube</h2>
                <form onSubmit={publish}>
                  <label>
                    Compartilhe sua experiência
                    <textarea name="body" maxLength={3000} />
                  </label>
                  <input
                    aria-label="Fotos"
                    type="file"
                    accept="image/*"
                    multiple
                    name="images"
                  />
                  <label>
                    <input type="checkbox" name="spoiler" /> Contém spoiler
                  </label>
                  <button disabled={busy}>Publicar</button>
                </form>
              </section>
              {!posts.length && <p>Ainda não há publicações.</p>}
              {posts.map((p) => {
                const content = (
                  <>
                    <p>{p.body}</p>
                    {p.link && (
                      <a href={p.link} rel="noreferrer">
                        Abrir link
                      </a>
                    )}
                    {p.images.map((i) => (
                      <img
                        key={i}
                        className="photo"
                        src={"/api/images/" + i}
                        alt="Foto da publicação"
                      />
                    ))}
                  </>
                );
                return (
                  <article key={p.id}>
                    <small>
                      {p.pinned ? "Fixada · " : ""}
                      {new Date(p.created * 1000).toLocaleDateString("pt-BR")}
                    </small>
                    {p.spoiler ? (
                      <details>
                        <summary>Revelar spoiler</summary>
                        {content}
                      </details>
                    ) : (
                      content
                    )}
                    <button
                      className="secondary"
                      onClick={() =>
                        act(async () => {
                          await api("/posts/" + p.id + "/like", "PUT");
                          await refresh();
                        })
                      }
                    >
                      Curtir · {p.likes}
                    </button>
                  </article>
                );
              })}
              {cursor && (
                <button
                  onClick={() =>
                    act(async () => {
                      const page = await api<Page>("/posts?cursor=" + cursor);
                      setPosts((current) => [...current, ...page.items]);
                      setCursor(page.next);
                    })
                  }
                >
                  Mais publicações
                </button>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
