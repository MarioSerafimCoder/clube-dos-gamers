import { oauthErrorMessage } from "./oauth-error";
import { useGameOptions } from "./game-options";
import { enterRoute } from "./motion";
import { useProgressionFeedback } from "./progression-feedback";
import { lazy, Profiler, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { diagnostic, diagnosticCommit, performanceEnabled } from "./performance";
import { clearFeedDraft } from "./feed-draft";
import { announceLogout, bindPrivateMember, onPrivateReset, onRemoteLogout, privateGeneration, privateMember, resetPrivateSession } from "./private-session";
import { catalogRoute, readNavigation, rememberNavigation, restoreNavigation } from "./navigation-state";
import { PersistentSections, retainedSection } from "./persistent-navigation";
import { afterUsefulFeed } from "./prefetch";
import { loadScreen, prepareScreen, type MainScreen } from "./screen-modules";
import { createRoot } from "react-dom/client";
import type { Member } from "../shared/contracts";
import {
  api,
  ApiError,
  date,
  relativeDate,
  useQuery,
  invalidateQueries,
  primeSessionProfile,
  restorePrivateQueries,
  prefetchQuery,
  sessionPerson,
  type Notice,
  type Person,
} from "./api";
import { Club, Session, type SharedGame } from "./context";
import { defaultAppearance, type Appearance } from "../shared/appearance-values";
import { applyAppearance, broadcastAppearance, clearActiveAppearance, clearAppearanceForLogout, clearQueuedAppearance, readQueuedAppearance, saveAppearanceCache, subscribeAppearance } from "./appearance-client";
import { pageFeature } from "../shared/feature-values";
import { feedback, prepareFeedback, type FeedbackCue } from "./feedback";
import {
  ActionForm,
  Avatar,
  Brand,
  Empty,
  ErrorBox,
  Field,
  Icon,
  Loading,
} from "./ui";
import { ThemeEntry } from "./theme-entry";
import { Home } from "./home-widgets";
import { usePaged } from "./paged";
import { AchievementIcon } from "./achievement-icon";
import { prepareProfileFeed } from "./feed-cache";

import "./style.css";
import "./experience.css";
import "./home.css";
import "./evolution06.css";
import "./social.css";
import "./club.css";
import "./console-themes.css";
import "./arcade-modern.css";
import "./super-nintendo.css";
import "./mega-drive.css";
import "./evolution10.css";
import "./experience-v2.css";
import "./playstation.css";
import "./game-boy.css";
import "./motion.css";
import "./accessibility.css";
import "./game-boy-color.css";
import "./console-hardware.css";
import "./theme-surfaces.css";
import "./theme-gifs.css";
import "./title-font.css";
import "./icons.css";
import "./ux-refinement.css";
const Admin = lazy(() => import("./admin"));
const ManualPage = lazy(() => import("./manual"));
const manualPath = /^\/manual(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/;
const Onboarding = lazy(() => import("./onboarding"));
const GameLists = lazy(() => import("./game-lists"));
const PushSettings = lazy(() => import("./push-settings"));
const Memories = lazy(() => import("./memories"));
const Calendar = lazy(() => import("./calendar"));
const AppearanceSettings = lazy(() => import("./appearance-settings"));
const ConsoleThemeSettings = lazy(() => import("./console-theme-settings"));
const Composer = lazy(() => import("./feed-composer").then((module) => ({ default: module.Composer })));
const GamesPage = lazy(() => loadScreen("games").then((module) => ({ default: module.GamesPage })));
const GamePage = lazy(() => loadScreen("games").then((module) => ({ default: module.GamePage })));
const MeetingPage = lazy(() => import("./meetings").then((module) => ({ default: module.MeetingPage })));
const MeetingsPage = lazy(() => import("./meetings").then((module) => ({ default: module.MeetingsPage })));
const ProfilePage = lazy(() => loadScreen("profile").then((module) => ({ default: module.ProfilePage })));
const ClubPage = lazy(() => loadScreen("club").then((module) => ({ default: module.ClubPage })));
// Optional UI must never tear down an already usable feed if the connection
// disappears during the deferred chunk download.
function DeferredCelebrations({ onActive, route }: { onActive: (value: boolean) => void; route: string }) {
  const [Center, setCenter] = useState<typeof import("./social").CelebrationCenter>();
  useEffect(() => {
    let mounted = true;
    const load = () => {
      if (!navigator.onLine) return;
      void import("./social").then(module => {
        if (mounted) setCenter(() => module.CelebrationCenter);
        window.removeEventListener("online", load);
      }).catch(() => { /* Keep the existing feed available offline. */ });
    };
    window.addEventListener("online", load);
    load();
    return () => { mounted = false; window.removeEventListener("online", load); };
  }, []);
  return Center ? <Center onActive={onActive} route={route} /> : null;
}
const SocialPrivacySettings = lazy(() => import("./social").then((module) => ({ default: module.SocialPrivacySettings })));
function App() {
  const [celebrating, setCelebrating] = useState(false);
  const [member, setMember] = useState<Member | null>(null),
    [checking, setChecking] = useState(true),
    [sessionError, setSessionError] = useState(""),
    [oauthError, setOauthError] = useState(""),
    [route, setRoute] = useState(location.hash.slice(1) || "/"),
    [homeFeedReady, setHomeFeedReady] = useState(false),
    [homeVisited, setHomeVisited] = useState(false),
    [socialReady, setSocialReady] = useState(false),
    [noticesReady, setNoticesReady] = useState(false),
    [version, setVersion] = useState(0),
    [composer, setComposer] = useState<{
      meeting?: number;
      game?: SharedGame;
      files?: File[];
    } | null>(null),
    [toast, setToast] = useState<{ message: string; achievement?: string; cue?: FeedbackCue } | null>(null),
    [loggingOut, setLoggingOut] = useState(false);
  const displayedRoute = useRef(route);
  const publicationPicker = useRef<HTMLInputElement>(null);
  const composerBack = useRef<(() => boolean) | null>(null);
  const composerHistory = useRef<string | null>(null);
  const composerOpener = useRef<HTMLElement | null>(null);
  const restoreComposerFocus = useCallback(() => {
    const opener = composerOpener.current;
    composerOpener.current = null;
    requestAnimationFrame(() => {
      if (opener?.isConnected && opener.getClientRects().length) opener.focus({ preventScroll: true });
    });
  }, []);
  const registerComposerBack = useCallback((handler: (() => boolean) | null) => {
    composerBack.current = handler;
  }, []);
  const composerOpen = composer !== null;
  useLayoutEffect(() => {
    if (!composerOpen || !member || composerHistory.current) return;
    const key = crypto.randomUUID();
    composerHistory.current = key;
    history.pushState({ ...history.state, clubComposer: key }, "", location.href);
  }, [composerOpen, member?.id]);
  const closeComposer = useCallback(() => {
    const key = composerHistory.current;
    composerHistory.current = null;
    setComposer(null);
    restoreComposerFocus();
    if (key && history.state?.clubComposer === key) history.back();
  }, [restoreComposerFocus]);
  useEffect(() => {
    const back = () => {
      const key = composerHistory.current;
      if (!key || history.state?.clubComposer === key) return;
      // The editor owns one history entry. Internal steps consume Back
      // without changing the screen beneath it.
      if ((location.hash.slice(1) || "/") === activeRoute.current && composerBack.current?.()) {
        history.pushState({ ...history.state, clubComposer: key }, "", location.href);
        return;
      }
      composerHistory.current = null;
      setComposer(null);
      if ((location.hash.slice(1) || "/") === activeRoute.current) restoreComposerFocus();
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [restoreComposerFocus]);
  useLayoutEffect(() => {
    const cleanup = enterRoute(displayedRoute.current, route);
    displayedRoute.current = route;
    return cleanup;
  }, [route]);
  const activeRoute = useRef(route),
    logoutAccount = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (member?.status !== "active" || route !== location.hash.slice(1)) return;
    const [path, search] = route.split("?");
    const profile = "/perfil/" + member.id;
    const destination = path === "/salvos" ? profile + "/publicacoes/salvas" :
      path.replace(/^(\/perfil\/[^/]+)\/(jornada|salvos)$/, (_, prefix: string, legacy: string) =>
        legacy === "jornada" ? prefix + "/conquistas" :
          prefix === profile ? profile + "/publicacoes/salvas" : prefix);
    if (path === destination) return;
    const next = destination + (search === undefined ? "" : "?" + search);
    history.replaceState(history.state, "", location.pathname + location.search + "#" + next);
    activeRoute.current = next;
    setRoute(next);
  }, [route, member?.id, member?.status]);
  const [logoutError, setLogoutError] = useState("");
  useEffect(() => onPrivateReset((previous) => {
    if (previous) clearAppearanceForLogout(previous);
    else clearActiveAppearance();
    applyAppearance("guest", defaultAppearance);
    setMember(null); setChecking(false); setSessionError("");
    composerHistory.current = null;
    composerOpener.current = null;
    setComposer(null); setToast(null); setAppearanceOverride(undefined);
    setHomeFeedReady(false); setHomeVisited(false); setNoticesReady(false); setSocialReady(false);
    if ("serviceWorker" in navigator) navigator.serviceWorker.controller?.postMessage({ type: "LOGOUT" });
  }), []);
  const [appearanceOverride, setAppearanceOverride] = useState<{ id: string; settings: Appearance }>();
  useEffect(() => {
    const url = new URL(location.href), code = url.searchParams.get("error");
    if (!code) return;
    url.searchParams.delete("error");
    url.searchParams.delete("error_description");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    setOauthError(oauthErrorMessage(code));
  }, []);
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
  const loadDirectory = member?.status === "active" && (["clube", "ciclo", "encontro", "admin", "listas"].includes(routeSection) || composer !== null);
  const needsGameOptions = ["admin", "listas"].includes(routeSection) || route.split("?")[0] === "/jogos/votacoes";
  const loadGames = member?.status === "active" && (needsGameOptions || composer !== null);
  const directory = useQuery<Person[]>(
      loadDirectory ? "/members" : null,
      version,
    );
  const peopleById = useMemo(() => new Map<string, Person>(directory.data?.map(person => [person.id, person])), [directory.data]);
  const gameOptions = useGameOptions(loadGames, version);
  const notices = useQuery<Notice[]>(
    member?.status === "active" && noticesReady ? "/notifications" : null,
    version,
  );
  useEffect(() => {
    if (member?.status !== "active" || routeSection === "manual" || routeSection === "" && !homeFeedReady) return;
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
        invalidateQueries("/progression", "/notifications"), () => {});
    };
    window.addEventListener("online", recover);
    return () => window.removeEventListener("online", recover);
  }, [member?.id, member?.status]);
  async function check() {
    const generation = privateGeneration();
    setChecking(true);
    setSessionError("");
    try {
      const current = await api<Member>("/me");
      if (generation !== privateGeneration()) return;
      if (current.status === "active") bindPrivateMember(current.id);
      else resetPrivateSession("authorization");
      setAppearanceOverride(undefined);
      if (current.status === "active") {
        restorePrivateQueries(current.id);
        restoreNavigation(current.id);
        primeSessionProfile(current);
        const resolved = { ...(current.appearance ?? defaultAppearance), ...readQueuedAppearance(current.id)?.patch };
        setMember({ ...current, appearance: resolved });
        saveAppearanceCache(current.id, resolved);
        applyAppearance(current.id, resolved);
      } else setMember(current);
    } catch (e) {
      if (generation !== privateGeneration()) return;
      resetPrivateSession("authorization");
      if (!(e instanceof ApiError && e.status === 401))
        setSessionError((e as Error).message);
    } finally {
      if (generation === privateGeneration()) setChecking(false);
    }
  }
  useEffect(() => onRemoteLogout(account => {
    const current = privateMember() ?? member?.id;
    if (!current || current === account) { clearFeedDraft(account); resetPrivateSession("logout"); }
  }), [member?.id]);
  useEffect(() => {
    const verify = () => resetPrivateSession("authorization");
    window.addEventListener("clube-auth-invalid", verify);
    return () => window.removeEventListener("clube-auth-invalid", verify);
  }, []);
  useEffect(() => {
    const update = (event: Event) => {
      const person = (event as CustomEvent<Person>).detail;
      setMember(current => current?.id === person.id ? { ...current, ...person } : current);
    };
    window.addEventListener("clube-profile-updated", update);
    return () => window.removeEventListener("clube-profile-updated", update);
  }, []);
  useEffect(() => {
    void check();
    let detailEntry: { from: string; to: string; member: string; time: number } | undefined;
    const rememberEntry = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      const owner = privateMember();
      if (!link || link.hasAttribute("data-game-return") || !owner || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
          link.target && link.target !== "_self") return;
      const url = new URL(link.href);
      const to = url.hash.slice(1);
      if (url.origin !== location.origin || url.pathname !== location.pathname ||
          !/^\/(?:jogo|ciclo)\/[^/?]+/.test(to) || to === activeRoute.current) return;
      detailEntry = { from: activeRoute.current, to, member: owner, time: Date.now() };
    };
    const change = () => {
      const previous = activeRoute.current;
      let next = location.hash.slice(1) || "/";
      if (new URLSearchParams(next.split("?")[1]).get("compose") === "1") {
        setComposer({});
        next = "/";
        history.replaceState(history.state, "", location.pathname + location.search + "#/");
      }
      const owner = privateMember();
      if (detailEntry && owner === detailEntry.member && previous === detailEntry.from && next === detailEntry.to &&
          Date.now() - detailEntry.time < 2000) {
        history.replaceState({ ...history.state, clubGameEntry: { from: previous, to: next, member: owner } }, "", location.href);
      }
      detailEntry = undefined;
      const previousSlot = owner && retainedSection(previous, owner);
      if (previousSlot) rememberNavigation("destination:" + previousSlot, previous);
      if (!catalogRoute(previous)) rememberNavigation("scroll:" + previous, window.scrollY);
      activeRoute.current = next;
      setRoute(next);
    };
    const savePosition = () => {
      const route = activeRoute.current;
      if (!catalogRoute(route)) rememberNavigation("scroll:" + route, window.scrollY);
    };
    window.addEventListener("hashchange", change);
    document.addEventListener("click", rememberEntry, true);
    // Capture the latest position before the navigation snapshot is written on pagehide.
    window.addEventListener("pagehide", savePosition, true);
    return () => { window.removeEventListener("hashchange", change); window.removeEventListener("pagehide", savePosition, true); document.removeEventListener("click", rememberEntry, true); };
  }, []);
  useLayoutEffect(() => {
    if (checking || member?.status !== "active" || manualPath.test(route)) return;
    if (!routeSection) {
      setHomeVisited(true);
      // A deep link positions its own post. Restoring the route scroll would race it.
      if (!homeFeedReady || new URLSearchParams(route.split("?")[1]).has("post")) return;
    }
    const target = readNavigation<number>("scroll:" + route) ?? 0;
    let resize: ResizeObserver | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => { resize?.disconnect(); clearTimeout(timer); };
    const frame = requestAnimationFrame(() => {
      if (!catalogRoute(route)) {
        window.scrollTo(0, target);
        if (target > window.scrollY + 2 && typeof ResizeObserver !== "undefined") {
          resize = new ResizeObserver(() => {
            window.scrollTo(0, target);
            if (window.scrollY >= target - 2) stop();
          });
          resize.observe(document.body);
          timer = setTimeout(stop, 1800);
        }
      }
      const main = document.getElementById("main-content");
      if (main && document.activeElement instanceof HTMLElement && document.activeElement.closest("main") !== main)
        main.focus({ preventScroll: true });
      if (performanceEnabled) diagnostic("scroll:restore", route, window.scrollY);
    });
    window.addEventListener("pointerdown", stop, { once: true });
    window.addEventListener("wheel", stop, { once: true });
    return () => { cancelAnimationFrame(frame); stop(); window.removeEventListener("pointerdown", stop); window.removeEventListener("wheel", stop); };
  }, [route, routeSection, homeFeedReady, checking, member?.id, member?.status]);
  useEffect(() => {
    if (!toast || celebrating) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast, celebrating]);
  useEffect(() => {
    document.title = "Clube dos Gamers";
  }, [route]);
  const playFeedback = useCallback((cue: FeedbackCue) => feedback(cue, appearance), [appearance]);
  const notify = useCallback((message: string, cue?: FeedbackCue, achievement?: string) => {
    setToast({ message, achievement, cue });
    playFeedback(cue ?? "confirm");
  }, [playFeedback]);
  useEffect(() => {
    if (member?.status !== "active") return;
    const sync = async () => {
      const queued = readQueuedAppearance(member.id);
      if (!queued) return;
      try {
        const saved = await api<Appearance>("/appearance", "PUT", { ...queued.patch, expected: queued.expected });
        if (JSON.stringify(readQueuedAppearance(member.id)) !== JSON.stringify(queued)) return;
        clearQueuedAppearance(member.id);
        updateAppearance(saved);
        invalidateQueries("/appearance");
        notify("Tema sincronizado", "confirm");
      } catch (reason) {
        if (reason instanceof ApiError && [401, 403].includes(reason.status)) clearAppearanceForLogout(member.id);
        if (reason instanceof ApiError && reason.status === 409 &&
            JSON.stringify(readQueuedAppearance(member.id)) === JSON.stringify(queued)) {
          clearQueuedAppearance(member.id);
          const saved = await api<Appearance>("/appearance").catch(() => undefined);
          if (saved && privateMember() === member.id) {
            updateAppearance(saved);
            notify("A aparência sincronizada já tinha mudado em outro dispositivo.");
          }
        }
      }
    };
    void sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, [member?.id, member?.status, updateAppearance, notify]);
  useEffect(() => {
    if (member?.status !== "active") return;
    const controller = new AbortController(), signal = controller.signal;
    const prepare = (name: MainScreen, priority: 1 | 2, interest = signal) => {
      void prepareScreen(name, priority, interest);
      if (name === "profile") {
        void prefetchQuery("/members/" + member.id); // Primed from /me; never an extra profile GET.
        void prefetchQuery("/members/" + member.id + "/progress-summary?credential=1");
        void prepareProfileFeed(member.id, interest, priority);
      }
    };
    const detach = afterUsefulFeed(() => { for (const name of ["profile", "games", "club"] as const) prepare(name, 2); });
    const destination = (target: EventTarget | null) => {
      const link = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;
      const href = link?.getAttribute("href");
      const name: MainScreen | undefined = link?.matches('[aria-current="page"]') ? undefined
        : href === "#/perfil/" + member.id ? "profile"
        : href === "#/jogos" || href?.startsWith("#/jogos/") ? "games" : href === "#/clube" ? "club" : undefined;
      return { link, name };
    };
    let hover: number | undefined, hovered: HTMLAnchorElement | null = null, hoverWork: AbortController | undefined, focusWork: AbortController | undefined;
    const focus = (event: FocusEvent) => {
      const { link, name } = destination(event.target);
      focusWork?.abort();
      if (name && link?.matches(":focus-visible")) {
        focusWork = new AbortController(); prepare(name, 1, AbortSignal.any([signal, focusWork.signal]));
      }
    };
    const blur = () => focusWork?.abort();
    const over = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.buttons) return;
      const { link, name } = destination(event.target);
      if (!name || link === hovered) return;
      clearTimeout(hover); hoverWork?.abort(); hovered = link;
      hover = window.setTimeout(() => {
        hoverWork = new AbortController(); prepare(name, 1, AbortSignal.any([signal, hoverWork.signal]));
      }, 160);
    };
    const out = (event: PointerEvent) => {
      if (hovered && !(event.relatedTarget instanceof Node && hovered.contains(event.relatedTarget))) {
        clearTimeout(hover); hoverWork?.abort(); hovered = null;
      }
    };
    document.addEventListener("focusin", focus); document.addEventListener("focusout", blur);
    document.addEventListener("pointerover", over); document.addEventListener("pointerout", out);
    return () => {
      detach(); controller.abort(); clearTimeout(hover);
      document.removeEventListener("focusin", focus); document.removeEventListener("focusout", blur);
      document.removeEventListener("pointerover", over); document.removeEventListener("pointerout", out);
    };
  }, [member?.id, member?.status]);
  useProgressionFeedback(member, notify);
  async function logout() {
    setLoggingOut(true);
    setLogoutError("");
    logoutAccount.current ??= privateMember() ?? member?.id;
    if (logoutAccount.current) { clearFeedDraft(logoutAccount.current); announceLogout(logoutAccount.current); }
    resetPrivateSession("logout");
    const generation = privateGeneration();
    try {
      if ("serviceWorker" in navigator) {
        const lookup = navigator.serviceWorker.getRegistration()
          .then(registration => registration?.pushManager?.getSubscription()).catch(() => undefined);
        const subscription = await Promise.race([
          lookup, new Promise<undefined>(resolve => window.setTimeout(() => resolve(undefined), 500)),
        ]);
        if (generation !== privateGeneration()) return;
        if (subscription) {
          await api("/push/unsubscribe", "POST", { endpoint: subscription.endpoint }, AbortSignal.timeout(1500)).catch(() => {});
          void subscription.unsubscribe().catch(() => {});
        }
      }
      if (generation !== privateGeneration()) return;
      await api("/auth/sign-out", "POST", {}, AbortSignal.timeout(8000));
      if (generation !== privateGeneration()) return;
      logoutAccount.current = undefined;
      location.hash = "/";
      if ("serviceWorker" in navigator)
        navigator.serviceWorker.controller?.postMessage({ type: "LOGOUT" });
      refresh();
    } catch (e) {
      if (generation === privateGeneration()) setLogoutError((e as Error).message);
    } finally {
      setLoggingOut(false);
    }
  }
  const compose = useCallback((meeting?: number, game?: SharedGame) => {
    composerOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setComposer({ meeting, game });
  }, []);
  const sessionValue = useMemo(() => member ? { member, notify, playFeedback } : null, [member, notify, playFeedback]);
  const clubValue = useMemo(() => member ? ({
    member, people: directory.data ?? [], peopleById, games: gameOptions.items, gameOptions, version, refresh, notify, playFeedback, compose, updateAppearance,
  }) : null, [member, directory.data, peopleById, gameOptions, version, refresh, notify, playFeedback, compose, updateAppearance]);
  if (checking) return null;
  if (loggingOut || logoutError)
    return <main className="auth">
      <Brand />
      {loggingOut ? <Loading /> : <ErrorBox error={logoutError} retry={logout} />}
    </main>;
  if (sessionError)
    return (
      <main className="auth">
        <Brand />
        <ErrorBox error={sessionError} retry={check} />
      </main>
    );
  const token = route.match(/^\/redefinir\/([A-Za-z0-9]{24})$/)?.[1];
  if (token || !member) return <Auth onLogin={check} resetToken={token} initialError={oauthError} />;
  if (member.status !== "active")
    return (
      <main className="auth">
        <Brand />
        <section className="card">
          <h1>
            {member.status === "pending"
              ? "Solicitação enviada"
              : "Acesso indisponível"}
          </h1>
          <p>
            {member.status === "pending"
              ? "Seu cadastro foi recebido. Aguarde a aprovação da administração para acessar o Clube dos Gamers."
              : "Se entrou com outra conta Google, saia e selecione o e-mail cadastrado no clube."}
          </p>
          {member.email && <p>Conta conectada · {member.email}</p>}
          <button className="primary" onClick={check}>
            Verificar acesso
          </button>
          <button className="secondary" disabled={loggingOut} onClick={logout}>
            Sair
          </button>
        </section>
      </main>
    );
  if (manualPath.test(route)) return <Suspense fallback={<Loading />}><ManualPage key={member.id} route={route} canEdit={member.role === "admin"} /></Suspense>;
  const person = sessionPerson(member),
    parts = route.split("?")[0].split("/").filter(Boolean),
    section = parts[0] ?? "",
    routeParams = new URLSearchParams(route.split("?")[1]),
    focus = Number(routeParams.get("post")) || undefined,
    focusComment = Number(routeParams.get("comment")) || undefined;
  const feature = pageFeature(route);
  const paused = feature && member.disabled?.includes(feature);
  const profileRoute = section === "perfil" && parts[2] !== "temas" && !paused;
  const currentTab = ["clube", "encontros", "encontro", "calendario", "memorias"].includes(section) ? "clube"
    : ["jogo", "ciclo"].includes(section) ? "jogos"
    : section === "perfil" ? "perfil/" + member.id : section;
  const navigationHref = (href: string) => {
    if (href === currentTab) return "#/" + href;
    const destination = "/" + href, slot = retainedSection(destination, member.id);
    return "#" + (slot ? readNavigation<string>("destination:" + slot) ?? destination : destination);
  };
  const nav = [
    ["", "Início", "home"],
    ["jogos", "Jogos", "game"],
    ["criar", "Criar", "plus"],
    ["clube", "Clube", "people"],
    ["perfil/" + member.id, "Perfil", "user"],
  ] as const;
  const navigation = (mobile = false) => (
    <nav
      className={mobile ? "bottom-nav" : "side-nav"}
      data-profile-route={mobile && profileRoute ? "" : undefined}
      onClickCapture={() => playFeedback("select")}
      aria-label={mobile ? "Navegação principal móvel" : "Navegação principal"}
    >
      {nav.map(([href, label, icon]) =>
        href === "criar" ? (
          <button
            key={href}
            className="nav-publish"
            aria-haspopup="dialog"
            aria-expanded={composer !== null}
            onClick={event => {
              composerOpener.current = event.currentTarget;
              event.currentTarget.focus({ preventScroll: true });
              setComposer({});
              publicationPicker.current?.click();
            }}
          >
            <Icon name={icon} />
            <span>{label}</span>
            {mobile && <span className="theme-navigation-gif" aria-hidden="true" />}
          </button>
        ) : (
          <a
            key={href}
            href={navigationHref(href)}
            aria-current={href === currentTab ? "page" : undefined}
            onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
              if (route !== "/" + href && !(href === "jogos" && catalogRoute(route))) return;
              event.preventDefault();
              window.scrollTo(0, 0);
            }}
          >
            <Icon name={icon} />
            <span>{label}</span>
            {mobile && <span className="theme-navigation-gif" aria-hidden="true" />}
          </a>
        ),
      )}
    </nav>
  );
  return (
    <Club.Provider key={privateGeneration()} value={clubValue!}><Session.Provider value={sessionValue}>
      {socialReady && <DeferredCelebrations key={member.id} onActive={setCelebrating} route={route} />}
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
                <strong className="member-display-name">{person?.name ?? "Meu perfil"}</strong>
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
              Sair da conta
            </button>
          </div>
        </aside>
        <div className="workspace" data-profile-route={profileRoute ? "" : undefined}>
          <header className="topbar">
            <span className="theme-header-gif" aria-hidden="true" />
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
                        listas: "Listas",
                        memorias: "Memórias",
                        calendario: "Calendário",
                        admin: "Administração",
                      } as Record<string, string>
                    )[section] ?? "Clube")
                  : "Início"}
              </span>
            </div>
            <div className="playstation-controls" aria-hidden="true">
              <i className="playstation-triangle" />
              <i className="playstation-circle" />
              <i className="playstation-cross" />
              <i className="playstation-square" />
            </div>
            <div className="game-boy-controls" aria-hidden="true">
              <i className="game-boy-dpad" />
              <i className="game-boy-action">B</i>
              <i className="game-boy-action">A</i>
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
          <div className={"content-grid " + (section ? "single-page" : "home-grid")}>
            {(!section || homeVisited) && <main id={section ? undefined : "main-content"} tabIndex={-1} className="route-content home-route" hidden={!!section}>
              <Home active={!section} visibleHeadings={appearance.consoleTheme === "megadrive"} focus={focus} focusComment={focusComment}
                onCompose={() => compose()} onReady={() => setHomeFeedReady(true)} />
            </main>}
            <PersistentSections route={route} member={member.id} paused={!!paused}
              onClickCapture={event => { if (event.target instanceof Element && event.target.closest(".tabs a, .tabs button")) playFeedback("select"); }}
              render={destination => {
                const [name, id, ...tabs] = destination.split("?")[0].split("/").filter(Boolean);
                return <Suspense fallback={<Loading />}>{name === "jogos" ? <GamesPage tab={id ?? "explorar"} />
                  : name === "clube" ? <ClubPage /> : <ProfilePage key={member.id} id={member.id} section={tabs.join("/")}
                    focus={destination === route ? focus : undefined} focusComment={destination === route ? focusComment : undefined} />}</Suspense>;
              }} />
            {section && (paused || !retainedSection(route, member.id)) && <main id="main-content" tabIndex={-1} className="route-content" key={section}
              onClickCapture={(event) => {
                if (event.target instanceof Element && event.target.closest(".tabs a, .tabs button")) playFeedback("select");
              }}>
              {section !== "" && <ErrorBox error={directory.error} retry={directory.retry} />}
              {section !== "" && <ErrorBox error={gameOptions.error} retry={gameOptions.retry} />}
              {paused ? <Empty>Este recurso está pausado. <a href="#/">Voltar ao início</a></Empty> : section === "jogos" ? (
                <Suspense fallback={<Loading />}><GamesPage tab={parts[1] ?? "explorar"} /></Suspense>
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
                <Suspense fallback={<Loading />}><MeetingPage key={route} id={parts[1]}
                  showAvailability={routeParams.get("disponibilidade") === "1"} /></Suspense>
              ) : section === "perfil" && parts[2] === "temas" ? (
                parts[1] === member.id ? <Suspense fallback={<Loading />}><ConsoleThemeSettings appearance={appearance}
                  update={updateAppearance} fromSettings={routeParams.get("origem") === "configuracoes"} /></Suspense>
                  : <Empty>As preferências de aparência são privadas. <a href={"#/perfil/" + member.id}>Voltar ao meu perfil</a></Empty>
              ) : section === "perfil" ? (
                <Suspense fallback={<Loading />}><ProfilePage key={parts[1] ?? member.id} id={parts[1] ?? member.id}
                  section={parts.slice(2).join("/")} focus={focus} focusComment={focusComment} /></Suspense>
              ) : section === "memorias" ? (
                <Suspense fallback={<Loading />}><Memories key={parts[1]} selected={parts[1]} /></Suspense>
              ) : section === "calendario" ? (
                <Suspense fallback={<Loading />}><Calendar /></Suspense>
              ) : section === "listas" ? (
                <Suspense fallback={<Loading />}><GameLists key={parts[1]} selected={parts[1]} /></Suspense>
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
            </main>}
          </div>
        </div>
      </div>
      {navigation(true)}
      <input hidden ref={publicationPicker} type="file" accept="image/*" multiple
        aria-label="Selecionar fotos para publicação" onChange={event => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (!files.length) return;
          if (files.length > 4 || files.some(file => !file.type.startsWith("image/") || file.size > 12 * 1024 * 1024)) {
            setComposer({});
            setToast({ message: "Escolha até quatro imagens de 12 MiB cada.", cue: "error" });
            return;
          }
          setComposer({ files });
        }} />
      {composer && (
        <Suspense fallback={null}><Composer key={composer.files ? "selected-files" : "gallery"} meeting={composer.meeting} game={composer.game} initialFiles={composer.files} registerBack={registerComposerBack} close={closeComposer} /></Suspense>
      )}
      {toast && !celebrating && (
        <div key={toast.message} data-reward={toast.cue === "celebrate" || toast.cue === "level"} className={toast.cue === "max-level" ? "toast max-level-toast" : "toast"} role="status">
          {toast.achievement ? <AchievementIcon code={toast.achievement} size={40} recent /> : <Icon name="check" />}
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
    </Session.Provider></Club.Provider>
  );
}
function Auth({ onLogin, resetToken, initialError }: { onLogin: () => Promise<void>; resetToken?: string; initialError?: string }) {
  const [mode, setMode] = useState("login"),
    providers = useQuery<{ google: boolean; recovery?: boolean; emailSignup?: boolean }>("/providers"),
    [error, setError] = useState(initialError ?? ""),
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
        <img src="/brand/crest-color.png" alt="" width={287} height={288} className="auth-crest" />
        <small>Nosso clube de jogos retrô.</small>
      </section>
      <section className="auth-form">
        <div className="mobile-brand">
          <Brand />
        </div>
        <h1>
          {mode === "register"
            ? "Seu lugar no clube."
            : mode === "recover"
              ? "Vamos recuperar seu acesso."
              : "Bom te ver de novo."}
        </h1>
        <p className="muted">
          {mode === "register"
            ? "Crie sua conta e entre para jogar com o clube."
            : mode === "recover"
              ? "Converse com a administração para verificar seu cadastro."
              : "Entre para acompanhar as conversas do clube."}
        </p>
        {resetToken ? (
          <ActionForm label="Redefinir senha" submit={async (data) => {
            if (data.get("password") !== data.get("confirm")) throw Error("As senhas precisam ser iguais");
            await api("/auth/reset-password", "POST", { token: resetToken, newPassword: data.get("password") });
            resetPrivateSession("account-change");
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
              O envio de links por e-mail está indisponível. Tente entrar com o
              Google se já usa essa opção. Para ajuda com uma conta por senha,
              fale com a administração do Clube dos Gamers pelo canal habitual.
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
                <Field
                  label="Seu nome"
                  name="name"
                  required
                  autoComplete="name"
                  maxLength={100}
                />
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
                      if (manualPath.test(location.hash.slice(1))) {
                        try { sessionStorage.setItem("clube-manual-return", location.hash.slice(1)); } catch { /* Optional browser storage. */ }
                      }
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
            {providers.data?.emailSignup && (
              <p className="auth-switch">
                {mode === "register" ? "Já tem uma conta?" : "Não tem uma conta?"}{" "}
                <button
                  className="text-button"
                  onClick={() => setMode(mode === "register" ? "login" : "register")}
                >
                  {mode === "register" ? "Entrar" : "Criar conta"}
                </button>
              </p>
            )}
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
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || query.loading || query.error || !query.data.length) return;
    opened.current = true;
    if (!query.data.some((item) => !item.seen)) return;
    setMarkingAll(true);
    const through = query.data.reduce((latest, item) => Math.max(latest, item.id), 0);
    void api("/notifications/read-through", "PUT", { through }).then(
      () => { query.patch(item => item.id <= through ? { ...item, seen: 1 } : item); invalidateQueries("/notifications"); },
      (reason: Error) => setError(reason.message),
    ).finally(() => setMarkingAll(false));
  }, [query.loading, query.error, query.data]);
  const labels: Record<string, string> = {
    like: "Sua publicação recebeu uma curtida.", comment: "Tem comentário novo na sua publicação.",
    mention: "Você foi mencionado em uma conversa.", cycles: "O jogo do mês foi escolhido.",
    polls: "Uma nova votação está aberta.", meetings: "Tem um novo encontro no clube.", admin: "Recado da administração",
  };
  const filters = [["all", "Todas"], ["interactions", "Interações"], ["achievements", "Conquistas"], ["club", "Clube"]] as const;
  const filtered = query.data.filter((item) => filter === "all" ||
    (filter === "interactions" && ["like", "comment", "mention"].includes(item.kind)) ||
    (filter === "achievements" && item.kind === "achievement") ||
    (filter === "club" && !["like", "comment", "mention", "achievement"].includes(item.kind)));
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
      : item.kind === "polls" ? "#/jogos/votacoes" : item.kind === "achievement" ? "#/perfil/" + member.id + "/conquistas" : "#/";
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
        try { await api("/notifications/read-all", "PUT"); query.patch(item => ({ ...item, seen: 1 })); invalidateQueries("/notifications"); }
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
          : item.kind === "cycles" ? "game" : item.kind === "polls" ? "check"
          : item.kind === "meetings" ? "calendar" : item.kind === "admin" ? "shield" : "bell";
        return <article className={"notice-row " + (!item.seen ? "unread" : "")} key={item.id}>
          <a className="notice-target" href={destination(item)} aria-label={(item.message || labels[item.kind] || "Novidade no clube") + ", " + date(item.created)} onClick={() => {
            if (!item.seen) void api("/notifications/" + item.id + "/read", "PUT").then(() => { query.patch(row => row.id === item.id ? { ...row, seen: 1 } : row); invalidateQueries("/notifications"); }, () => {});
          }}>
            {item.kind === "achievement" ? <AchievementIcon code={item.ref} size={42} recent /> : <span className="notice-kind-icon"><Icon name={icon} /></span>}
            <span className="notice-message"><strong>{item.message || labels[item.kind] || "Novidade no clube"}{!item.seen && <span className="notice-unread-label"> · Não lida</span>}</strong></span>
            <time className="notice-time" dateTime={new Date(item.created * 1000).toISOString()} aria-label={date(item.created)} title={date(item.created)}>{relativeDate(item.created)}</time>
          </a>
          {!item.seen && <button className="notice-read" aria-label="Marcar como lida" title="Marcar como lida" onClick={async () => {
            try { await api("/notifications/" + item.id + "/read", "PUT"); query.patch(row => row.id === item.id ? { ...row, seen: 1 } : row); invalidateQueries("/notifications"); }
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
function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const [visited, setVisited] = useState(false);
  return <details className="card disclosure settings-group" onToggle={(event) => {
    if (event.currentTarget.open) setVisited(true);
  }}>
    <summary>{title}</summary>
    {visited && <div className="settings-group-content">{children}</div>}
  </details>;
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
  return (
    <div className="settings-list">
      <h1>Configurações</h1>
      <SettingsGroup title="Minha conta">
        <div className="row journal-actions">
          <a className="button secondary" href={"#/perfil/" + member.id}>Meu perfil</a>
          <a className="button secondary" href="#/introducao">Introdução ao clube</a>
          {member.role === "admin" && <a className="button secondary" href="#/admin">Administração do clube</a>}
        </div>
      </SettingsGroup>
      <SettingsGroup title="Aparência e temas"><ThemeEntry appearance={appearance} memberId={member.id} fromSettings /></SettingsGroup>
      <SettingsGroup title="Acessibilidade">
        <Suspense fallback={<Loading />}><AppearanceSettings appearance={appearance} update={updateAppearance} /></Suspense>
      </SettingsGroup>
      <SettingsGroup title="Privacidade">
        <p>As publicações e os dados dos encontros são acessíveis aos integrantes aprovados do clube.</p>
        <Suspense fallback={<Loading />}><SocialPrivacySettings /></Suspense>
      </SettingsGroup>
      <SettingsGroup title="Notificações">
        <a className="button secondary" href="#/notificacoes">Abrir notificações do clube</a>
        {member.disabled?.includes("webPush") ? <p>O envio e as preferências do navegador estão pausados pela administração.</p> :
          <Suspense fallback={<Loading />}><PushSettings /></Suspense>}
      </SettingsGroup>
      <SettingsGroup title="Sobre o Clube dos Gamers">
        <p>
          No menu do navegador, escolha “Adicionar à tela de início” ou
          “Instalar aplicativo”, quando disponível.
        </p>
        <p className="muted">
          Uma conexão é necessária para acessar os dados privados.
        </p>
      </SettingsGroup>
      <button type="button" className="secondary" disabled={busy} onClick={logout}>
        <Icon name="logout" />{busy ? "Encerrando sessão…" : "Sair da conta"}
      </button>
      <p className="muted">Encerra sua sessão neste dispositivo.</p>
    </div>
  );
}
// The direct manual URL shares the existing same-origin session and hash router.
if (manualPath.test(location.pathname)) history.replaceState(history.state, "", "/" + location.search + "#" + location.pathname);
try {
  const destination = sessionStorage.getItem("clube-manual-return");
  if (destination) {
    sessionStorage.removeItem("clube-manual-return");
    if (manualPath.test(destination) && (!location.hash || location.hash === "#/"))
      history.replaceState(history.state, "", location.pathname + location.search + "#" + destination);
  }
} catch { /* Optional browser storage. */ }
createRoot(document.getElementById("root")!).render(performanceEnabled ? <Profiler id="app" onRender={diagnosticCommit}><App /></Profiler> : <App />);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
