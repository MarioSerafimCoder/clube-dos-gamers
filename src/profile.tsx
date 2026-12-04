import { lazy, Suspense, useEffect, useState } from "react";
import {
  profile as profileSchema,
  type ProfileInput,
} from "../shared/contracts";
import { playerLevels, profileFrameMilestones, type EarnedBadge } from "../shared/progression";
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
  Icon,
  Loading,
  Modal,
  TextArea,
} from "./ui";
import { Feed } from "./feed";
import { upload } from "./images";
const AchievementCollection = lazy(() => import("./achievement-collection").then(module => ({ default: module.AchievementCollection })));
import { ThemeEntry } from "./theme-entry";
const CharacterEditor = lazy(() => import("./character-editor"));
const RetrospectiveSummary = lazy(() => import("./retrospective"));
const Collection = lazy(() => import("./collection"));
const XpGuide = lazy(() => import("./xp-guide"));
const Journey = lazy(() => import("./journey"));

type ProfileProgress = { level: number; title: string; xp: number; played: number };

const statPixels = {
  level: "M7 1h2v3h2v2h3v2h-2v2h-1v2h1v2h-3v-1H7v1H4v-2h1v-2H4V8H2V6h4V4h1z",
  xp: "M9 1h3v4h3v2h-2v2h-1v2h-2v3H7v-4H4V8h2V6h1V4h2z",
  games: "M4 4h8v2h2v2h2v5h-2v2h-2v-2H9v-1H7v1H6v2H4v-2H2V8h2zM6 7v2h2V7zm5 0h2v2h-2z",
} as const;

function ProfileProgressStats({ data, loading, own }: { data?: ProfileProgress; loading: boolean; own: boolean }) {
  const [open, setOpen] = useState(false);
  const tier = data ? playerLevels[data.level - 1] : undefined;
  const next = data ? playerLevels[data.level] : undefined;
  if (!data && !loading) return null;
  const items = data ? [
    { kind: "level" as const, label: "Nível", value: String(data.level) },
    { kind: "xp" as const, label: "XP", value: new Intl.NumberFormat("pt-BR").format(data.xp) },
    { kind: "games" as const, label: "Jogos", value: new Intl.NumberFormat("pt-BR").format(data.played) },
  ] : [];
  return <div className="profile-stats" role={data ? "group" : "status"} aria-label={data ? "Progresso no clube" : "Carregando progresso"}>
    {data ? items.map((item) => <div className="profile-stat" role="group" key={item.kind}
      aria-label={item.kind === "games" ? "Jogos registrados como jogados: " + item.value : item.kind === "xp" ? "XP total: " + item.value : "Nível atual: " + item.value}
      title={item.kind === "games" ? "Jogos registrados como jogados" : item.kind === "xp" ? "XP total" : data.title}>
      <span className="profile-stat-label"><svg className="profile-stat-icon" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true"><path d={statPixels[item.kind]} /></svg>{item.label}</span>
      <strong>{item.value}</strong>
    </div>) : [0, 1, 2].map((item) => <span className="profile-stat-placeholder" key={item} />)}
    {data && tier && <div className="profile-xp-meter">
      <div className="profile-xp-heading">
        <div className="row between"><strong>{data.title}</strong><small>{next ? (next.xp - data.xp).toLocaleString("pt-BR") + " XP para o nível " + next.level : "Nível máximo"}</small></div>
        {own && <button className="icon-button xp-guide-button" type="button" aria-label="Como ganhar XP?" onClick={() => setOpen(true)}><Icon name="info" /></button>}
      </div>
      <div role="progressbar" aria-label="Experiência até o próximo nível" aria-valuemin={0} aria-valuemax={next ? next.xp-tier.xp : 1}
        aria-valuenow={next ? Math.max(0,data.xp-tier.xp) : 1} className="profile-xp-track">
        <span style={{ width: next ? Math.max(0,Math.min(100,100*(data.xp-tier.xp)/(next.xp-tier.xp))) + "%" : "100%" }} />
      </div>
    </div>}
    {open && data && <Suspense fallback={<Loading />}><XpGuide level={data.level} close={() => setOpen(false)} /></Suspense>}
  </div>;
}

const profileSections = { posts: "", history: "historico", saved: "salvos", collection: "acervo", journey: "jornada" };

