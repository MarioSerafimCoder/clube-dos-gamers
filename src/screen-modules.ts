import { prefetch, beginPriorityWork, prefetchSkipped } from "./prefetch";
const loaders = { profile: () => import("./profile"), games: () => import("./games"), club: () => import("./club") };
export type MainScreen = keyof typeof loaders;
// Three public code promises, shared by lazy navigation and preparation. No private data.
const modules: Partial<{ [K in MainScreen]: ReturnType<(typeof loaders)[K]> }> = {};
const loaded = new Set<MainScreen>();
function load<K extends MainScreen>(name: K) {
  if (!modules[name]) {
    const value = loaders[name]();
    modules[name] = value as never;
    void value.then(() => loaded.add(name), () => { delete modules[name]; });
  }
  return modules[name] as ReturnType<(typeof loaders)[K]>;
}
export function loadScreen<K extends MainScreen>(name: K): ReturnType<(typeof loaders)[K]> {
  prefetch.claim("module:" + name);
  const end = beginPriorityWork();
  return load(name).finally(end) as ReturnType<(typeof loaders)[K]>;
}
export function prepareScreen(name: MainScreen, priority: 1 | 2, signal: AbortSignal) {
  if (loaded.has(name)) { prefetchSkipped("module", "/" + name, "fresh"); return Promise.resolve(false); }
  return prefetch.enqueue({ key: "module:" + name, kind: "module", route: "/" + name, priority, signal,
    run: async signal => { if (signal.aborted) return false; await load(name); return !signal.aborted; } });
}
