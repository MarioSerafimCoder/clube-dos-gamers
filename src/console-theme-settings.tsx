import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { arcadePalette, appearanceModes, consoleThemes, themes, type Appearance, type AppearanceMode, type ConsoleTheme } from "../shared/appearance";
import { api, invalidateQueries } from "./api";
import { useClub } from "./context";
import { appearanceChange, applyAppearance, clearQueuedAppearance, queueAppearance, readQueuedAppearance } from "./appearance-client";
import { ErrorBox, Icon } from "./ui";
import "./console-theme-settings.css";

const themeIds = Object.keys(consoleThemes) as ConsoleTheme[];
const summaries: Record<ConsoleTheme, string> = {
  snes: "16 bits · Cinza-lilás e violeta, com detalhes do controle.",
  playstation: "32 bits · Cinza de console e seleção azul.",
  gameboy: "LCD portátil · Oliva e creme com o visual clássico.",
  "gameboy-color": "8 bits portátil · A evolução colorida em violeta.",
  megadrive: "16 bits · Grafite, azul elétrico e seleção amarela.",
};

function ThemeChoice({ id, selected, disabled, onClick }: {
  id: ConsoleTheme | "modern"; selected: boolean; disabled: boolean; onClick: () => void;
}) {
  const theme = id === "modern" ? null : consoleThemes[id];
  const name = theme?.name ?? "Arcade Moderno";
  const palette = theme?.palette ?? arcadePalette;
  const descriptionId = "theme-description-" + id;
  return <button type="button" className="theme-choice" disabled={disabled} aria-pressed={selected}
    aria-label={theme ? `${name}, ${theme.year}, ${theme.generation}` : name}
    aria-describedby={descriptionId} onClick={onClick}>
    <span className="theme-choice-heading">
      <span>{name}</span>
      {selected
        ? <span className="theme-choice-check"><Icon name="check" /></span>
        : theme && <span className="theme-choice-year" aria-hidden="true">{theme.year}</span>}
    </span>
    <span className="theme-choice-body">
      <span className="theme-choice-art">
        {theme
          ? <img src={`/design/theme-consoles/${id}.webp`} alt="" width="136" height="114" decoding="async" />
          : <span className="theme-arcade-mascot" aria-hidden="true" />}
      </span>
      <span className="theme-choice-details">
        <span className="theme-swatches" aria-hidden="true">
          {palette.map((color) => <i key={color} style={{ backgroundColor: color }} />)}
        </span>
        <span className="theme-choice-description" id={descriptionId}>
          {id === "modern" ? "Tema oficial · Claro e escuro." : summaries[id]}
        </span>
      </span>
    </span>
  </button>;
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

  function selectTheme(theme: ConsoleTheme | "modern") {
    if (theme === "modern") setDraftBase("modern");
    setDraftTheme(theme === "modern" ? null : theme);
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
          const queued = readQueuedAppearance(member.id);
          const { patch, expected } = appearanceChange(appearance, next);
          saved = await api<Appearance>("/appearance", "PUT", {
            ...queued?.patch, ...patch, expected: { ...expected, ...queued?.expected },
          });
          clearQueuedAppearance(member.id);
        }
        catch (reason) {
          if (!(reason instanceof TypeError)) throw reason;
          offline = true;
          queueAppearance(member.id, appearance, next);
        }
      } else {
        queueAppearance(member.id, appearance, next);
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
    <header className="theme-picker-heading">
      <h1 id="theme-picker-title"><Icon name="game" /> Escolha seu tema</h1>
      <p>Escolha a identidade oficial ou um dos cinco consoles clássicos.</p>
    </header>
    <ErrorBox error={error} />
    {status && <p className="theme-feedback" role="status">{status}</p>}
    <div className="theme-grid" role="group" aria-label="Temas disponíveis">
      <ThemeChoice id="modern" selected={draftTheme === null && draftBase === "modern"} disabled={busy}
        onClick={() => selectTheme("modern")} />
      {themeIds.map((id) => <ThemeChoice key={id} id={id} selected={draftTheme === id} disabled={busy}
        onClick={() => selectTheme(id)} />)}
    </div>
    <section className="theme-lighting" aria-labelledby="theme-mode-title">
      <h2 id="theme-mode-title">Luminosidade</h2>
      <div className="theme-mode" role="group" aria-label="Modo de luminosidade">
        {(Object.entries(appearanceModes) as [AppearanceMode, string][]).map(([mode, label]) =>
          <button type="button" key={mode} disabled={busy} aria-pressed={draftMode === mode} onClick={() => setDraftMode(mode)}>{label}</button>)}
      </div>
    </section>
    <section className="theme-preview" aria-labelledby="theme-preview-title">
      <h2 id="theme-preview-title">Prévia do tema</h2>
      <strong>{draftTheme ? consoleThemes[draftTheme].name : themes[draftBase]}</strong>
      <p>Encontre jogos e acompanhe o clube.</p>
      <div className="row theme-preview-actions" aria-hidden="true">
        <span className="primary">Ação principal</span>
        <span className="secondary">Ação secundária</span>
        <span className="theme-preview-selected">Aba selecionada</span>
      </div>
    </section>
    <div className="theme-actions">
      <button type="button" disabled={busy} onClick={cancel}>Cancelar</button>
      <button className={"theme-apply" + (confirmation ? " theme-confirmation" : "")} type="button" aria-busy={busy} disabled={busy || !changed} onClick={() => void save()}>
        {busy ? "Aplicando…" : confirmation ? "✓ Tema aplicado" : "Aplicar tema"}
      </button>
    </div>
  </section>;
}
