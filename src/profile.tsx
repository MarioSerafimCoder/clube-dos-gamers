import { lazy, Suspense, useLayoutEffect, useState } from "react";
import { performanceEnabled, useDiagnosticLifecycle } from "./performance";
import {
  profile as profileSchema,
  type ProfileInput,
} from "../shared/contracts";
import { playerLevel, type EarnedBadge, type CredentialProgress } from "../shared/progression";
import { ProfileCredential } from "./profile-credential";
import {
  api,
  meetingDate,
  json,
  progressNames,
  useQuery,
  invalidateQueries,
  type Person,
} from "./api";
import { useClub } from "./context";
import {
  ActionForm,
  Empty,
  ErrorBox,
  GameCover,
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
const RetrospectiveSummary = lazy(() => import("./retrospective"));
const Collection = lazy(() => import("./collection"));
const CollectibleAlbum = lazy(() => import("./collectible-album"));
const XpGuide = lazy(() => import("./xp-guide"));
const Journey = lazy(() => import("./journey"));

const profileSections = { posts: "", history: "historico", saved: "publicacoes/salvas", collection: "acervo", achievements: "conquistas" };

export function ProfilePage({ id, section = "", focus, focusComment }: {
  id: string; section?: string; focus?: number; focusComment?: number;
}) {
  if (performanceEnabled) useDiagnosticLifecycle("profile");
  const { version, member, notify } = useClub();
  const ownProfile = id === member.id;
  const tab = Object.entries(profileSections).find(([key, path]) => path === section &&
    (ownProfile || key !== "saved"))?.[0] ?? "posts";
  const query = useQuery<Person>("/members/" + id, version),
    progress = useQuery<CredentialProgress>(tab === "saved" ? null : "/members/" + id + "/progress-summary?credential=1", version),
    achievements = useQuery<EarnedBadge[]>(tab === "achievements" && !ownProfile ? "/members/" + id + "/achievements" : null, version),
    history = useQuery<{ cycle: number; status: keyof typeof progressNames; month: string; title: string; cover?: string; rating: number | null }[]>(
      tab === "history" ? "/members/" + id + "/history" : null,
      version,
    ),
    meetings = useQuery<
      { meeting: number; cycle: number | null; status: string | null; title: string; starts: number; verified:number; published:number|null; officialScore:number|null; individualScore:number|null }[]
    >(tab === "history" ? "/members/" + id + "/meetings" : null, version);
  const [edit, setEdit] = useState(false),
    [guideOpen, setGuideOpen] = useState(false),
    [install, setInstall] = useState(false), [settingsOpen, setSettingsOpen] = useState(false), [cardsOpen, setCardsOpen] = useState(false);
  useLayoutEffect(() => () => {
    setSettingsOpen(false); setEdit(false); setGuideOpen(false); setInstall(false); setCardsOpen(false);
  }, [id, section]);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(navigator.userAgent);
  const standalone = matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone;
  if (query.loading && !query.data) return <Loading />;
  if (query.error && !query.data) return <ErrorBox error={query.error} retry={query.retry} />;
  const person = query.data!,
    p = json<Partial<ProfileInput>>(person.profile, {}),
    birthday = p.birthday?.slice(5) ?? person.birthdayMonthDay;
  const cycles = history.data ?? [];
  const encounters = meetings.data ?? [];
  return (
    <>
      <ErrorBox error={query.error} retry={query.retry} />
      <ErrorBox error={progress.error} retry={progress.retry} />
      {tab === "saved" ? <h1>Publicações salvas</h1> : <ProfileCredential key={id} person={person} bio={p.bio} progress={progress.data}
        publicationsHref={"#/perfil/" + id}
        compact={tab !== "posts"} loading={progress.loading} showProgress={!progress.data?.paused}
        onXpGuide={() => setGuideOpen(true)} onEdit={ownProfile ? () => setEdit(true) : undefined}
        onSettings={ownProfile ? () => setSettingsOpen(true) : undefined} />}
      {tab === "posts" && (p.favoriteGame || p.favoriteConsole || p.firstConsole || birthday || p.genres?.length || p.games?.length) ? <details className="profile-details"><summary>Preferências e detalhes</summary><div className="profile-facts">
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
        {birthday && (
          <span>
            Aniversário{" "}
            <strong>
              {birthday.slice(3, 5)}/{birthday.slice(0, 2)}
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
      {guideOpen && <Suspense fallback={<Loading />}>
        <XpGuide level={ownProfile && progress.data ? progress.data.level : playerLevel(member.xp ?? 0).level} close={() => setGuideOpen(false)} />
      </Suspense>}
      {settingsOpen && ownProfile && <Modal title="Configurações do perfil" close={() => setSettingsOpen(false)}>
        <a className="button secondary" href="#/configuracoes">Configurações da conta</a>
        <ThemeEntry appearance={member.appearance ?? {
          theme: "retro", consoleTheme: null, mode: "dark", reducedMotion: false, sound: false, volume: 30, haptic: false,
        }} memberId={member.id} />
        <div className="profile-actions">
          {member.role === "admin" && <a className="secondary" href="#/admin"><Icon name="shield" />Administração</a>}
          {android && !standalone && <a className="secondary profile-install" href="/downloads/clube-dos-gamers.apk" download="clube-dos-gamers.apk">
            <Icon name="plus" />Baixar app Android
          </a>}
          {ios && !standalone && <button type="button" className="secondary profile-install" onClick={() => { setSettingsOpen(false); setInstall(true); }}>
            <Icon name="plus" />Salvar app
          </button>}
        </div>
      </Modal>}
      <nav className="profile-navigation" aria-label="Seções do perfil">
        <div className="tabs profile-tabs">
          {([["posts", "Publicações", "photo", "Y"], ["collection", "Acervo", "game", "X"], ["achievements", "Conquistas", "trophy", "B"]] as const)
            .map(([value, label, icon, key]) => <a key={value} aria-current={tab === value || (value === "posts" && tab === "saved") ? "page" : undefined}
                href={"#/perfil/" + id + (profileSections[value] ? "/" + profileSections[value] : "")}>
                <Icon name={icon} /><span className="snes-tab-key" aria-hidden="true">{key}</span>{label}
              </a>)}
        </div>
        <a className="profile-history-link" aria-current={tab === "history" ? "page" : undefined}
          href={"#/perfil/" + id + "/historico"}><Icon name="calendar" className="profile-history-icon" />Jogos e encontros <Icon name="arrow" /></a>
      </nav>
      {ownProfile && tab === "posts" && <button className="profile-cards-link secondary" type="button" onClick={() => setCardsOpen(true)}><Icon name="trophy" /> Minha coleção de cartas <Icon name="arrow" /></button>}
      {cardsOpen && <Suspense fallback={<Loading />}><CollectibleAlbum close={() => setCardsOpen(false)} /></Suspense>}
      {tab === "achievements" ? ownProfile ? <Suspense fallback={<Loading />}><Journey key={id} /></Suspense> : <>
          <ErrorBox error={achievements.error} retry={achievements.retry} />
          {achievements.loading && !achievements.data && <Loading label="Carregando conquistas" />}
          {achievements.data && <Suspense fallback={null}><AchievementCollection badges={achievements.data} name={person.name} /></Suspense>}
      </> : tab === "posts" || tab === "saved" ? <section className="profile-publications" aria-label={tab === "saved" ? "Publicações salvas" : "Publicações"}>
        {ownProfile && <nav className="tabs publication-tabs" aria-label="Publicações do perfil">
          <a href={"#/perfil/" + id} aria-current={tab === "posts" ? "page" : undefined}>Minhas publicações</a>
          <a href={"#/perfil/" + id + "/publicacoes/salvas"} aria-current={tab === "saved" ? "page" : undefined}>Salvas</a>
        </nav>}
        <Feed grid={tab === "posts"} filter={tab === "saved" ? "saved=1" : "author=" + id} focus={focus} focusComment={focusComment}
          emptyMessage={tab === "saved" ? "Você ainda não salvou publicações." :
            ownProfile ? "Compartilhe uma lembrança ou o que está jogando pelo menu Criar." : "Ainda não há publicações."} />
      </section> : tab === "collection" ? <Suspense fallback={<Loading />}><Collection memberId={id} /></Suspense> : (
        <>
          <h2>Jogos e encontros</h2>
          <ErrorBox error={history.error} retry={history.retry} />
          <ErrorBox error={meetings.error} retry={meetings.retry} />
          {(history.loading || meetings.loading) && <Loading />}
          {cycles.map((cycle) => (
            <section className="card" key={cycle.cycle}>
              <div className="list-row trajectory-game">
                <span className="trajectory-cover"><GameCover title={cycle.title} cover={cycle.cover} /></span>
                <a href={"#/ciclo/" + cycle.cycle}>
                  <small className="eyebrow">{cycle.month}</small>
                  <strong>{cycle.title}</strong>
                </a>
              </div>
              <div className="list-row"><span>Progresso</span><strong>{progressNames[cycle.status]}</strong></div>
              {cycle.rating != null && <div className="list-row"><span>Avaliação pessoal</span><strong>{cycle.rating}/5</strong></div>}
              {encounters.filter(event => event.cycle === cycle.cycle).map(event => <TrajectoryMeeting key={event.meeting} event={event} />)}
            </section>
          ))}
          {!history.loading && !meetings.loading && !history.error && !meetings.error && !cycles.length && !encounters.length &&
            <Empty>Os jogos do mês e os encontros com participação aparecerão aqui.</Empty>}
          <section className="card">
            <h2>Memórias dos encontros</h2>
            {encounters.filter(event => !cycles.some(cycle => event.cycle === cycle.cycle))
              .map(event => <TrajectoryMeeting key={event.meeting} event={event} />)}
            <a className="button secondary" href="#/memorias">Ver álbum do clube →</a>
          </section>
          {ownProfile && <Suspense fallback={<Loading />}><RetrospectiveSummary /></Suspense>}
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
              invalidateQueries("/admin/members", "/recommendations");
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
                upload(d.get("avatar"), undefined, 192),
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

function TrajectoryMeeting({ event }: {
  event: { meeting: number; title: string; starts: number; verified: number; published: number | null;
    individualScore: number | null; officialScore: number | null };
}) {
  const format = (score: number) => score.toFixed(1).replace(".", ",") + "/10";
  return <>
    <a className="list-row" href={"#/encontro/" + event.meeting}>
      <span><strong>{event.title}</strong><small>{meetingDate(event.starts)}</small></span>
      {!!event.verified && <span className="badge">Presença validada</span>}
    </a>
    {event.individualScore != null && <div className="list-row"><span>Avaliação individual</span><strong>{format(event.individualScore)}</strong></div>}
    {!!event.published && <div className="list-row">
      <span>Nota oficial</span><strong>{event.officialScore == null ? "Sem veredito" : format(event.officialScore)}</strong>
    </div>}
  </>;
}
