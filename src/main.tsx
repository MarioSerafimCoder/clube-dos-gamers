import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Member } from "../shared/contracts";
import {
  api,
  ApiError,
  clearRequests,
  date,
  relativeDate,
  useQuery,
  invalidateQueries,
  type Game,
  type Notice,
  type Person,
} from "./api";
import { Club } from "./context";
import { defaultAppearance, legacyDefaultAppearance, type Appearance } from "../shared/appearance";
import { applyAppearance, broadcastAppearance, clearActiveAppearance, clearAppearanceForLogout, clearQueuedAppearance, readQueuedAppearance, saveAppearanceCache, subscribeAppearance } from "./appearance-client";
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
import { Feed } from "./feed";
import { usePaged } from "./paged";
import { AchievementIcon } from "./achievement-icon";
import { clearFeedCache } from "./feed-cache";
import { requestFeedRefresh } from "./feed-events";

import "./style.css";
import "./experience.css";
import "./home.css";
import "./evolution06.css";
import "./social.css";
import "./console-themes.css";
const Admin = lazy(() => import("./admin"));
const Onboarding = lazy(() => import("./onboarding"));
const Journal = lazy(() => import("./journal"));
const GameLists = lazy(() => import("./game-lists"));
const Challenges = lazy(() => import("./challenges"));
const PushSettings = lazy(() => import("./push-settings"));
const Retrospective = lazy(() => import("./retrospective"));
const Memories = lazy(() => import("./memories"));
const Calendar = lazy(() => import("./calendar"));
const AppearanceSettings = lazy(() => import("./appearance-settings"));
const ConsoleThemeSettings = lazy(() => import("./console-theme-settings"));
const AffinityPreference = lazy(() => import("./affinity").then((module) => ({ default: module.AffinityPreference })));
const Composer = lazy(() => import("./feed-composer").then((module) => ({ default: module.Composer })));
const GamesPage = lazy(() => import("./games").then((module) => ({ default: module.GamesPage })));
const GamePage = lazy(() => import("./games").then((module) => ({ default: module.GamePage })));
const MeetingPage = lazy(() => import("./meetings").then((module) => ({ default: module.MeetingPage })));
const MeetingsPage = lazy(() => import("./meetings").then((module) => ({ default: module.MeetingsPage })));
const ProfilePage = lazy(() => import("./profile").then((module) => ({ default: module.ProfilePage })));
const ClubPage = lazy(() => import("./club").then((module) => ({ default: module.ClubPage })));
const CelebrationCenter = lazy(() => import("./social").then((module) => ({ default: module.CelebrationCenter })));
const SocialPrivacySettings = lazy(() => import("./social").then((module) => ({ default: module.SocialPrivacySettings })));
const HomeSidebar = lazy(() => import("./home-widgets").then((module) => ({ default: module.HomeSidebar })));
const HomeHighlights = lazy(() => import("./home-widgets").then((module) => ({ default: module.HomeHighlights })));
function App() {
  const [member, setMember] = useState<Member | null>(null),
    [checking, setChecking] = useState(true),
    [sessionError, setSessionError] = useState(""),
    [route, setRoute] = useState(location.hash.slice(1) || "/"),
    [quickActions, setQuickActions] = useState(false),
    [refreshingHome, setRefreshingHome] = useState(false),
    [homeFeedReady, setHomeFeedReady] = useState(false),
    [socialReady, setSocialReady] = useState(false),
    [noticesReady, setNoticesReady] = useState(false),
    [wideLayout, setWideLayout] = useState(() => typeof window !== "undefined" && matchMedia("(min-width: 1200px)").matches),
    [version, setVersion] = useState(0),
    [composer, setComposer] = useState<{
      meeting?: number;
      externalGame?: { provider: "igdb"; id: number; title: string };
    } | null>(null),
    [toast, setToast] = useState<{ message: string; expression?: Expression; achievement?: string } | null>(null),
    [loggingOut, setLoggingOut] = useState(false);
  const activeRoute = useRef(route), homeScroll = useRef(0), touchStart = useRef<number | null>(null),
    sessionCheckRef = useRef<() => Promise<void>>(async () => {});
  const [appearanceOverride, setAppearanceOverride] = useState<{ id: string; settings: Appearance }>();
  const appearance = member?.status === "active"
    ? appearanceOverride?.id === member.id ? appearanceOverride.settings : member.appearance ?? defaultAppearance
    : defaultAppearance;
  useEffect(() => {
    if (member?.status !== "active") return;
    applyAppearance(member.id, appearance);
    if (appearance.mode !== "system") return;
    const system = matchMedia("(prefers-color-scheme: dark)");
    const change = () => applyAppearance(member.id, appearance);
    system.addEventListener("change", change);
    return () => system.removeEventListener("change", change);
  }, [member?.id, member?.status, appearance]);
  useEffect(() => {
    if (!appearance.sound) return;
    const arm = () => prepareFeedback(appearance);
    window.addEventListener("pointerdown", arm, { once: true });
    window.addEventListener("keydown", arm, { once: true });
    return () => { window.removeEventListener("pointerdown", arm); window.removeEventListener("keydown", arm); };
  }, [appearance]);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const updateAppearance = useCallback((next: Appearance) => {
    if (!member || member.status !== "active") return;
    setMember((current) => current?.id === member.id ? { ...current, appearance: next } : current);
    setAppearanceOverride({ id: member.id, settings: next });
    applyAppearance(member.id, next);
    saveAppearanceCache(member.id, next);
    broadcastAppearance(member.id, next);
  }, [member?.id, member?.status]);
  useEffect(() => {
    if (member?.status !== "active") return;
    return subscribeAppearance((id, next) => {
      if (id !== member.id) return;
      setMember((current) => current?.id === id ? { ...current, appearance: next } : current);
      setAppearanceOverride({ id, settings: next });
      applyAppearance(id, next);
    });
  }, [member?.id, member?.status]);
  const routeSection = route.split("?")[0].split("/").filter(Boolean)[0] ?? "";
  const loadDirectory = member?.status === "active" && (routeSection !== "" || composer !== null || wideLayout && homeFeedReady);
  const loadGames = member?.status === "active" && (routeSection !== "" || composer !== null || wideLayout && homeFeedReady);
  const directory = useQuery<Person[]>(
      loadDirectory ? "/members" : null,
      version,
    ),
    games = useQuery<Game[]>(
      loadGames ? "/games" : null,
      version,
    );
  const notices = useQuery<Notice[]>(
    member?.status === "active" && noticesReady ? "/notifications" : null,
    version,
  );
  useEffect(() => {
    const query = matchMedia("(min-width: 1200px)"), update = () => setWideLayout(query.matches);
    update(); query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (member?.status !== "active" || routeSection === "" && !homeFeedReady) return;
    const schedule = () => { setSocialReady(true); setNoticesReady(true); };
    const requestIdle = (window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
    if (requestIdle) {
      const handle = requestIdle.call(window, schedule, { timeout: 2000 });
      return () => window.cancelIdleCallback(handle);
    }
    const handle = globalThis.setTimeout(schedule, 0);
    return () => globalThis.clearTimeout(handle);
  }, [member?.id, member?.status, routeSection, homeFeedReady]);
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
      const current = await api<Member>("/me");
      if (member?.id && member.id !== current.id) await clearFeedCache(member.id);
      setAppearanceOverride(undefined);
      if (current.status === "active") {
        const resolved = readQueuedAppearance(current.id) ?? current.appearance ?? defaultAppearance;
        setMember({ ...current, appearance: resolved });
        saveAppearanceCache(current.id, resolved);
        applyAppearance(current.id, resolved);
      } else setMember(current);
    } catch (e) {
      if (member?.id && e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        await clearFeedCache(member.id);
        clearAppearanceForLogout(member.id);
      } else if (e instanceof ApiError && (e.status === 401 || e.status === 403)) clearActiveAppearance();
      applyAppearance("guest", legacyDefaultAppearance);
      setMember(null);
      if (!(e instanceof ApiError && e.status === 401))
        setSessionError((e as Error).message);
    } finally {
      setChecking(false);
    }
  }
  sessionCheckRef.current = check;
  useEffect(() => {
    const verify = () => { void sessionCheckRef.current(); };
    window.addEventListener("clube-auth-invalid", verify);
    return () => window.removeEventListener("clube-auth-invalid", verify);
  }, []);
  useEffect(() => {
    void check();
    const change = () => {
      const previous = activeRoute.current;
      let next = location.hash.slice(1) || "/";
      if (new URLSearchParams(next.split("?")[1]).get("compose") === "1") {
        setComposer({});
        next = "/";
        history.replaceState(history.state, "", location.pathname + location.search + "#/");
      }
      if (next === "/") { setHomeFeedReady(false); setNoticesReady(false); setSocialReady(false); }
      if (previous === "/") homeScroll.current = window.scrollY;
      activeRoute.current = next;
      setRoute(next);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    if (route === "/" && !homeFeedReady) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, route === "/" ? homeScroll.current : 0));
    return () => cancelAnimationFrame(frame);
  }, [route, homeFeedReady]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    document.title = "Clube dos Gamers";
  }, [route]);
  const playFeedback = useCallback((cue: FeedbackCue) => feedback(cue, appearance), [appearance]);
  const notify = useCallback((message: string, expression?: Expression, cue?: FeedbackCue, achievement?: string) => {
    setToast({ message, expression, achievement });
    playFeedback(cue ?? (expression === "celebrate" ? "celebrate" : "confirm"));
  }, [playFeedback]);
  useEffect(() => {
    if (member?.status !== "active") return;
    const sync = async () => {
      const queued = readQueuedAppearance(member.id);
      if (!queued) return;
      try {
        const saved = await api<Appearance>("/appearance", "PUT", queued);
        clearQueuedAppearance(member.id);
        updateAppearance(saved);
        invalidateQueries("/appearance");
        notify("Tema sincronizado", undefined, "confirm");
      } catch (reason) {
        if (reason instanceof ApiError && [401, 403].includes(reason.status)) clearAppearanceForLogout(member.id);
      }
    };
    void sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, [member?.id, member?.status, updateAppearance, notify]);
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
      if (member) {
        await clearFeedCache(member.id);
        void import("./catalog").then((module) => module.clearCatalogNavigation(member.id));
        clearAppearanceForLogout(member.id);
      }
      applyAppearance("guest", legacyDefaultAppearance);
      setMember(null);
      setComposer(null);
      setToast(null);
      setHomeFeedReady(false); setNoticesReady(false); setSocialReady(false);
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
  const compose = useCallback((meeting?: number, externalGame?: { provider: "igdb"; id: number; title: string }) =>
    setComposer({ meeting, externalGame }), []);
  const clubValue = useMemo(() => member ? ({
    member, people: directory.data ?? [], games: games.data ?? [], version, refresh, notify, playFeedback, compose, updateAppearance,
  }) : null, [member, directory.data, games.data, version, refresh, notify, playFeedback, compose, updateAppearance]);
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
  const person: Person = { id: member.id, name: member.name ?? "Meu perfil", nickname: member.nickname ?? null,
      profile: member.profile ?? "{}", avatar: member.avatar ?? null, cover: member.cover ?? null, character: member.character ?? null },
    parts = route.split("?")[0].split("/").filter(Boolean),
    section = parts[0] ?? "",
    routeParams = new URLSearchParams(route.split("?")[1]),
    focus = Number(routeParams.get("post")) || undefined,
    focusComment = Number(routeParams.get("comment")) || undefined;
  const feature = pageFeature(route);
  const paused = feature && member.disabled?.includes(feature);
  const nav = [
    ["", "Início", "home"],
    ["jogos", "Jogos", "game"],
    ["criar", "Criar", "plus"],
    ["clube", "Clube", "calendar"],
    ["perfil/" + member.id, "Perfil", "user"],
  ] as const;
  const navigation = (mobile = false) => (
    <nav
      className={mobile ? "bottom-nav" : "side-nav"}
      aria-label={mobile ? "Navegação principal móvel" : "Navegação principal"}
    >
      {nav.map(([href, label, icon]) =>
        href === "criar" ? (
          <button
            key={href}
            className="nav-publish"
            aria-haspopup="dialog"
            aria-expanded={quickActions}
            onClick={() => setQuickActions(true)}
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
                  : href === "clube"
                    ? ["clube", "encontros", "encontro", "calendario", "memorias", "desafios"].includes(section)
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
    <Club.Provider value={clubValue!}>
      {socialReady && <Suspense fallback={null}><CelebrationCenter /></Suspense>}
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
                        clube: "Clube",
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
              onTouchStart={(event) => { touchStart.current = event.touches[0]?.clientY ?? null; }}
              onTouchEnd={(event) => {
                const delta = (event.changedTouches[0]?.clientY ?? 0) - (touchStart.current ?? 0);
                touchStart.current = null;
                if (!section && window.scrollY <= 0 && delta > 72 && !refreshingHome) {
                  setRefreshingHome(true); requestFeedRefresh(); window.setTimeout(() => setRefreshingHome(false), 700);
                }
              }}
              onClickCapture={(event) => {
                if (event.target instanceof Element && event.target.closest(".tabs a, .tabs button")) playFeedback("select");
              }}>
              {section !== "" && <ErrorBox error={directory.error} retry={directory.retry} />}
              {section !== "" && <ErrorBox error={games.error} retry={games.retry} />}
              {paused ? <Empty>Este recurso está pausado. <a href="#/">Voltar ao início</a></Empty> : section === "" ? (
                <>
                  <h1 className="sr-only">Início do Clube dos Gamers</h1>
                  <div className="row between feed-heading">
                    <h2>FEED DO CLUBE</h2>
                    <button className="text-button feed-refresh" disabled={refreshingHome} onClick={() => {
                      setRefreshingHome(true); requestFeedRefresh(); window.setTimeout(() => setRefreshingHome(false), 700);
                    }}>{refreshingHome ? "Atualizando…" : "Atualizar"}</button>
                  </div>
                  <button
                    className="composer-prompt"
                    onClick={() => setComposer({})}
                  >
                    <Avatar person={person} />
                    <span>Compartilhe sua gameplay…</span>
                    <Icon name="plus" />
                  </button>
                  {refreshingHome && <p className="refresh-status" role="status">Atualizando o feed…</p>}
                  <Feed focus={focus} focusComment={focusComment} onReady={() => setHomeFeedReady(true)} />
                  {homeFeedReady && <Suspense fallback={null}><HomeHighlights /></Suspense>}
                </>
              ) : section === "jogos" ? (
                <Suspense fallback={<Loading />}><GamesPage tab={parts[1] ?? "explorar"} /></Suspense>
              ) : section === "salvos" ? (
                <><h1>Publicações salvas</h1><Feed filter="saved=1" focus={focus} focusComment={focusComment} /></>
              ) : section === "jogo" || section === "ciclo" ? (
                <Suspense fallback={<Loading />}><GamePage
                  key={route}
                  id={parts[1]}
                  cycle={section === "ciclo"}
                /></Suspense>
              ) : section === "encontros" ? (
                <Suspense fallback={<Loading />}><MeetingsPage /></Suspense>
              ) : section === "clube" ? (
                <Suspense fallback={<Loading />}><ClubPage /></Suspense>
              ) : section === "encontro" ? (
                <Suspense fallback={<Loading />}><MeetingPage key={route} id={parts[1]} /></Suspense>
              ) : section === "perfil" && parts[2] === "temas" ? (
                parts[1] === member.id ? <Suspense fallback={<Loading />}><ConsoleThemeSettings appearance={appearance} update={updateAppearance} /></Suspense>
                  : <Empty>As preferências de aparência são privadas. <a href={"#/perfil/" + member.id}>Voltar ao meu perfil</a></Empty>
              ) : section === "perfil" ? (
                <Suspense fallback={<Loading />}><ProfilePage key={parts.slice(1).join("/")} id={parts[1] ?? member.id} journey={parts[2] === "jornada"} /></Suspense>
              ) : section === "retrospectiva" ? (
                <Suspense fallback={<Loading />}><Retrospective /></Suspense>
              ) : section === "memorias" ? (
                <Suspense fallback={<Loading />}><Memories key={parts[1]} selected={parts[1]} /></Suspense>
              ) : section === "calendario" ? (
                <Suspense fallback={<Loading />}><Calendar /></Suspense>
              ) : section === "desafios" ? (
                  <Suspense fallback={<Loading />}><Challenges key={route} selected={parts[1]} quickNew={new URLSearchParams(route.split("?")[1]).get("novo") === "1"} /></Suspense>
              ) : section === "listas" ? (
                <Suspense fallback={<Loading />}><GameLists key={parts[1]} selected={parts[1]} /></Suspense>
              ) : section === "diario" ? (
                <Suspense fallback={<Loading />}>
                  <Journal key={route} selected={parts[1]} gameId={new URLSearchParams(route.split("?")[1]).get("igdb") ?? undefined} quickNew={new URLSearchParams(route.split("?")[1]).get("novo") === "1"} />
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
                  updateAppearance={updateAppearance} />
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
            {!section && wideLayout && homeFeedReady && <aside className="right-sidebar"><Suspense fallback={<Loading label="Carregando painel do clube" />}><HomeSidebar /></Suspense></aside>}
          </div>
        </div>
      </div>
      {navigation(true)}
      {quickActions && <QuickActions close={() => setQuickActions(false)} compose={() => { setQuickActions(false); setComposer({}); }} />}
      {composer && (
        <Suspense fallback={null}><Composer meeting={composer.meeting} externalGame={composer.externalGame} close={() => setComposer(null)} /></Suspense>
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
function QuickActions({ close, compose }: { close: () => void; compose: () => void }) {
  return <Modal title="Criar no clube" close={close} className="quick-actions-dialog">
    <p className="muted">Escolha uma ação. Você poderá completar os detalhes depois.</p>
    <div className="quick-actions-grid">
      <button className="quick-action" onClick={compose}><Icon name="plus" /><span><strong>Publicar no feed</strong><small>Compartilhe uma ideia ou conquista</small></span></button>
      <button className="quick-action" onClick={compose}><Icon name="photo" /><span><strong>Compartilhar foto</strong><small>Adicione fotos e uma legenda</small></span></button>
      <a className="quick-action" href="#/diario?novo=1" onClick={close}><Icon name="game" /><span><strong>Registrar jogo</strong><small>Anote uma sessão no diário</small></span></a>
      <a className="quick-action" href="#/jogos/explorar" onClick={close}><Icon name="check" /><span><strong>Avaliar jogo</strong><small>Encontre o jogo e abra sua ficha</small></span></a>
      <a className="quick-action" href="#/desafios?novo=1" onClick={close}><Icon name="calendar" /><span><strong>Criar desafio</strong><small>Convide o clube para jogar</small></span></a>
    </div>
  </Modal>;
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
import { useClub as useContextClub } from "./context";
function Notifications() {
  const { version, member } = useContextClub(),
    query = usePaged<Notice>("/notifications", version),
    [error, setError] = useState(""),
    [filter, setFilter] = useState("all"),
    [markingAll, setMarkingAll] = useState(false);
  const labels: Record<string, string> = {
    like: "Sua publicação recebeu uma curtida.", comment: "Tem comentário novo na sua publicação.",
    mention: "Você foi mencionado em uma conversa.", cycles: "O jogo do mês foi escolhido.",
    polls: "Uma nova votação está aberta.", meetings: "Tem um novo encontro no clube.", admin: "Recado da administração",
  };
  const filters = [["all", "Todas"], ["interactions", "Interações"], ["achievements", "Conquistas"], ["club", "Clube"]] as const;
  const filtered = query.data.filter((item) => filter === "all" ||
    (filter === "interactions" && ["like", "comment", "mention"].includes(item.kind)) ||
    (filter === "achievements" && ["achievement", "mission"].includes(item.kind)) ||
    (filter === "club" && !["like", "comment", "mention", "achievement", "mission"].includes(item.kind)));
  const periods = new Map<string, Notice[]>();
  const localDay = (seconds: number) => new Date(seconds * 1000).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const today = localDay(Date.now() / 1000), todayMs = new Date(today + "T12:00:00-03:00").getTime();
  for (const item of filtered) {
    const day = localDay(item.created), age = (todayMs - new Date(day + "T12:00:00-03:00").getTime()) / 86400000;
    const period = day === today ? "Hoje" : age <= 7 ? "Últimos 7 dias" : "Anteriores";
    periods.set(period, [...(periods.get(period) ?? []), item]);
  }
  const destination = (item: Notice) => {
    if (["like", "comment", "mention"].includes(item.kind)) {
      const [post, comment] = item.ref.split(":");
      return /^\d+$/.test(post) ? "#/?post=" + post + (comment && /^\d+$/.test(comment) ? "&comment=" + comment : "") : "#/";
    }
    return item.kind === "cycles" ? "#/ciclo/" + item.ref : item.kind === "meetings" ? "#/encontro/" + item.ref
      : item.kind === "polls" ? "#/jogos/votacoes" : item.kind === "challenge" ? "#/desafios/" + item.ref
      : ["achievement", "mission"].includes(item.kind) ? "#/perfil/" + member.id + "/jornada" : "#/";
  };
  return <>
    <h1>Novidades do clube</h1>
    <ErrorBox error={query.error ?? error} retry={query.retry} />
    <div className="notice-toolbar">
      <div className="notice-filters" aria-label="Filtrar notificações">
        {filters.map(([value, label]) => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
      {query.data.some((item) => !item.seen) && <button className="text-button" disabled={markingAll} onClick={async () => {
        setMarkingAll(true); setError("");
        try { await api("/notifications/read-all", "PUT"); invalidateQueries("/notifications"); }
        catch (reason) { setError((reason as Error).message); }
        finally { setMarkingAll(false); }
      }}>{markingAll ? "Atualizando…" : "Marcar todas como lidas"}</button>}
    </div>
    {query.loading && <Loading />}
    {["Hoje", "Últimos 7 dias", "Anteriores"].map((period) => periods.has(period) && <section className="notice-period" key={period}>
      <h2>{period}</h2>
      {periods.get(period)!.map((item) => {
        const icon: "heart" | "comment" | "people" | "game" | "check" | "calendar" | "shield" | "bell" =
          item.kind === "like" ? "heart" : item.kind === "comment" ? "comment" : item.kind === "mention" ? "people"
          : ["cycles", "challenge"].includes(item.kind) ? "game" : item.kind === "polls" || item.kind === "mission" ? "check"
          : item.kind === "meetings" ? "calendar" : item.kind === "admin" ? "shield" : "bell";
        return <article className={"notice-row " + (!item.seen ? "unread" : "")} key={item.id}>
          <a className="notice-target" href={destination(item)} aria-label={(item.message || labels[item.kind] || "Novidade no clube") + ", " + date(item.created)} onClick={() => {
            if (!item.seen) void api("/notifications/" + item.id + "/read", "PUT").then(() => invalidateQueries("/notifications"), () => {});
          }}>
            {item.kind === "achievement" ? <AchievementIcon code={item.ref} size={42} recent /> : <span className="notice-kind-icon"><Icon name={icon} /></span>}
            <span className="notice-message"><strong>{item.message || labels[item.kind] || "Novidade no clube"}{!item.seen && <span className="notice-unread-label"> · Não lida</span>}</strong></span>
            <time className="notice-time" dateTime={new Date(item.created * 1000).toISOString()} aria-label={date(item.created)} title={date(item.created)}>{relativeDate(item.created)}</time>
          </a>
          {!item.seen && <button className="notice-read" aria-label="Marcar como lida" title="Marcar como lida" onClick={async () => {
            try { await api("/notifications/" + item.id + "/read", "PUT"); invalidateQueries("/notifications"); }
            catch (reason) { setError((reason as Error).message); }
          }}><Icon name="check" /><span className="sr-only">Marcar como lida</span></button>}
        </article>;
      })}
    </section>)}
    {!query.loading && !query.data.length && <Empty icon="bell">Tudo tranquilo por aqui. As novidades aparecerão neste espaço.</Empty>}
    {!query.loading && query.data.length > 0 && !filtered.length && <Empty icon="bell">Nenhuma novidade nesta categoria.</Empty>}
    {query.more && <button onClick={query.next} disabled={query.busy} className="secondary">Mais notificações</button>}
  </>;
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
      <Suspense fallback={<Loading />}><AppearanceSettings appearance={appearance} update={updateAppearance} />{!member.disabled?.includes("social") && <><SocialPrivacySettings /><AffinityPreference /></>}{!member.disabled?.includes("webPush") && <PushSettings />}</Suspense>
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
