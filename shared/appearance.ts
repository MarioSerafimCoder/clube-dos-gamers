import { z } from "zod";

export const legacyThemes = {
  modern: "Arcade Moderno",
  retro: "Clube Retrô",
  arcade: "Arcade",
  monochrome: "Monocromático",
  "16-bit": "16 Bits",
  "32-bit": "32 Bits",
} as const;
export const themes = legacyThemes;
export type Theme = keyof typeof legacyThemes;

export const consoleThemes = {
  snes: {
    name: "Super Nintendo",
    year: 1990,
    generation: "16 bits",
    description: "Uma paleta equilibrada, inspirada no acabamento cinza e violeta do console.",
    palette: ["#292735", "#454152", "#8875B5", "#E2DDE8"],
    icon: "snes",
  },
  playstation: {
    name: "PlayStation",
    year: 1994,
    generation: "32 bits",
    description: "Tons industriais e azuis discretos para uma identidade tecnológica.",
    palette: ["#23262D", "#414650", "#7296BA", "#D5D4CF"],
    icon: "playstation",
  },
  gameboy: {
    name: "Game Boy",
    year: 1989,
    generation: "LCD portátil",
    description: "Grafite esverdeado, oliva, sálvia e creme com conforto de tela LCD.",
    palette: ["#303832", "#879B69", "#B6C28B", "#F1E8CA"],
    icon: "gameboy",
  },
  "gameboy-color": {
    name: "Game Boy Color",
    year: 1998,
    generation: "8 bits portátil",
    description: "Violeta sóbrio com verde suave, inspirado nos portáteis coloridos dos anos 90.",
    palette: ["#29243D", "#77649E", "#BED68A", "#F0EDE4"],
    icon: "gameboy-color",
  },
  megadrive: {
    name: "Mega Drive",
    year: 1988,
    generation: "16 bits",
    description: "Grafite azulado e vermelho queimado com presença arcade adulta.",
    palette: ["#191C23", "#303B4C", "#BC4C45", "#E4E0D8"],
    icon: "megadrive",
  },
} as const;
export type ConsoleTheme = keyof typeof consoleThemes;
export type AppearanceMode = "system" | "light" | "dark";
export const appearanceModes = {
  system: "Automático",
  light: "Claro",
  dark: "Escuro",
} as const satisfies Record<AppearanceMode, string>;

const legacyThemeSchema = z.enum(Object.keys(legacyThemes) as [Theme, ...Theme[]]);
const consoleThemeSchema = z.enum(Object.keys(consoleThemes) as [ConsoleTheme, ...ConsoleTheme[]]);
const modeSchema = z.enum(["system", "light", "dark"]);
const preferenceFields = {
  theme: legacyThemeSchema,
  consoleTheme: consoleThemeSchema.nullable(),
  mode: modeSchema,
  reducedMotion: z.boolean(),
  sound: z.boolean(),
  volume: z.number().int().min(0).max(100),
  haptic: z.boolean(),
};
export const appearanceSchema = z.strictObject(preferenceFields);
// Older installed app versions do not send consoleTheme or mode. The server
// merges those omitted keys with the saved values instead of clearing them.
export const appearanceInputSchema = z.strictObject({
  ...preferenceFields,
  consoleTheme: consoleThemeSchema.nullable().optional(),
  mode: modeSchema.optional(),
});
export const storedAppearanceSchema = z.strictObject({
  ...preferenceFields,
}).partial();
export type Appearance = z.infer<typeof appearanceSchema>;

export const defaultAppearance: Appearance = {
  theme: "modern",
  consoleTheme: null,
  mode: "system",
  reducedMotion: false,
  sound: false,
  volume: 30,
  haptic: false,
};
// Existing members without a saved row keep the original dark Club Retrô
// appearance. New members receive defaultAppearance from the insert trigger.
export const legacyDefaultAppearance: Appearance = {
  ...defaultAppearance,
  theme: "retro",
  consoleTheme: null,
  mode: "dark",
};

export type ConsoleThemeTokens = Record<
  | "--color-background"
  | "--color-surface"
  | "--color-surface-elevated"
  | "--color-border"
  | "--color-text"
  | "--color-text-muted"
  | "--color-surface-text"
  | "--color-surface-muted"
  | "--color-primary"
  | "--color-primary-contrast"
  | "--color-secondary"
  | "--color-accent"
  | "--color-accent-text"
  | "--color-surface-accent-text"
  | "--color-warning-text"
  | "--color-surface-warning-text"
  | "--color-icon"
  | "--color-icon-active"
  | "--color-navigation"
  | "--color-navigation-text"
  | "--color-navigation-active"
  | "--color-navigation-active-text"
  | "--color-input"
  | "--color-button"
  | "--color-button-secondary"
  | "--color-button-secondary-text"
  | "--color-focus"
  | "--color-shadow"
  | "--color-danger"
  | "--color-success"
  | "--color-warning",
  string
>;

