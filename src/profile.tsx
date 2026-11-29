import { lazy, Suspense, useEffect, useState } from "react";
import {
  profile as profileSchema,
  type ProfileInput,
} from "../shared/contracts";
import type { EarnedBadge } from "../shared/progression";
import {
  api,
  date,
  imageUrl,
  json,
  progressNames,
  useQuery,
  invalidateQueries,
  type Person,
} from "./api";
import { useClub } from "./context";
import {
  ActionForm,
  Avatar,
  Empty,
  ErrorBox,
  Field,
  Loading,
  Modal,
  TextArea,
} from "./ui";
import { Feed, upload } from "./feed";
import { AchievementCollection } from "./achievement-collection";
const CharacterEditor = lazy(() => import("./character-editor"));
const Journey = lazy(() => import("./journey"));
const AffinityPanel = lazy(() => import("./affinity").then((module) => ({ default: module.AffinityPanel })));
export function ProfilePage({ id, journey }: { id: string; journey?: boolean }) {
  const { version, member, notify } = useClub(),
    query = useQuery<Person>("/members/" + id, version),
    achievements = useQuery<EarnedBadge[]>("/members/" + id + "/achievements", version),
    history = useQuery<{ cycle: number; status: keyof typeof progressNames }[]>(
      "/members/" + id + "/history",
      version,
    ),
    meetings = useQuery<
      { meeting: number; status: string; title: string; starts: number }[]
    >("/members/" + id + "/meetings", version);
  const [edit, setEdit] = useState(false),
    [characterOpen, setCharacterOpen] = useState(false),
    [cheer, setCheer] = useState(false),
    [tab, setTab] = useState(journey && id === member.id ? "journey" : "posts"),
    [install, setInstall] = useState(false);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone;
  useEffect(() => {
    if (!cheer) return;
    const timer = setTimeout(() => setCheer(false), 1000);
    return () => clearTimeout(timer);
  }, [cheer]);
  if (query.loading && !query.data) return <Loading />;
  if (query.error) return <ErrorBox error={query.error} retry={query.retry} />;
  const person = query.data!,
    p = json<Partial<ProfileInput>>(person.profile, {});
  return (
    <>
      <section className="card profile-card">
        {person.cover ? (
          <img
            className="profile-cover"
            src={imageUrl(person.cover)}
            alt={"Capa de " + person.name}
          />
        ) : (
          <div className="profile-cover default-cover">
            <img src="/design/retro-crt.svg" alt="" />
          </div>
        )}
        <div className="profile-body">
          <div className="row between">
            <Avatar person={person} size="large" expression={cheer ? "celebrate" : undefined} />
            {id === member.id && (
              <div className="profile-edit-actions">
                {!member.disabled?.includes("characters") && <button className="secondary" onClick={() => setCharacterOpen(true)}>
                  {person.character ? "Editar personagem" : "Criar personagem"}
                </button>}
                <button className="secondary" onClick={() => setEdit(true)}>
                  Editar perfil
                </button>
              </div>
            )}
          </div>
          <h1>{person.name}</h1>
          {person.nickname && <p className="muted">@{person.nickname}</p>}
          <p className="prose">
            {p.bio || "Um integrante, muitas histórias para compartilhar."}
          </p>
          <ErrorBox error={achievements.error} retry={achievements.retry} />
          {achievements.loading && !achievements.data && <Loading label="Carregando conquistas" />}
          {achievements.data && <AchievementCollection badges={achievements.data} name={person.name} />}
          {id === member.id && ios && !standalone && (
            <button type="button" className="secondary" onClick={() => setInstall(true)}>
              Salvar app
            </button>
          )}
          <div className="profile-facts">
            {p.favoriteGame && (
              <span>
                Jogo favorito <strong>{p.favoriteGame}</strong>
              </span>
            )}
            {p.favoriteConsole && (
              <span>
                Console favorito <strong>{p.favoriteConsole}</strong>
              </span>
            )}
            {p.firstConsole && (
              <span>
                Primeiro videogame <strong>{p.firstConsole}</strong>
              </span>
            )}
            {p.birthday && (
              <span>
                Aniversário{" "}
                <strong>
                  {p.birthday.slice(8, 10)}/{p.birthday.slice(5, 7)}
                </strong>
              </span>
            )}
          </div>
          {!!p.genres?.length && (
            <p className="muted">Gêneros · {p.genres.join(", ")}</p>
          )}
          {!!p.games?.length && (
            <p className="muted">Jogos favoritos · {p.games.join(", ")}</p>
          )}
        </div>
      </section>
      {id !== member.id && <Suspense fallback={null}><AffinityPanel memberId={id} /></Suspense>}
      <div className="tabs">
        <button aria-pressed={tab === "posts"} onClick={() => setTab("posts")}>
          Publicações
        </button>
        <button
          aria-pressed={tab === "history"}
          onClick={() => setTab("history")}
        >
          Participação
        </button>
        {id === member.id && <button aria-pressed={tab === "journey"} onClick={() => setTab("journey")}>Minha jornada</button>}
      </div>
      {id === member.id && <nav className="profile-shortcuts" aria-label="Atalhos do perfil">
        <a className="secondary" href="#/diario">Diário gamer</a>
        <a className="secondary" href="#/listas">Listas de jogos</a>
        <a className="secondary" href="#/desafios">Desafios</a>
        <a className="secondary" href="#/retrospectiva">Retrospectiva</a>
      </nav>}
      {tab === "posts" ? (
        <Feed filter={"author=" + id} />
      ) : tab === "journey" && id === member.id ? (
        <Suspense fallback={<Loading />}><Journey key={id} /></Suspense>
      ) : (
        <>
          <section className="card">
            <h2>Jogos experimentados</h2>
            <ErrorBox error={history.error} retry={history.retry} />
            {history.loading && <Loading />}
            {history.data?.map((h) => (
              <div className="list-row" key={h.cycle}>
                <a href={"#/ciclo/" + h.cycle}>Ver jogo do ciclo</a>
                <span className="badge">{progressNames[h.status]}</span>
              </div>
            ))}
            {!history.loading && !history.data?.length && (
              <Empty>A jornada nos jogos do clube está começando.</Empty>
            )}
          </section>
          <section className="card">
            <h2>Encontros</h2>
            <ErrorBox error={meetings.error} retry={meetings.retry} />
            {meetings.data?.map((m) => (
              <a
                className="list-row"
                key={m.meeting}
                href={"#/encontro/" + m.meeting}
              >
                {m.title}
                <small>{date(m.starts)}</small>
              </a>
            ))}
            {!meetings.loading && !meetings.data?.length && (
              <p className="muted">Os encontros aparecerão aqui.</p>
            )}
          </section>
        </>
      )}
      {install && (
        <Modal title="Salvar app" close={() => setInstall(false)}>
          <p>Abra o Clube dos Gamers no Safari e siga estes passos.</p>
          <ol>
            <li>Toque em <strong>Compartilhar</strong> no Safari.</li>
            <li>Toque em <strong>Adicionar à Tela de Início</strong>.</li>
            <li>Se aparecer, ative <strong>Abrir como App Web</strong>.</li>
            <li>Toque em <strong>Adicionar</strong>.</li>
          </ol>
        </Modal>
      )}
      {characterOpen && id === member.id && (
        <Suspense fallback={<Loading />}>
          <CharacterEditor
            key={id}
            memberId={id}
            saved={person.character ?? null}
            close={() => setCharacterOpen(false)}
            done={(character) => {
              setCharacterOpen(false);
              setCheer(Boolean(character));
              notify(character ? "Personagem salvo" : "Avatar anterior restaurado");
            }}
          />
        </Suspense>
      )}
      {edit && (
        <Modal title="Seu espaço no clube" close={() => setEdit(false)}>
          <ActionForm
            done={() => {
              setEdit(false);
              invalidateQueries("/members", "/members/" + id, "/admin/members");
              notify("Perfil atualizado");
            }}
            submit={async (d) => {
              const value = {
                ...p,
                name: String(d.get("name")),
                nickname: String(d.get("nickname")),
                bio: String(d.get("bio")),
                avatar: person.avatar ?? undefined,
                cover: person.cover ?? undefined,
              };
              for (const k of [
                "birthday",
                "favoriteGame",
                "favoriteConsole",
                "firstConsole",
              ] as const)
                value[k] = String(d.get(k) || "") || undefined;
              for (const k of ["genres", "games"] as const)
                value[k] = String(d.get(k) || "")
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean);
              value.avatar = (await upload(d.get("avatar"))) ?? value.avatar;
              value.cover = (await upload(d.get("cover"))) ?? value.cover;
              await api("/profile", "PUT", profileSchema.parse(value));
            }}
          >
            <Field
              label="Nome"
              name="name"
              required
              defaultValue={person.name}
              maxLength={120}
            />
            <Field
              label="Nickname"
              name="nickname"
              required
              pattern={"[A-Za-z0-9_\\\\-]{2,32}"}
              defaultValue={person.nickname ?? ""}
              title="De 2 a 32 letras sem acento, números, hífen ou sublinhado"
            />
            <TextArea label="Biografia" name="bio" defaultValue={p.bio ?? ""} />
            <Field label="Avatar" name="avatar" type="file" accept="image/*" />
            <Field
              label="Foto de capa"
              name="cover"
              type="file"
              accept="image/*"
            />
            <Field
              label="Aniversário"
              name="birthday"
              type="date"
              defaultValue={p.birthday}
            />
            <Field
              label="Jogo favorito"
              name="favoriteGame"
              defaultValue={p.favoriteGame}
            />
            <Field
              label="Console favorito"
              name="favoriteConsole"
              defaultValue={p.favoriteConsole}
            />
            <Field
              label="Primeiro videogame"
              name="firstConsole"
              defaultValue={p.firstConsole}
            />
            <Field
              label="Gêneros favoritos (separados por vírgula)"
              name="genres"
              defaultValue={p.genres?.join(", ")}
            />
            <Field
              label="Jogos favoritos (separados por vírgula)"
              name="games"
              defaultValue={p.games?.join(", ")}
            />
          </ActionForm>
        </Modal>
      )}
    </>
  );
}
