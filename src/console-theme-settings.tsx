import { useEffect, useLayoutEffect, useRef, useState, type TouchEvent } from "react";
import { appearanceModes, consoleThemes, themes, type Appearance, type AppearanceMode, type ConsoleTheme } from "../shared/appearance-values";
import { api, invalidateQueries, useQuery, type Cycle } from "./api";
import { useClub } from "./context";
import { appearanceChange, applyAppearance, clearQueuedAppearance, queueAppearance, readQueuedAppearance } from "./appearance-client";
import { ProfileCredential } from "./profile-credential";
import { CurrentGameCard } from "./current-game";
import { Icon, Modal } from "./ui";
import "./console-theme-settings.css";

type ThemeChoice = ConsoleTheme | "modern";
type ThemePreference = Pick<Appearance, "consoleTheme" | "theme" | "mode">;
type PreviewScreen = "home" | "profile";
const themeIds: ThemeChoice[] = ["modern", ...Object.keys(consoleThemes) as ConsoleTheme[]];
const exampleMember = { id: "exemplo", name: "Jogador do Clube", nickname: null, avatar: null };
const exampleProgress = { level: 3, title: "Jogador", xp: 78, played: 3, credential: { number: 12, joined: 1796428800 }, badgeCodes: ["registered-1"], badgeCount: 1 };

function themeName(preference: ThemePreference) {
  return preference.consoleTheme ? consoleThemes[preference.consoleTheme].name : themes[preference.theme];
}

function samePreference(a: ThemePreference, b: ThemePreference) {
  return a.consoleTheme === b.consoleTheme && a.theme === b.theme && a.mode === b.mode;
}

function ThemeArtwork({ id }: { id: ThemeChoice }) {
  return id === "modern"
    ? <span className="theme-arcade-mascot" aria-hidden="true" />
    : <img src={`/design/theme-consoles/${id}.webp`} alt="" width="136" height="114" decoding="async" />;
}

function PreviewScreenContent({ screen, selectScreen, currentGame }: {
  screen: PreviewScreen; selectScreen?: (screen: PreviewScreen) => void;
  currentGame: ReturnType<typeof useQuery<Cycle>>;
}) {
  return <div className="theme-preview-screen">
    <div className="theme-preview-brand" aria-hidden="true">
      <span className="brand-logo" />
      <Icon name="bell" />
    </div>
    <div className="theme-preview-page" aria-hidden="true" inert>
      {screen === "home" ? currentGame.data?.title
        ? <CurrentGameCard game={currentGame.data} compact />
        : <section className="card month-empty compact">
          <small className="eyebrow">Jogo do mês</small>
          <p>{currentGame.loading ? "Carregando jogo do mês…" : currentGame.error
            ? "Jogo do mês temporariamente indisponível." : "O próximo jogo ainda será escolhido."}</p>
        </section> : <ProfileCredential person={exampleMember} progress={exampleProgress}
        loading={false} showProgress onXpGuide={() => {}} />}
    </div>
    <div className="theme-preview-nav" role={selectScreen ? "group" : undefined}
      aria-label={selectScreen ? "Tela da prévia" : undefined} aria-hidden={!selectScreen}>
      {([["home", "Início"], ["game", "Jogos"], ["plus", "Criar"], ["people", "Clube"], ["user", "Perfil"]] as const)
        .map(([icon, label]) => {
          const destination = icon === "home" ? "home" : icon === "user" ? "profile" : null;
          return destination && selectScreen
            ? <button key={icon} type="button" aria-pressed={screen === destination}
                onClick={() => selectScreen(destination)}><Icon name={icon} />{label}</button>
            : <span key={icon} aria-hidden="true" data-active={screen === destination}><Icon name={icon} />{label}</span>;
        })}
    </div>
  </div>;
}