export function ProfilePage({ id, section = "" }: { id: string; section?: string }) {
  const { version, member, notify } = useClub();
  const tab = Object.entries(profileSections).find(([key, path]) => path === section &&
    (id === member.id || (key !== "saved" && key !== "journey")))?.[0] ?? "posts";
  const query = useQuery<Person>("/members/" + id, version),
    progress = useQuery<ProfileProgress>("/members/" + id + "/progress-summary", version),
    achievements = useQuery<EarnedBadge[]>("/members/" + id + "/achievements", version),
    history = useQuery<{ cycle: number; status: keyof typeof progressNames }[]>(
      tab === "history" ? "/members/" + id + "/history" : null,
      version,
    ),
    meetings = useQuery<
      { meeting: number; status: string; title: string; starts: number }[]
    >(tab === "history" ? "/members/" + id + "/meetings" : null, version);
  const [edit, setEdit] = useState(false),
    [characterOpen, setCharacterOpen] = useState(false),
    [cheer, setCheer] = useState(false),
    [install, setInstall] = useState(false), [settingsOpen, setSettingsOpen] = useState(false);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(navigator.userAgent);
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
    ownProfile = id === member.id,
    canEditCharacter = ownProfile && !member.disabled?.includes("characters"),
    p = json<Partial<ProfileInput>>(person.profile, {});
  if (characterOpen && canEditCharacter) return (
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
  );
  const frame = profileFrameMilestones.filter((item) => item.level <= (progress.data?.level ?? 0)).at(-1);
  return (
    <>
      <section className={"card profile-card" + (frame ? " profile-rank-frame" : "")} style={frame ? { borderColor: frame.color } : undefined} aria-label={"Perfil de " + person.name}>
        <div className="profile-body">
          <div className={"profile-identity" + (person.cover ? " profile-identity-with-cover" : "") + (ownProfile ? " profile-identity-own" : "")}>
            {canEditCharacter ? <button type="button" className="profile-avatar-button" aria-label="Abrir editor de personagem" title="Abrir editor de personagem" onClick={() => setCharacterOpen(true)}>
              <Avatar person={person} size="large" expression={cheer ? "celebrate" : undefined} />
            </button> : <div className="profile-avatar-frame">
              <Avatar person={person} size="large" expression={cheer ? "celebrate" : undefined} />
            </div>}
            <div className="profile-identity-copy">
              {person.nickname && <p className="profile-nickname">@{person.nickname}</p>}
              <h1>{person.name}</h1>
              <p className="prose profile-bio">{p.bio}</p>
            </div>
            {person.cover && <img className="profile-cover-thumb" src={imageUrl(person.cover)} alt="Foto de capa" />}
            {ownProfile && <button type="button" className="icon-button profile-settings-button" aria-label="Configurações do perfil"
              title="Configurações do perfil" onClick={() => setSettingsOpen(true)}><Icon name="gear" /></button>}
          </div>
          <ProfileProgressStats data={progress.data} loading={progress.loading} own={ownProfile} />
          {progress.error && <small className="muted" role="status">Indicadores indisponíveis.</small>}
          <ErrorBox error={achievements.error} retry={achievements.retry} />
          {achievements.loading && !achievements.data && <Loading label="Carregando conquistas" />}
          {achievements.data && <Suspense fallback={null}><AchievementCollection badges={achievements.data} name={person.name} compact /></Suspense>}
          {(p.favoriteGame || p.favoriteConsole || p.firstConsole || p.birthday || p.genres?.length || p.games?.length) ? <details><summary>Preferências e detalhes</summary><div className="profile-facts">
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
          </details> : null}
          {ownProfile && <div className="profile-actions">
            <button className="secondary" onClick={() => setEdit(true)}><Icon name="edit" />Editar perfil</button>
          </div>}
          {settingsOpen && ownProfile && <Modal title="Configurações do perfil" close={() => setSettingsOpen(false)}>
            <a className="secondary" href="#/configuracoes">Configurações da conta</a>
            <ThemeEntry appearance={member.appearance ?? {
              theme: "retro", consoleTheme: null, mode: "dark", reducedMotion: false, sound: false, volume: 30, haptic: false,
            }} memberId={member.id} />
            <div className="profile-actions">
              {member.role === "admin" && <a className="secondary" href="#/admin"><Icon name="shield" />Administração</a>}
              {canEditCharacter && <button className="secondary" onClick={() => { setSettingsOpen(false); setCharacterOpen(true); }}>
                <Icon name="user" />{person.character ? "Editar personagem" : "Criar personagem"}
              </button>}
              {android && !standalone && <a className="secondary profile-install" href="/downloads/clube-dos-gamers.apk" download="clube-dos-gamers.apk">
                <Icon name="plus" />Baixar app Android
              </a>}
              {ios && !standalone && <button type="button" className="secondary profile-install" onClick={() => { setSettingsOpen(false); setInstall(true); }}>
                <Icon name="plus" />Salvar app
              </button>}
            </div>
          </Modal>}
        </div>
      </section>
      <div className="tabs profile-tabs" role="group" aria-label="Seções do perfil">
        {([
          ["posts", "Publicações", "photo"],
          ["history", "Histórico e participação", "clock"],
          ["saved", "Salvos", "bookmark"],
          ["collection", "Acervo", "game"],
          ["journey", "Minha jornada", "trophy"],
        ] as const).filter(([value]) => ownProfile || (value !== "saved" && value !== "journey")).map(([value, label, icon]) => (
          <button type="button" key={value} aria-label={label} title={label}
            aria-pressed={tab === value} onClick={() => { location.hash = "/perfil/" + id + (profileSections[value] ? "/" + profileSections[value] : ""); }}><Icon name={icon} /><span>{value === "history" ? "Histórico" : value === "journey" ? "Jornada" : label}</span></button>
        ))}
      </div>
      {tab === "saved" && ownProfile ? <><h2>Publicações salvas</h2><Feed grid filter="saved=1" /></> : tab === "posts" ? (
        <Feed grid filter={"author=" + id} />
      ) : tab === "collection" ? <Suspense fallback={<Loading />}><Collection memberId={id} /></Suspense> : tab === "journey" && id === member.id ? (
        <Suspense fallback={<Loading />}><Journey key={id} /></Suspense>
      ) : (
        <>
          {ownProfile && <Suspense fallback={<Loading />}><RetrospectiveSummary /></Suspense>}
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
      {edit && (
        <Modal title="Seu espaço no clube" close={() => setEdit(false)}>
          <ActionForm
            done={() => {
              setEdit(false);
              invalidateQueries("/members", "/members/" + id, "/admin/members", "/recommendations");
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
              const [avatar, cover] = await Promise.all([
                upload(d.get("avatar"), undefined, 512),
                upload(d.get("cover"), undefined, 1280),
              ]);
              value.avatar = avatar ?? value.avatar;
              value.cover = cover ?? value.cover;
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
