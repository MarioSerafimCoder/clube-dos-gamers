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

export const arcadePalette = ["#110F14", "#E32139", "#FF5068", "#F4E7E4"] as const;

export const consoleThemes = {
  snes: {
    name: "Super Nintendo",
    year: 1990,
    generation: "16 bits",
    description: "Cinza-lilás e violeta, com molduras de cartucho e detalhes do controle de 16 bits.",
    palette: ["#201A34", "#35294D", "#643CB0", "#DEDBE6"],
    icon: "snes",
  },
  playstation: {
    name: "PlayStation",
    year: 1994,
    generation: "32 bits",
    description: "Cinza de console, botões pixelados e seleção azul inspirados na primeira geração.",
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
    description: "Carcaça violeta, tela LCD verde e botões em relevo dos portáteis coloridos dos anos 90.",
    palette: ["#261C38", "#794698", "#CBDC51", "#EFE6D5"],
    icon: "gameboy-color",
  },
  megadrive: {
    name: "Mega Drive",
    year: 1988,
    generation: "16 bits",
    description: "Grafite azulado, molduras em azul elétrico e seleção amarela inspirada nas interfaces de 16 bits.",
    palette: ["#080C19", "#1B3265", "#568BFF", "#FFDB63"],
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
export const appearancePatchSchema = storedAppearanceSchema;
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

function superNintendoTokens(mode: "light" | "dark"): ConsoleThemeTokens {
  const [shell, panel, violet, shellLight] = consoleThemes.snes.palette;
  const dark = mode === "dark";
  const surface = dark ? "#2C2540" : "#F8F6FA";
  const text = dark ? "#F8F6FA" : "#292438";
  const muted = dark ? "#C8C0D6" : "#5E556C";
  const secondary = dark ? "#493763" : "#E9DDF8";
  const accentText = dark ? "#D3B8FF" : violet;
  const warningText = dark ? "#F4D163" : "#624800";
  return {
    "--color-background": dark ? shell : shellLight,
    "--color-surface": surface,
    "--color-surface-elevated": dark ? panel : "#EFEAF6",
    "--color-border": dark ? "#82729F" : "#A99DBB",
    "--color-text": text,
    "--color-text-muted": muted,
    "--color-surface-text": text,
    "--color-surface-muted": muted,
    "--color-primary": violet,
    "--color-primary-contrast": "#FFFFFF",
    "--color-secondary": secondary,
    "--color-accent": "#8B5BD6",
    "--color-accent-text": accentText,
    "--color-surface-accent-text": accentText,
    "--color-warning-text": warningText,
    "--color-surface-warning-text": warningText,
    "--color-icon": muted,
    "--color-icon-active": accentText,
    "--color-navigation": surface,
    "--color-navigation-text": muted,
    "--color-navigation-active": "#E9DDF8",
    "--color-navigation-active-text": violet,
    "--color-input": dark ? shell : surface,
    "--color-button": violet,
    "--color-button-secondary": secondary,
    "--color-button-secondary-text": text,
    "--color-focus": accentText,
    "--color-shadow": shell,
    "--color-danger": dark ? "#9D3154" : "#A32B53",
    "--color-success": dark ? "#B8E0A1" : "#315A36",
    "--color-warning": "#F4D163",
  };
}

function megaDriveTokens(mode: "light" | "dark"): ConsoleThemeTokens {
  const [grafite, azul, destaque, amarelo] = consoleThemes.megadrive.palette;
  const dark = mode === "dark";
  const text = dark ? "#EDF4FF" : "#172748";
  const muted = dark ? "#BAC9E6" : "#485C81";
  const surface = dark ? "#121D36" : "#F6F8FF";
  const active = dark ? "#172E62" : "#FCECB5";
  const accentText = dark ? "#A8C5FF" : "#224EA7";
  const warningText = dark ? amarelo : "#674707";
  const primary = "#2454BA";
  const secondary = dark ? azul : "#DBE7FF";
  return {
    "--color-background": dark ? grafite : "#E7EDF9",
    "--color-surface": surface,
    "--color-surface-elevated": dark ? "#182744" : "#EDF2FF",
    "--color-border": dark ? "#3C62AA" : "#7E99CD",
    "--color-text": text,
    "--color-text-muted": muted,
    "--color-surface-text": text,
    "--color-surface-muted": muted,
    "--color-primary": primary,
    "--color-primary-contrast": "#FFFFFF",
    "--color-secondary": secondary,
    "--color-accent": destaque,
    "--color-accent-text": accentText,
    "--color-surface-accent-text": accentText,
    "--color-warning-text": warningText,
    "--color-surface-warning-text": warningText,
    "--color-icon": muted,
    "--color-icon-active": dark ? amarelo : "#674707",
    "--color-navigation": dark ? "#0E172B" : "#F6F8FF",
    "--color-navigation-text": dark ? "#CBD9F4" : "#385079",
    "--color-navigation-active": active,
    "--color-navigation-active-text": dark ? amarelo : "#674707",
    "--color-input": dark ? "#0A1328" : "#FFFFFF",
    "--color-button": primary,
    "--color-button-secondary": secondary,
    "--color-button-secondary-text": text,
    "--color-focus": dark ? amarelo : "#224EA7",
    "--color-shadow": grafite,
    "--color-danger": "#A92D4C",
    "--color-success": dark ? "#86E6AE" : "#22573F",
    "--color-warning": amarelo,
  };
}

export function consoleThemeTokens(theme: ConsoleTheme, mode: Exclude<AppearanceMode, "system">): ConsoleThemeTokens {
  if (theme === "snes") return superNintendoTokens(mode);
  if (theme === "megadrive") return megaDriveTokens(mode);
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