export default function ConsoleThemeSettings({ appearance, update, fromSettings }: {
  appearance: Appearance; update: (next: Appearance) => void; fromSettings: boolean;
}) {
  const { member, playFeedback } = useClub();
  const currentGame = useQuery<Cycle>("/cycles/current", 0, true);
  const [draft, setDraft] = useState<ThemePreference>(() => ({
    consoleTheme: appearance.consoleTheme, theme: appearance.theme, mode: appearance.mode,
  }));
  const [screen, setScreen] = useState<PreviewScreen>("home");
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [lastSave, setLastSave] = useState<{ previous: ThemePreference; saved: ThemePreference } | null>(null);
  const confirmed = useRef(appearance);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const changed = !samePreference(appearance, draft);
  const canUndo = !changed && lastSave && samePreference(appearance, lastSave.saved);
  const selectedId = draft.consoleTheme ?? (draft.theme === "modern" ? "modern" : null);
  const savedId = appearance.consoleTheme ?? (appearance.theme === "modern" ? "modern" : null);
  const name = themeName(draft);
  const back = fromSettings ? "/configuracoes" : "/perfil/" + encodeURIComponent(member.id);

  useLayoutEffect(() => { confirmed.current = appearance; }, [appearance]);
  const { consoleTheme, theme, mode } = appearance;
  useEffect(() => { setDraft({ consoleTheme, theme, mode }); }, [consoleTheme, theme, mode]);
  useEffect(() => {
    const preview = () => applyAppearance(member.id, { ...appearance, ...draft });
    const system = matchMedia("(prefers-color-scheme: dark)");
    preview();
    system.addEventListener("change", preview);
    return () => system.removeEventListener("change", preview);
  }, [member.id, appearance, draft]);
  useEffect(() => () => { applyAppearance(member.id, confirmed.current); }, [member.id]);

  function changeDraft(next: ThemePreference) {
    if (busy || samePreference(draft, next)) return;
    setStatus("");
    setError("");
    setDraft(next);
    playFeedback("select");
  }

  function selectTheme(id: ThemeChoice) {
    changeDraft({ ...draft, consoleTheme: id === "modern" ? null : id,
      theme: id === "modern" ? "modern" : draft.theme });
  }

  function finishSwipe(event: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current;
    const touch = event.changedTouches[0];
    touchStart.current = null;
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const current = selectedId ? themeIds.indexOf(selectedId) : -1;
    const next = current < 0 ? 0 : (current + (dx < 0 ? 1 : -1) + themeIds.length) % themeIds.length;
    selectTheme(themeIds[next]);
  }

  async function save(preference: ThemePreference, undo = false) {
    if (busy || samePreference(appearance, preference)) return;
    setBusy(true);
    setError("");
    setStatus("");
    const next = { ...appearance, theme: preference.theme, consoleTheme: preference.consoleTheme, mode: preference.mode };
    let offline = !navigator.onLine;
    try {
      let saved = next;
      if (!offline) {
        try {
          const queued = readQueuedAppearance(member.id);
          const { patch, expected } = appearanceChange(appearance, next);
          saved = await api<Appearance>("/appearance", "PUT", {
            ...queued?.patch, ...patch, expected: { ...expected, ...queued?.expected },
          });
          clearQueuedAppearance(member.id);
        } catch (reason) {
          if (!(reason instanceof TypeError)) throw reason;
          offline = true;
        }
      }
      if (offline) queueAppearance(member.id, appearance, next);
      confirmed.current = saved;
      update(saved);
      invalidateQueries("/appearance");
      setLastSave(undo ? null : { previous: appearance, saved });
      setStatus(offline ? "Salvo neste aparelho. Sincroniza ao reconectar."
        : undo ? "Tema anterior restaurado." : "Tema aplicado.");
      playFeedback("confirm");
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="theme-picker" aria-labelledby="theme-picker-title">
    <header className="theme-picker-heading">
      <button className="theme-back" type="button" aria-label="Cancelar" disabled={busy}
        onClick={() => { location.hash = back; }}><Icon name="arrow" transform="rotate(180)" /></button>
      <div>
        <h1 id="theme-picker-title">Temas</h1>
        <p>Em uso <strong>{themeName(appearance)}</strong></p>
      </div>
    </header>
    <section className="theme-preview" aria-labelledby="theme-preview-title">
      <div className="theme-preview-toolbar">
        <div>
          <h2 id="theme-preview-title">Prévia do tema</h2>
          <strong aria-live="polite">{name}</strong>
        </div>
        <button type="button" className="theme-expand" aria-label="Ampliar prévia" onClick={() => setExpanded(true)}>
          <Icon name="expand" />
        </button>
      </div>
      <div className="theme-preview-gesture" onTouchStart={(event) => {
        const touch = event.touches.length === 1 ? event.touches[0] : null;
        touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
      }} onTouchCancel={() => { touchStart.current = null; }} onTouchEnd={finishSwipe}>
        <PreviewScreenContent screen={screen} selectScreen={setScreen} currentGame={currentGame} />
      </div>
    </section>
    <div className="theme-grid" role="group" aria-label="Temas disponíveis">
      {themeIds.map((id) => {
        const label = id === "modern" ? themes.modern : consoleThemes[id].name;
        return <button key={id} type="button" className="theme-choice" disabled={busy}
          aria-pressed={selectedId === id} aria-label={savedId === id ? label + ", em uso" : label}
          onClick={() => selectTheme(id)}>
          <span className="theme-choice-art"><ThemeArtwork id={id} /></span>
          <span className="theme-choice-name">{label}</span>
          {savedId === id && <span className="theme-choice-saved">Em uso</span>}
          {selectedId === id && <span className="theme-choice-check"><Icon name="check" /></span>}
        </button>;
      })}
    </div>
    <section className="theme-lighting" aria-labelledby="theme-mode-title">
      <h2 id="theme-mode-title">Luminosidade</h2>
      <div className="theme-mode" role="group" aria-label="Modo de luminosidade">
        {(Object.entries(appearanceModes) as [AppearanceMode, string][]).map(([mode, label]) =>
          <button type="button" key={mode} disabled={busy} aria-pressed={draft.mode === mode}
            onClick={() => changeDraft({ ...draft, mode })}>{label}</button>)}
      </div>
    </section>
    <footer className="theme-actions">
      <div className="theme-action-inner">
        {error && <p className="theme-action-error" role="alert">{error}</p>}
        <p className="theme-action-status" role="status">{changed ? "Prévia · Ainda não aplicada" : status || "Tema em uso"}</p>
        <button className={canUndo ? "theme-undo" : "theme-apply"} type="button"
          aria-busy={busy} disabled={busy || (!changed && !canUndo)}
          onClick={() => void (canUndo ? save(lastSave.previous, true) : save(draft))}>
          {busy ? "Salvando…" : canUndo ? "Desfazer" : "Aplicar tema"}
        </button>
      </div>
    </footer>
    {expanded && <Modal title={name + " · " + (screen === "home" ? "Início" : "Perfil")}
      className="theme-preview-dialog" close={() => setExpanded(false)} swipeToClose={false}>
      <PreviewScreenContent screen={screen} currentGame={currentGame} />
    </Modal>}
  </section>;
}