type RGB = readonly [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16)) as unknown as RGB;
const hex = (color: RGB) => "#" + color.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("").toUpperCase();
const mix = (left: string, right: string, amount: number) => {
  const a = rgb(left), b = rgb(right);
  return hex(a.map((value, index) => value * (1 - amount) + b[index] * amount) as unknown as RGB);
};
const luminance = (color: string) => rgb(color).map((value) => {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
export const contrastRatio = (first: string, second: string) => {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
};

function readableButton(accent: string, dark: string, light: string) {
  const foreground = contrastRatio(accent, dark) >= contrastRatio(accent, light) ? dark : light;
  if (contrastRatio(accent, foreground) >= 4.5) return { background: accent, foreground };
  const opposite = foreground === dark ? light : dark;
  for (let step = 1; step <= 100; step++) {
    const candidate = mix(accent, opposite, step / 100);
    if (contrastRatio(candidate, foreground) >= 4.5) return { background: candidate, foreground };
  }
  return { background: accent, foreground };
}

function readableText(candidate: string, background: string, toward: string) {
  if (contrastRatio(candidate, background) >= 4.5) return candidate;
  for (let step = 1; step <= 100; step++) {
    const value = mix(candidate, toward, step / 100);
    if (contrastRatio(value, background) >= 4.5) return value;
  }
  return toward;
}

export function consoleThemeTokens(theme: ConsoleTheme, mode: Exclude<AppearanceMode, "system">): ConsoleThemeTokens {
  const [shell, midtone, accentColor, light] = consoleThemes[theme].palette;
  const isLight = mode === "light";
  const gameBoyLight = theme === "gameboy" && isLight;
  const background = isLight ? light : shell;
  const text = isLight ? shell : light;
  const surface = gameBoyLight ? shell : isLight ? mix(light, midtone, 0.08) : theme === "gameboy" ? mix("#252729", shell, 0.4) : mix(shell, midtone, 0.48);
  const surfaceText = gameBoyLight ? light : text;
  const surfaceMuted = gameBoyLight
    ? readableText(mix(accentColor, midtone, 0.28), surface, light)
    : readableText(mix(text, midtone, 0.36), surface, text);
  const primary = readableButton(accentColor, shell, light);
  const accentText = readableText(accentColor, background, text);
  const surfaceAccentText = readableText(accentColor, surface, surfaceText);
  const warning = mix(accentColor, light, 0.45);
  const warningText = readableText(warning, background, text);
  const surfaceWarningText = readableText(warning, surface, surfaceText);
  const muted = readableText(mix(text, midtone, 0.4), background, text);
  const secondary = isLight ? mix(light, midtone, 0.17) : mix(shell, midtone, 0.38);
  const selectedButton = readableButton(isLight ? mix(midtone, accentColor, 0.32) : mix(shell, midtone, 0.45), shell, light);
  const border = gameBoyLight ? mix(shell, midtone, 0.7) : isLight ? mix(light, midtone, 0.45) : mix(midtone, light, 0.16);
  const elevated = gameBoyLight ? mix(shell, midtone, 0.24) : isLight ? mix(light, midtone, 0.12) : mix(surface, midtone, 0.32);
  const focus = readableButton(accentColor, shell, light).background;
  return {
    "--color-background": background,
    "--color-surface": surface,
    "--color-surface-elevated": elevated,
    "--color-border": border,
    "--color-text": text,
    "--color-text-muted": muted,
    "--color-surface-text": surfaceText,
    "--color-surface-muted": surfaceMuted,
    "--color-primary": primary.background,
    "--color-primary-contrast": primary.foreground,
    "--color-secondary": secondary,
    "--color-accent": accentColor,
    "--color-accent-text": accentText,
    "--color-surface-accent-text": surfaceAccentText,
    "--color-warning-text": warningText,
    "--color-surface-warning-text": surfaceWarningText,
    "--color-icon": text,
    "--color-icon-active": accentText,
    "--color-navigation": isLight ? (gameBoyLight ? light : mix(light, midtone, 0.06)) : shell,
    "--color-navigation-text": isLight ? shell : light,
    "--color-navigation-active": selectedButton.background,
    "--color-navigation-active-text": selectedButton.foreground,
    "--color-input": gameBoyLight ? elevated : isLight ? mix(light, midtone, 0.1) : mix(shell, midtone, 0.36),
    "--color-button": primary.background,
    "--color-button-secondary": gameBoyLight ? accentColor : secondary,
    "--color-button-secondary-text": gameBoyLight ? shell : text,
    "--color-focus": focus,
    "--color-shadow": shell,
    "--color-danger": primary.background,
    "--color-success": readableText(midtone, background, text),
    "--color-warning": warning,
  };
}

export function modernThemeTokens(mode: "light" | "dark"): ConsoleThemeTokens & Record<"--color-success-surface", string> {
  const dark = mode === "dark";
  const bg = dark ? "#141414" : "#F5F5F5";
  const surface = dark ? "#222222" : "#FFFFFF";
  const text = dark ? "#F5F5F5" : "#1C1C1A";
  const muted = dark ? "#B8B8B8" : "#606060";
  const primary = dark ? "#FF6266" : "#C9232B";
  const secondary = dark ? "#303030" : "#EAEAEA";
  const accent = "#FFC52A";
  return {
    "--color-background": bg, "--color-surface": surface, "--color-surface-elevated": secondary,
    "--color-border": dark ? "#3B3B3B" : "#DCDCDC",
    "--color-text": text, "--color-text-muted": muted, "--color-surface-text": text, "--color-surface-muted": muted,
    "--color-primary": primary, "--color-primary-contrast": dark ? "#141414" : "#FFFFFF",
    "--color-secondary": secondary, "--color-accent": accent,
    "--color-accent-text": primary, "--color-surface-accent-text": primary,
    "--color-warning-text": dark ? accent : "#755100", "--color-surface-warning-text": dark ? accent : "#755100",
    "--color-icon": muted, "--color-icon-active": primary, "--color-navigation": surface,
    "--color-navigation-text": muted, "--color-navigation-active": secondary, "--color-navigation-active-text": primary,
    "--color-input": surface, "--color-button": primary, "--color-button-secondary": secondary,
    "--color-button-secondary-text": text, "--color-focus": primary, "--color-shadow": "#141414",
    "--color-danger": primary, "--color-success": dark ? "#A5E0B5" : "#23613D",
    "--color-success-surface": dark ? "#20372A" : "#E1F2E7", "--color-warning": accent,
  };
}
