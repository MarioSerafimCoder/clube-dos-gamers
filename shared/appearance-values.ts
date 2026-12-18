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

export interface Appearance {
  theme: Theme;
  consoleTheme: ConsoleTheme | null;
  mode: AppearanceMode;
  reducedMotion: boolean;
  sound: boolean;
  volume: number;
  haptic: boolean;
}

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
