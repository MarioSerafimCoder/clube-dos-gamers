import { legacyThemes, consoleThemes, appearanceModes, defaultAppearance, type Appearance } from "../shared/appearance-values";

function appearancePatch(value: unknown): Partial<Appearance> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  for (const [key, field] of Object.entries(value)) {
    if (!Object.hasOwn(defaultAppearance, key)) return null;
    if (key === "theme" ? typeof field !== "string" || !Object.hasOwn(legacyThemes, field)
      : key === "consoleTheme" ? field !== null && (typeof field !== "string" || !Object.hasOwn(consoleThemes, field))
      : key === "mode" ? typeof field !== "string" || !Object.hasOwn(appearanceModes, field)
      : key === "volume" ? typeof field !== "number" || !Number.isInteger(field) || field < 0 || field > 100
      : typeof field !== "boolean") return null;
  }
  return value as Partial<Appearance>;
}
function fullAppearance(value: unknown): Appearance | null {
  const patch = appearancePatch(value);
  return patch && Object.keys(patch).length === Object.keys(defaultAppearance).length ? patch as Appearance : null;
}

const activeKey = "clube-appearance-last";
const cacheKey = (id: string) => "clube-appearance:" + id;
const pendingKey = (id: string) => "clube-appearance-pending:" + id;

function storage() {
  try { return window.localStorage; } catch { return null; }
}

export function applyAppearance(id: string, appearance: Appearance) {
  const root = document.documentElement;
  const systemDark = matchMedia("(prefers-color-scheme: dark)").matches;
  const mode = appearance.mode === "system" ? (systemDark ? "dark" : "light") : appearance.mode;
  root.dataset.theme = appearance.consoleTheme || appearance.theme === "modern" ? "retro" : appearance.theme;
  if (appearance.consoleTheme) root.dataset.consoleTheme = appearance.consoleTheme;
  else if (appearance.theme === "modern") root.dataset.consoleTheme = "modern";
  else delete root.dataset.consoleTheme;
  root.dataset.appearanceMode = mode;
  root.dataset.appearancePreference = appearance.mode;
  root.dataset.reducedMotion = String(appearance.reducedMotion);
  root.dispatchEvent(new Event("clube-motion-change"));
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const computed = getComputedStyle(root);
  const background = computed.getPropertyValue("--color-background").trim() || computed.getPropertyValue("--bg").trim();
  if (meta && background) meta.content = background;
  void id;
}

export function saveAppearanceCache(id: string, appearance: Appearance) {
  try {
    storage()?.setItem(cacheKey(id), JSON.stringify(appearance));
    storage()?.setItem(activeKey, JSON.stringify({ id, appearance }));
  } catch { /* storage is optional */ }
}

export function readAppearanceCache(id: string): Appearance | null {
  try {
    const raw = storage()?.getItem(cacheKey(id));
    if (!raw) return null;
    return fullAppearance(JSON.parse(raw));
  } catch { return null; }
}

type AppearanceChange = Partial<Appearance>;
export function appearanceChange(previous: Appearance, next: Appearance) {
  const fields = (Object.keys(next) as (keyof Appearance)[]).filter(key => previous[key] !== next[key]);
  const patch = Object.fromEntries(fields.map(key => [key, next[key]])) as AppearanceChange;
  const expected = Object.fromEntries(fields.map(key => [key, previous[key]])) as AppearanceChange;
  return { patch, expected };
}
export function queueAppearance(id: string, previous: Appearance, appearance: Appearance) {
  const queued = readQueuedAppearance(id);
  const { patch, expected } = appearanceChange(previous, appearance);
  try { storage()?.setItem(pendingKey(id), JSON.stringify({
    patch: { ...queued?.patch, ...patch }, expected: { ...expected, ...queued?.expected },
  })); } catch { /* Storage is optional. */ }
}

export function readQueuedAppearance(id: string): { patch: AppearanceChange; expected: AppearanceChange } | null {
  try {
    const raw = JSON.parse(storage()?.getItem(pendingKey(id)) ?? "null");
    const patch = appearancePatch(raw?.patch);
    const expected = appearancePatch(raw?.expected);
    return patch && expected ? { patch, expected } : null;
  } catch { return null; }
}

export function clearQueuedAppearance(id: string) {
  try { storage()?.removeItem(pendingKey(id)); } catch { /* storage is optional */ }
}

export function clearAppearanceForLogout(id: string) {
  try {
    const current = JSON.parse(storage()?.getItem(activeKey) ?? "null") as { id?: string } | null;
    if (current?.id === id) storage()?.removeItem(activeKey);
    storage()?.removeItem(cacheKey(id));
    storage()?.removeItem(pendingKey(id));
  } catch { /* storage is optional */ }
}

export function clearActiveAppearance() {
  try {
    const saved = JSON.parse(storage()?.getItem(activeKey) ?? "null") as { id?: string } | null;
    if (saved?.id) {
      storage()?.removeItem(cacheKey(saved.id));
      storage()?.removeItem(pendingKey(saved.id));
    }
    storage()?.removeItem(activeKey);
  } catch { /* storage is optional */ }
}

let channel: BroadcastChannel | null = null;
export function broadcastAppearance(id: string, appearance: Appearance) {
  try {
    channel ??= new BroadcastChannel("clube-appearance-v1");
    channel.postMessage({ id, appearance });
  } catch { /* storage event remains the fallback */ }
}

export function subscribeAppearance(listener: (id: string, appearance: Appearance) => void) {
  let channelInstance: BroadcastChannel | null = null;
  const handle = (event: MessageEvent) => {
    const data = event.data as { id?: unknown; appearance?: unknown };
    if (typeof data?.id !== "string") return;
    const parsed = fullAppearance(data.appearance);
    if (parsed) listener(data.id, parsed);
  };
  try {
    channelInstance = new BroadcastChannel("clube-appearance-v1");
    channelInstance.addEventListener("message", handle);
  } catch { channelInstance = null; }
  const onStorage = (event: StorageEvent) => {
    if (!event.key?.startsWith("clube-appearance:")) return;
    const id = event.key.slice("clube-appearance:".length);
    try {
      const parsed = fullAppearance(JSON.parse(event.newValue ?? "null"));
      if (parsed) listener(id, parsed);
    } catch { /* ignore malformed cross-tab data */ }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    channelInstance?.removeEventListener("message", handle);
    channelInstance?.close();
    window.removeEventListener("storage", onStorage);
  };
}
