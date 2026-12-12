import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { appearanceModes, consoleThemes, consoleThemeTokens, type Appearance, type AppearanceMode, type ConsoleTheme } from "../shared/appearance";
import { api, invalidateQueries } from "./api";
import { useClub } from "./context";
import { applyAppearance, clearQueuedAppearance, queueAppearance } from "./appearance-client";
import { ErrorBox, Icon } from "./ui";

const themeIds = Object.keys(consoleThemes) as ConsoleTheme[];
const silhouette: Record<ConsoleTheme, string> = {
  snes: "M4 6h16v12H4zM7 3h10v3H7zM7 9h2v2H7zm0 4h2v2H7zm8-3h3v3h-3zm0 4h3v2h-3z",
  playstation: "M4 5h16l2 2v10l-2 2H4l-2-2V7zm6 2L8 9v5l2 2h4l2-2V9l-2-2zm1 3h2v3h-2zM4 14v2h2v-2zm14 0v2h2v-2z",
  gameboy: "M7 2h10v20H7zM9 4h6v6H9zm1 9v5m-2.5-2.5h5M14 14h.1m1.5 2h.1",
  "gameboy-color": "M6 2h12v20H6zM8 4h8v7H8zm1 10v4m-2-2h4m5-2h.1m1.5 2h.1",
  megadrive: "M3 6h18v12H3zM6 3h12v3H6zm3 7v5m-2.5-2.5h5m4-2h3v3h-3z",
};

function ConsoleIcon({ theme }: { theme: ConsoleTheme }) {
  return <svg className="theme-console-icon" viewBox="0 0 24 24" aria-hidden="true" shapeRendering="crispEdges"><path fill="currentColor" fillRule={theme === "playstation" ? "evenodd" : undefined} d={silhouette[theme]} /></svg>;
}

function ThemePreview({ theme, mode }: { theme: ConsoleTheme; mode: AppearanceMode }) {
  const dark = mode === "dark" || mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches;
  const tokens = consoleThemeTokens(theme, dark ? "dark" : "light");
  return <div className="theme-mini" data-preview-theme={theme} style={tokens as React.CSSProperties} aria-hidden="true">
    <div className="theme-mini-top">CLUBE DOS GAMERS</div>
    <div className="theme-mini-post"><strong>Uma aventura começa</strong><small>Publicação do clube</small><span className="theme-mini-button">Ver mais</span></div>
    <div className="theme-mini-nav"><span>Início</span><b>Jogos</b><span>Perfil</span></div>
  </div>;
}

