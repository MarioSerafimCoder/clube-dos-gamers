import { consoleThemes, type Appearance } from "../shared/appearance";
import { Icon } from "./ui";

export function ThemeEntry({ appearance, memberId }: { appearance: Appearance; memberId: string }) {
  const selected = appearance.consoleTheme && consoleThemes[appearance.consoleTheme];
  const palette = selected?.palette ?? consoleThemes.gameboy.palette;
  return <a className="theme-entry" href={"#/perfil/" + encodeURIComponent(memberId) + "/temas"}>
    <span className="theme-entry-copy">
      <span className="theme-entry-icon"><Icon name="gear" /></span>
      <span><strong>Temas</strong><small>{selected ? selected.name : "Escolha seu console favorito"}</small></span>
    </span>
    <span className="theme-swatches" aria-label="Prévia das cores do tema">{palette.map((color) => <i key={color} style={{ backgroundColor: color }} />)}</span>
    <Icon name="arrow" />
  </a>;
}
