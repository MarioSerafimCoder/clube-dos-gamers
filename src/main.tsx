import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Member } from "../shared/contracts";
import {
  api,
  ApiError,
  clearRequests,
  date,
  useQuery,
  invalidateQueries,
  type Game,
  type Meeting,
  type Notice,
  type Person,
  type Poll,
} from "./api";
import { Club } from "./context";
import { defaultAppearance, type Appearance } from "../shared/appearance";
import { pageFeature } from "../shared/features";
import { feedback, prepareFeedback, type FeedbackCue } from "./feedback";
import { setCharacterMotion, useCharacterMotion, type Expression } from "./character";
import {
  ActionForm,
  Avatar,
  Brand,
  Empty,
  ErrorBox,
  Field,
  Icon,
  Loading,
  Modal,
} from "./ui";
import { Composer, Feed } from "./feed";
import { CurrentGame, GamePage, GamesPage, PollCard, usePaged } from "./games";
import { MeetingCard, MeetingPage, MeetingsPage } from "./meetings";
import { ProfilePage } from "./profile";
import { clearCatalogNavigation } from "./catalog";
import { AchievementIcon } from "./achievement-icon";

import "./style.css";
import "./experience.css";
const Admin = lazy(() => import("./admin"));
const Onboarding = lazy(() => import("./onboarding"));
const Journal = lazy(() => import("./journal"));
const GameLists = lazy(() => import("./game-lists"));
const Challenges = lazy(() => import("./challenges"));
const PushSettings = lazy(() => import("./push-settings"));
const Retrospective = lazy(() => import("./retrospective"));
const Memories = lazy(() => import("./memories"));
const Calendar = lazy(() => import("./calendar"));
const HomeJourney = lazy(() => import("./home-journey"));
const AppearanceSettings = lazy(() => import("./appearance-settings"));
const AffinityPreference = lazy(() => import("./affinity").then((module) => ({ default: module.AffinityPreference })));
function App() {
  const [member, setMember] = useState<Member | null>(null),
    [checking, setChecking] = useState(true),
    [sessionError, setSessionError] = useState(""),
    [route, setRoute] = useState(location.hash.slice(1) || "/"),
    [version, setVersion] = useState(0),
    [composer, setComposer] = useState<{
      meeting?: number;
      externalGame?: { provider: "igdb"; id: number; title: string };
    } | null>(null),
    [toast, setToast] = useState<{ message: string; expression?: Expression; achievement?: string } | null>(null),
    [loggingOut, setLoggingOut] = useState(false);
  const [appearanceOverride, setAppearanceOverride] = useState<{ id: string; settings: Appearance }>();
  const appearance = member?.status === "active"
    ? appearanceOverride?.id === member.id ? appearanceOverride.settings : member.appearance ?? defaultAppearance
    : defaultAppearance;
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = appearance.theme;
    root.dataset.reducedMotion = String(appearance.reducedMotion);
    root.dispatchEvent(new Event("clube-motion-change"));
  }, [appearance]);
  useEffect(() => {
    if (!appearance.sound) return;
    const arm = () => prepareFeedback(appearance);
    window.addEventListener("pointerdown", arm, { once: true });
    window.addEventListener("keydown", arm, { once: true });
    return () => { window.removeEventListener("pointerdown", arm); window.removeEventListener("keydown", arm); };
  }, [appearance]);
  const refresh = useCallback(() => {
    clearRequests();
    setVersion((v) => v + 1);
  }, []);
  const directory = useQuery<Person[]>(
      member?.status === "active" ? "/members" : null,
      version,
    ),
    games = useQuery<Game[]>(
      member?.status === "active" ? "/games" : null,
      version,
    );
  const notices = useQuery<Notice[]>(
    member?.status === "active" ? "/notifications" : null,
    version,
  );
  useEffect(() => {
    if (member?.status !== "active") return;
    const recover = () => {
      void api("/progression/sync", "POST", {}).then(() =>
        invalidateQueries("/progression", "/missions", "/notifications"), () => {});
    };
    window.addEventListener("online", recover);
    return () => window.removeEventListener("online", recover);
  }, [member?.id, member?.status]);
  async function check() {
    setChecking(true);
    setSessionError("");
    try {
      setMember(await api<Member>("/me"));
    } catch (e) {
      setMember(null);
      if (!(e instanceof ApiError && e.status === 401))
        setSessionError((e as Error).message);
    } finally {
      setChecking(false);
    }
  }
  useEffect(() => {
    void check();
    const change = () => {
      setRoute(location.hash.slice(1) || "/");
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    document.title = "Clube dos Gamers";
  }, [route]);
  const playFeedback = (cue: FeedbackCue) => feedback(cue, appearance);
  const notify = (message: string, expression?: Expression, cue?: FeedbackCue, achievement?: string) => {
    setToast({ message, expression, achievement });
    playFeedback(cue ?? (expression === "celebrate" ? "celebrate" : "confirm"));
  };
  async function logout() {
    setLoggingOut(true);
    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.getRegistration().catch(() => undefined);
        const subscription = await registration?.pushManager?.getSubscription().catch(() => null);
        if (subscription) {
          await api("/push/unsubscribe", "POST", { endpoint: subscription.endpoint }, AbortSignal.timeout(1500)).catch(() => {});
          await subscription.unsubscribe().catch(() => false);
        }
      }
      await api("/auth/sign-out", "POST", {});
      clearRequests();
      if (member) clearCatalogNavigation(member.id);
      setMember(null);
      setComposer(null);
      setToast(null);
      setAppearanceOverride(undefined);
      location.hash = "/";
      if ("serviceWorker" in navigator)
        navigator.serviceWorker.controller?.postMessage({ type: "LOGOUT" });
      refresh();
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setLoggingOut(false);
    }
  }
  if (checking)
    return (
      <main className="auth">
        <Brand />
        <Loading />
      </main>
    );
  if (sessionError)
    return (
      <main className="auth">
        <Brand />
        <ErrorBox error={sessionError} retry={check} />
      </main>
    );
  const token = route.match(/^\/redefinir\/([A-Za-z0-9]{24})$/)?.[1];
  if (token || !member) return <Auth onLogin={check} resetToken={token} />;
  if (member.status !== "active")
    return (
      <main className="auth">
        <Brand />
        <section className="card">
          <h1>
            {member.status === "pending"
              ? "Você está quase em casa."
              : "Acesso indisponível"}
          </h1>
          <p>
            {member.status === "pending"
              ? "Seu cadastro foi recebido. A administração vai aprovar sua entrada no clube."
              : "Converse com a administração do clube para verificar seu acesso."}
          </p>
          <button className="primary" onClick={check}>
            Verificar acesso
          </button>
          <button className="secondary" disabled={loggingOut} onClick={logout}>
            Sair
          </button>
        </section>
      </main>
    );
  const person = directory.data?.find((p) => p.id === member.id),
    parts = route.split("?")[0].split("/").filter(Boolean),
    section = parts[0] ?? "",
    focus =
      Number(new URLSearchParams(route.split("?")[1]).get("post")) || undefined;
  const feature = pageFeature(route);
  const paused = feature && member.disabled?.includes(feature);
  const nav = [
    ["", "Início", "home"],
    ["jogos", "Jogos", "game"],
    ["publicar", "Publicar", "plus"],
    ["encontros", "Encontros", "calendar"],
    ["perfil/" + member.id, "Perfil", "user"],
  ] as const;
  const navigation = (mobile = false) => (
    <nav
      className={mobile ? "bottom-nav" : "side-nav"}
      aria-label={mobile ? "Navegação principal móvel" : "Navegação principal"}
    >
      {nav.map(([href, label, icon]) =>
        href === "publicar" ? (
          <button
            key={href}
            className="nav-publish"
            onClick={() => setComposer({})}
          >
            <Icon name={icon} />
            <span>{label}</span>
          </button>
        ) : (
          <a
            key={href}
            href={"#/" + href}
            aria-current={
              (
                href === ""
                  ? section === ""
                  : section === href.split("/")[0] ||
                    (section === "ciclo" && href === "jogos") ||
                    (section === "jogo" && href === "jogos") ||
                    (section === "encontro" && href === "encontros")
              )
                ? "page"
                : undefined
            }
          >
            <Icon name={icon} />
            <span>{label}</span>
          </a>
        ),
      )}
    </nav>
  );
  return (
    <Club.Provider
      value={{
        member,
        people: directory.data ?? [],
        games: games.data ?? [],
        version,
        refresh,
        notify,
        playFeedback,
        compose: (meeting, externalGame) => setComposer({ meeting, externalGame }),
      }}
    >
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
      >
        Pular para o conteúdo
      </a>
      <div className="layout">
        <aside className="left-sidebar">
          <Brand />
          {navigation()}
          <div className="sidebar-bottom">
            <a className="row" href={"#/perfil/" + member.id}>
              <Avatar person={person} />
              <span>
                <strong>{person?.name ?? "Meu perfil"}</strong>
                <small>Nosso ponto de encontro</small>
              </span>
            </a>
            <a className="row" href="#/configuracoes">
              <Icon name="gear" />
              Configurações
            </a>
            {member.role === "admin" && (
              <a className="row" href="#/admin">
                <Icon name="shield" />
                Administração
              </a>
            )}
            <button
              className="text-button"
              disabled={loggingOut}
              onClick={logout}
            >
              <Icon name="logout" />
              Sair do clube
            </button>
          </div>
        </aside>
        <div className="workspace">
          <header className="topbar">
            <div className="mobile-brand">
              <Brand />
            </div>
            <div className="desktop-greeting">
              <a href="#/">Clube dos Gamers</a>
              <span>
                {" "}
                /{" "}
                {section
                  ? ((
                      {
                        jogos: "Jogos",
                        ciclo: "Jogo do mês",
                        jogo: "Catálogo",
                        encontros: "Encontros",
                        encontro: "Encontro",
                        perfil: "Perfil",
                        notificacoes: "Notificações",
                        configuracoes: "Configurações",
                        introducao: "Primeiro acesso",
                        diario: "Diário gamer",
                        listas: "Listas",
                        desafios: "Desafios",
                        retrospectiva: "Retrospectiva",
                        memorias: "Memórias",
                        calendario: "Calendário",
                        admin: "Administração",
                      } as Record<string, string>
                    )[section] ?? "Clube")
                  : "Início"}
              </span>
            </div>
            <div className="row">
              <a
                className="icon-button notification-button"
                href="#/notificacoes"
                aria-label="Notificações"
              >
                <Icon name="bell" />
                {notices.data?.some((n) => !n.seen) && (
                  <span className="notification-dot" />
                )}
              </a>
              <a href={"#/perfil/" + member.id} aria-label="Meu perfil">
                <Avatar person={person} />
              </a>
            </div>
          </header>
          <div className={"content-grid " + (section ? "single-page" : "")}>
            <main id="main-content" tabIndex={-1} className="route-content" key={section}
              onClickCapture={(event) => {
                if (event.target instanceof Element && event.target.closest(".tabs a, .tabs button")) playFeedback("select");
              }}>
              <ErrorBox error={directory.error} retry={directory.retry} />
              <ErrorBox
                error={games.error}
                retry={games.retry}
              />
              {paused ? <Empty>Este recurso está pausado. <a href="#/">Voltar ao início</a></Empty> : section === "" ? (
                <>
                  <h1 className="sr-only">Início do Clube dos Gamers</h1>
                  <CurrentGame />
                  {!member.disabled?.includes("personal") && member.onboardingStep != null && member.onboardingStep < 10 && (
                    <section className="card">
                      <h2>Sua jornada no clube</h2>
                      <a href="#/introducao" className="secondary">{member.onboardingStep ? "Retomar introdução" : "Começar introdução"}</a>
                    </section>
                  )}
                  <div className="mobile-meeting">
                    <NextMeeting />
                  </div>
                  {!member.disabled?.includes("journey") && <Suspense fallback={null}><HomeJourney /></Suspense>}
                  <div className="row between feed-heading">
                    <h2>FEED DO CLUBE</h2>
                    <span className="muted small">Mais recentes</span>
                  </div>
                  <button
                    className="composer-prompt"
                    onClick={() => setComposer({})}
                  >
                    <Avatar person={person} />
                    <span>Compartilhe sua gameplay…</span>
                    <Icon name="plus" />
                  </button>
                  <Feed focus={focus} />
                </>
              ) : section === "jogos" ? (
                <GamesPage tab={parts[1] ?? "explorar"} />
              ) : section === "jogo" || section === "ciclo" ? (
                <GamePage
                  key={route}
                  id={parts[1]}
                  cycle={section === "ciclo"}
                />
              ) : section === "encontros" ? (
                <MeetingsPage />
              ) : section === "encontro" ? (
                <MeetingPage key={route} id={parts[1]} />
              ) : section === "perfil" ? (
                <ProfilePage key={parts.slice(1).join("/")} id={parts[1] ?? member.id} journey={parts[2] === "jornada"} />
              ) : section === "retrospectiva" ? (
                <Suspense fallback={<Loading />}><Retrospective /></Suspense>
              ) : section === "memorias" ? (
                <Suspense fallback={<Loading />}><Memories key={parts[1]} selected={parts[1]} /></Suspense>
              ) : section === "calendario" ? (
                <Suspense fallback={<Loading />}><Calendar /></Suspense>
              ) : section === "desafios" ? (
                <Suspense fallback={<Loading />}><Challenges key={parts[1]} selected={parts[1]} /></Suspense>
              ) : section === "listas" ? (
                <Suspense fallback={<Loading />}><GameLists key={parts[1]} selected={parts[1]} /></Suspense>
              ) : section === "diario" ? (
                <Suspense fallback={<Loading />}>
                  <Journal key={route} selected={parts[1]} gameId={new URLSearchParams(route.split("?")[1]).get("igdb") ?? undefined} />
                </Suspense>
              ) : section === "introducao" ? (
                <Suspense fallback={<Loading />}>
                  <Onboarding key={member.id} onProgress={(onboardingStep) => {
                    setMember({ ...member, onboardingStep });
                    if (onboardingStep >= 10) location.hash = "/";
                  }} />
                </Suspense>
              ) : section === "notificacoes" ? (
                <Notifications />
              ) : section === "configuracoes" ? (
                <Settings logout={logout} busy={loggingOut} appearance={appearance}
                  updateAppearance={(settings) => setAppearanceOverride({ id: member.id, settings })} />
              ) : section === "admin" ? (
                <Suspense fallback={<Loading />}>
                  <Admin />
                </Suspense>
              ) : (
                <Empty>
                  Esta página não foi encontrada.{" "}
                  <a href="#/">Voltar ao início</a>
                </Empty>
              )}
            </main>
            {!section && (
              <aside className="right-sidebar">
                <NextMeeting />
                <MemberPanel />
                <ActivePoll />
                <Welcome />
              </aside>
            )}
          </div>
        </div>
      </div>
      {navigation(true)}
      {composer && (
        <Composer meeting={composer.meeting} externalGame={composer.externalGame} close={() => setComposer(null)} />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast.achievement ? <AchievementIcon code={toast.achievement} size={40} recent /> : <Icon name="check" />}
          {toast.expression && person?.character && <Avatar person={person} expression={toast.expression} />}
          {toast.message}
          <button
            className="icon-button"
            aria-label="Fechar mensagem"
            onClick={() => setToast(null)}
          >
            <Icon name="close" />
          </button>
        </div>
      )}
    </Club.Provider>
  );
}
function Auth({ onLogin, resetToken }: { onLogin: () => Promise<void>; resetToken?: string }) {
  const [mode, setMode] = useState("login"),
    providers = useQuery<{ google: boolean; recovery?: boolean }>("/providers"),
    [error, setError] = useState(""),
    [googleBusy, setGoogleBusy] = useState(false);
  return (
    <main className="auth-layout">
      <section className="auth-story">
        <Brand />
        <div>
          <small className="eyebrow">BONS JOGOS. MELHORES COMPANHIAS.</small>
          <h1>
            A próxima fase
            <br />é com os amigos.
          </h1>
          <p>
            Um jogo por mês. Conversas sem pressa.
            <br />E muitas histórias para compartilhar.
          </p>
        </div>
        <img src="/design/retro-crt.svg" alt="" className="auth-crt" />
        <small>Nosso clube de jogos retrô.</small>
      </section>
      <section className="auth-form">
        <div className="mobile-brand">
          <Brand />
        </div>
        <small className="eyebrow">CLUBE DOS GAMERS</small>
        <h1>
          {mode === "register"
            ? "Seu lugar no clube."
            : mode === "recover"
              ? "Vamos recuperar seu acesso."
              : "Bom te ver de novo."}
        </h1>
        <p className="muted">
          {mode === "register"
            ? "Recebeu um convite? A jornada começa aqui."
            : mode === "recover"
              ? "Converse com a administração para verificar seu cadastro."
              : "Entre para acompanhar as conversas do clube."}
        </p>
        {resetToken ? (
          <ActionForm label="Redefinir senha" submit={async (data) => {
            if (data.get("password") !== data.get("confirm")) throw Error("As senhas precisam ser iguais");
            await api("/auth/reset-password", "POST", { token: resetToken, newPassword: data.get("password") });
            clearRequests();
            location.replace("/#/");
            await onLogin();
          }}>
            <Field label="Nova senha" name="password" type="password" minLength={12} maxLength={128} required autoComplete="new-password" />
            <Field label="Confirme a nova senha" name="confirm" type="password" required autoComplete="new-password" />
          </ActionForm>
        ) : mode === "recover" ? (
          <div className="card">
            {providers.data?.recovery ? <ActionForm label="Solicitar recuperação" submit={async (data) => {
              await api("/auth/request-password-reset", "POST", { email: data.get("email") });
              setMode("recover-sent");
            }}>
              <Field label="E-mail" name="email" type="email" required autoComplete="email" />
            </ActionForm> : <p>
              A recuperação automática por e-mail ainda está indisponível. Se
              você criou sua conta com Google, pode usar o botão de entrada com
              Google quando ele estiver disponível.
            </p>}
            <button className="secondary" onClick={() => setMode("login")}>
              Voltar para entrar
            </button>
          </div>
        ) : mode === "recover-sent" ? (
          <div className="card">
            <p role="status">Se o endereço puder receber a recuperação, você receberá um link por e-mail.</p>
            <button className="secondary" onClick={() => setMode("login")}>Voltar para entrar</button>
          </div>
        ) : (
          <>
            <ActionForm
              key={mode}
              label={
                mode === "register" ? "Criar minha conta" : "Entrar no clube"
              }
              done={() => {
                void onLogin();
              }}
              submit={async (d) => {
                await api(
                  mode === "register" ? "/register" : "/auth/sign-in/email",
                  "POST",
                  Object.fromEntries(d),
                );
              }}
            >
              {mode === "register" && (
                <>
                  <Field
                    label="Seu nome"
                    name="name"
                    required
                    autoComplete="name"
                    maxLength={100}
                  />
                  <Field
                    label="Código do convite"
                    name="invite"
                    required
                    autoComplete="off"
                  />
                </>
              )}
              <Field
                label="E-mail"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="voce@exemplo.com"
              />
              <Field
                label="Senha"
                name="password"
                type="password"
                required
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                minLength={mode === "register" ? 12 : 1}
                maxLength={128}
                placeholder={
                  mode === "register" ? "Pelo menos 12 caracteres" : "Sua senha"
                }
              />
            </ActionForm>
            {mode === "login" && (
              <button
                className="text-button muted"
                onClick={() => setMode("recover")}
              >
                Esqueci minha senha
              </button>
            )}
            <ErrorBox
              error={providers.error ?? error}
              retry={providers.error ? providers.retry : undefined}
            />
            {providers.data?.google && (
              <>
                <div className="or">
                  <span>ou</span>
                </div>
                <button
                  className="secondary wide"
                  disabled={googleBusy}
                  onClick={async () => {
                    setGoogleBusy(true);
                    try {
                      const r = await api<{ url: string }>(
                        "/google",
                        "POST",
                        {},
                      );
                      location.assign(r.url);
                    } catch (e) {
                      setError((e as Error).message);
                      setGoogleBusy(false);
                    }
                  }}
                >
                  Entrar com Google
                </button>
              </>
            )}
            <p className="auth-switch">
              {mode === "register"
                ? "Já faz parte do clube?"
                : "Recebeu um convite?"}{" "}
              <button
                className="text-button"
                onClick={() =>
                  setMode(mode === "register" ? "login" : "register")
                }
              >
                {mode === "register" ? "Entrar" : "Criar conta"}
              </button>
            </p>
          </>
        )}
        <small className="muted">
          Um espaço privado para os integrantes do clube.
        </small>
      </section>
    </main>
  );
}
function NextMeeting() {
  const { version } = useContextClub();
  const query = useQuery<Meeting[]>("/meetings", version);
  if (query.loading) return <Loading />;
  if (query.error) return <ErrorBox error={query.error} retry={query.retry} />;
  const next = query.data
    ?.filter((m) => m.starts >= Date.now() / 1000)
    .sort((a, b) => a.starts - b.starts)[0];
  return next ? (
    <MeetingCard meeting={next} />
  ) : (
    <section className="card">
      <small className="eyebrow">PRÓXIMO ENCONTRO</small>
      <p>Em breve, mais uma noite entre amigos.</p>
      <a href="#/encontros">Ver encontros →</a>
    </section>
  );
}
function MemberPanel() {
  const { people } = useContextClub();
  return (
    <section className="card">
      <div className="row between">
        <h3>Gente do clube</h3>
        <span className="badge">{people.length}</span>
      </div>
      {people.slice(0, 5).map((p) => (
        <a className="member-link row" href={"#/perfil/" + p.id} key={p.id}>
          <Avatar person={p} />
          <div>
            <strong>{p.name}</strong>
            <small>
              {p.nickname ? "@" + p.nickname : "Integrante do clube"}
            </small>
          </div>
        </a>
      ))}
      {people.length > 5 && (
        <details>
          <summary>Ver todos os integrantes</summary>
          {people.slice(5).map((p) => (
            <a className="member-link row" key={p.id} href={"#/perfil/" + p.id}>
              <Avatar person={p} />
              {p.name}
            </a>
          ))}
        </details>
      )}
    </section>
  );
}
function ActivePoll() {
  const { version } = useContextClub(),
    polls = useQuery<Poll[]>("/polls", version);
  const p = polls.data?.find((p) => p.closes > Date.now() / 1000);
  return p ? <PollCard poll={p} compact /> : null;
}
function Welcome() {
  const { version } = useContextClub(),
    settings = useQuery<{ key: string; value: string }[]>("/settings", version);
  const welcome = settings.data?.find((s) => s.key === "welcome")?.value;
  return welcome ? (
    <section className="card">
      <small className="eyebrow">RECADO DO CLUBE</small>
      <p className="prose">{welcome}</p>
    </section>
  ) : null;
}
import { useClub as useContextClub } from "./context";
function Notifications() {
  const { version, member } = useContextClub(),
    query = usePaged<Notice>("/notifications", version),
    [error, setError] = useState("");
  const labels: Record<string, string> = {
    like: "Sua publicação recebeu uma curtida.",
    comment: "Tem comentário novo na sua publicação.",
    mention: "Você foi mencionado em uma conversa.",
    cycles: "O jogo do mês foi escolhido.",
    polls: "Uma nova votação está aberta.",
    meetings: "Tem um novo encontro no clube.",
    admin: "Recado da administração",
  };
  return (
    <>
      <h1>Novidades do clube</h1>
      <ErrorBox error={query.error ?? error} retry={query.retry} />
      {query.loading && <Loading />}
      {query.data.map((n) => (
        <article
          className={"card notice " + (!n.seen ? "unread" : "")}
          key={n.id}
        >
          <small>{date(n.created)}</small>
          {n.kind === "achievement" && <AchievementIcon code={n.ref} size={48} recent />}
          <p>{n.message || labels[n.kind] || "Novidade no clube"}</p>
          <div className="row between">
            <a
              href={
                ["like", "comment", "mention"].includes(n.kind)
                  ? "#/?post=" + n.ref
                  : n.kind === "cycles"
                    ? "#/ciclo/" + n.ref
                    : n.kind === "meetings"
                      ? "#/encontro/" + n.ref
                      : n.kind === "polls"
                        ? "#/jogos/votacoes"
                        : n.kind === "challenge" ? "#/desafios/" + n.ref
                        : ["achievement", "mission"].includes(n.kind) ? "#/perfil/" + member.id + "/jornada" : "#/"
              }
            >
              Ver no clube →
            </a>
            {!n.seen && (
              <button
                className="text-button"
                onClick={async () => {
                  try {
                    await api("/notifications/" + n.id + "/read", "PUT");
                    invalidateQueries("/notifications");
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                Marcar como lida
              </button>
            )}
          </div>
        </article>
      ))}
      {!query.loading && !query.data.length && (
        <Empty icon="bell">
          Tudo tranquilo por aqui. As novidades aparecerão neste espaço.
        </Empty>
      )}
      {query.more && (
        <button
          onClick={query.next}
          disabled={query.busy}
          className="secondary"
        >
          Mais notificações
        </button>
      )}
    </>
  );
}
function Settings({
  logout,
  busy,
  appearance,
  updateAppearance,
}: {
  logout: () => Promise<void>;
  busy: boolean;
  appearance: Appearance;
  updateAppearance: (value: Appearance) => void;
}) {
  const { member } = useContextClub();
  const characterMotion = useCharacterMotion();
  return (
    <>
      <h1>Seu espaço, suas escolhas</h1>
      <section className="card">
        <h2>Conta e privacidade</h2>
        <p>
          As publicações e os dados dos encontros são acessíveis aos integrantes
          aprovados do clube.
        </p>
        <a className="button secondary" href={"#/perfil/" + member.id}>
          Editar meu perfil
        </a>
        <a className="button secondary" href="#/introducao">Introdução ao clube</a>
        <button
          className="text-button danger-text"
          disabled={busy}
          onClick={logout}
        >
          Encerrar sessão neste dispositivo
        </button>
      </section>
      <Suspense fallback={<Loading />}><AppearanceSettings appearance={appearance} update={updateAppearance} />{!member.disabled?.includes("social") && <AffinityPreference />}{!member.disabled?.includes("webPush") && <PushSettings />}</Suspense>
      <section className="card">
        <h2>Acessibilidade</h2>
        <label className="check">
          <input type="checkbox" checked={characterMotion} onChange={(event) => setCharacterMotion(event.currentTarget.checked)} />
          Animar personagens neste dispositivo
        </label>
      </section>
      <section className="card">
        <h2>Leve o clube com você</h2>
        <p>
          No menu do navegador, escolha “Adicionar à tela de início” ou
          “Instalar aplicativo”, quando disponível.
        </p>
        <p className="muted">
          Uma conexão é necessária para acessar os dados privados.
        </p>
      </section>
      {member.role === "admin" && (
        <a className="button secondary" href="#/admin">
          Administração do clube
        </a>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
