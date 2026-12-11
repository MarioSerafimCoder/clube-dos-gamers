(() => {
  const themes = ["snes", "playstation", "gameboy", "gameboy-color", "megadrive"];
  const modes = ["system", "light", "dark"];
  try {
    const saved = JSON.parse(localStorage.getItem("clube-appearance-last") || "null");
    const appearance = saved && saved.appearance;
    const root = document.documentElement;
    if (appearance?.reducedMotion === true) root.dataset.reducedMotion = "true";
    const consoleTheme = themes.includes(appearance?.consoleTheme) ? appearance.consoleTheme : "";
    const theme = appearance?.theme || "modern";
    const mode = modes.includes(appearance?.mode) ? appearance.mode : "system";
    root.dataset.theme = consoleTheme || theme === "modern" ? "retro" : theme;
    if (consoleTheme || theme === "modern") root.dataset.consoleTheme = consoleTheme || "modern";
    root.dataset.appearanceMode = mode === "system"
      ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      : mode;
    root.dataset.appearancePreference = mode;
  } catch { /* first use or unavailable storage: the app applies its safe default */ }
})();