export default function ConsoleThemeSettings({ appearance, update }: { appearance: Appearance; update: (next: Appearance) => void }) {
  const { member, playFeedback } = useClub();
  const [draftTheme, setDraftTheme] = useState<ConsoleTheme | null>(appearance.consoleTheme);
  const [draftBase, setDraftBase] = useState(appearance.theme);
  const [draftMode, setDraftMode] = useState<AppearanceMode>(appearance.mode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [confirmation, setConfirmation] = useState(false);
  const changed = appearance.consoleTheme !== draftTheme || appearance.theme !== draftBase || appearance.mode !== draftMode;
  const confirmed = useRef(appearance);

  useLayoutEffect(() => { confirmed.current = appearance; }, [appearance]);
  useEffect(() => { setDraftTheme(appearance.consoleTheme); setDraftBase(appearance.theme); setDraftMode(appearance.mode); }, [appearance.consoleTheme, appearance.theme, appearance.mode]);
  useEffect(() => {
    const draft = { ...appearance, theme: draftBase, consoleTheme: draftTheme, mode: draftMode };
    const system = matchMedia("(prefers-color-scheme: dark)");
    const preview = () => applyAppearance(member.id, draft);
    preview();
    system.addEventListener("change", preview);
    return () => system.removeEventListener("change", preview);
  }, [member.id, appearance, draftBase, draftTheme, draftMode]);
  useEffect(() => () => { applyAppearance(member.id, confirmed.current); }, [member.id]);

  function selectTheme(theme: ConsoleTheme) {
    setDraftTheme(theme);
    playFeedback("select");
  }

  async function save() {
    setBusy(true); setError("");
    const next: Appearance = { ...appearance, theme: draftBase, consoleTheme: draftTheme, mode: draftMode };
    let offline = !navigator.onLine;
    try {
      let saved = next;
      if (navigator.onLine) {
        try {
          saved = await api<Appearance>("/appearance", "PUT", next);
          clearQueuedAppearance(member.id);
        }
        catch (reason) {
          if (!(reason instanceof TypeError)) throw reason;
          offline = true;
          queueAppearance(member.id, next);
        }
      } else {
        queueAppearance(member.id, next);
      }
      confirmed.current = saved;
      update(saved);
      invalidateQueries("/appearance");
      setStatus(offline ? "Tema salvo neste dispositivo. Será sincronizado ao reconectar." : "Tema aplicado.");
      playFeedback("confirm");
      setConfirmation(true);
      window.setTimeout(() => setConfirmation(false), 900);
    } catch (reason) {
      setError((reason as Error).message);
    } finally { setBusy(false); }
  }

  function cancel() {
    applyAppearance(member.id, appearance);
    location.hash = "/perfil/" + encodeURIComponent(member.id);
  }

  return <section className="theme-picker" aria-labelledby="theme-picker-title">
    <div className="theme-picker-heading">
      <div><a href={"#/perfil/" + encodeURIComponent(member.id)} className="text-button"><Icon name="arrow" /> Voltar ao perfil</a>
        <h1 id="theme-picker-title">Escolha seu tema</h1>
        <p className="muted">Escolha a identidade oficial ou um dos cinco consoles clássicos.</p></div>
    </div>
    <ErrorBox error={error} />
    {status && <p className="theme-feedback" role="status">{status}</p>}
    <div className="theme-grid" role="group" aria-label="Temas de console">
      <button type="button" className="theme-choice theme-official" disabled={busy}
        aria-pressed={draftTheme === null && draftBase === "modern"}
        onClick={() => { setDraftBase("modern"); setDraftTheme(null); playFeedback("select"); }}>
        <span className="theme-choice-title">Arcade Moderno</span>
        <img src="/brand/arcade-light.svg" alt="" width="116" height="38" />
        <span className="theme-choice-description">Tema oficial · Claro e escuro</span>
      </button>
      {themeIds.map((id) => {
        const theme = consoleThemes[id];
        return <button type="button" className="theme-choice" key={id} disabled={busy} aria-pressed={draftTheme === id}
          aria-label={theme.name + ", " + theme.year + ", " + theme.generation} onClick={() => selectTheme(id)}>
          <span className="theme-choice-title"><span><ConsoleIcon theme={id} /> {theme.name}</span><small>{theme.year}</small></span>
          <ThemePreview theme={id} mode={draftMode} />
          <span className="theme-swatches" aria-label="Quatro cores principais">{theme.palette.map((color) => <i key={color} style={{ backgroundColor: color }} />)}</span>
          <span className="theme-choice-description">{theme.generation} · {theme.description}</span>
          {draftTheme === id && <strong aria-live="polite">{appearance.consoleTheme === id ? "Tema atual" : "Selecionado para prévia"}</strong>}
        </button>;
      })}
    </div>
    <section className="card" aria-labelledby="theme-mode-title">
      <h2 id="theme-mode-title">Luminosidade</h2>
      <p>Escolha como as cores do console aparecem no seu dispositivo.</p>
      <div className="theme-mode" role="group" aria-label="Modo de luminosidade">
        {(Object.entries(appearanceModes) as [AppearanceMode, string][]).map(([mode, label]) =>
          <button className="secondary" type="button" key={mode} disabled={busy} aria-pressed={draftMode === mode} onClick={() => setDraftMode(mode)}>{label}</button>)}
      </div>
    </section>
    <div className="theme-actions">
      <button className="secondary" type="button" disabled={busy} onClick={cancel}>Cancelar</button>
      <button className={"primary " + (confirmation ? "theme-confirmation" : "")} type="button" disabled={busy || !changed} onClick={() => void save()}>
        {busy ? "Aplicando…" : confirmation ? "✓ Tema aplicado" : "Aplicar tema"}
      </button>
    </div>
  </section>;
}
