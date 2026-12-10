(() => {
  const themes = ["snes", "playstation", "gameboy", "gameboy-color", "megadrive"];
  const modes = ["system", "light", "dark"];
  try {
    const saved = JSON.parse(localStorage.getItem("clube-appearance-last") || "null");
    const appearance = saved && saved.appearance;
    const root = document.documentElement;
    if (appearance?.reducedMotion === true) root.dataset.reducedMotion = "true";
    if (!themes.includes(appearance?.consoleTheme) || !modes.includes(appearance?.mode)) return;
    root.dataset.theme = "retro";
    root.dataset.consoleTheme = appearance.consoleTheme;
    root.dataset.appearanceMode = appearance.mode === "system"
      ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      : appearance.mode;
    root.dataset.appearancePreference = appearance.mode;
  } catch { /* first use or unavailable storage: the app applies its safe default */ }
})();
