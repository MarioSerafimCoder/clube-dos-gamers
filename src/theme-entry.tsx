import { arcadePalette, consoleThemes, themes, type Appearance } from "../shared/appearance-values";
import { Icon } from "./ui";

export function ThemeEntry({ appearance, memberId, fromSettings = false, onNavigate }: {
  appearance: Appearance; memberId: string; fromSettings?: boolean; onNavigate?: () => void;
}) {
  const selected = appearance.consoleTheme && consoleThemes[appearance.consoleTheme];
  const palette = selected?.palette ?? (appearance.theme === "modern" ? arcadePalette :
    ["var(--bg)", "var(--surface)", "var(--focus)", "var(--text)"]);
  return <a className="theme-entry" href={"#/perfil/" + encodeURIComponent(memberId) + "/temas" + (fromSettings ? "?origem=configuracoes" : "")} onClick={onNavigate}>
    <span className="theme-entry-copy">
      <span className="theme-entry-icon"><Icon name="palette" /></span>
      <span className="theme-entry-label"><strong>Temas</strong><small>{selected?.name ?? themes[appearance.theme]}</small></span>
    </span>
    <span className="theme-swatches" aria-label="Prévia das cores do tema">{palette.map((color) => <i key={color} style={{ backgroundColor: color }} />)}</span>
    <Icon name="arrow" />
  </a>;
}
