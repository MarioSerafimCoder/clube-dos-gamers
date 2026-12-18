// Policy and bounded storage for useQuery.
export function queryPolicy(path: string) {
  const route = path.split("?")[0];
  if (route.endsWith("/lobby") || route === "/credential/qr" || route === "/hall" || /^\/(verdicts|official)\//.test(route)) return { fresh: 0, retain: 0 };
  if (/^\/members\/[^/]+\/progress-summary$/.test(route)) return { fresh: 60000, retain: 600000 };
  if (/^\/members\/[^/]+(?:\/achievements)?$/.test(route)) return { fresh: 300000, retain: 1800000 };
  if (route === "/retrospective") return { fresh: 300000, retain: 1800000 };
  if (route === "/collection") return { fresh: 120000, retain: 600000 };
  if (route === "/posts" && new URLSearchParams(path.split("?")[1]).has("author")) return { fresh: 60000, retain: 600000 };
  if (/^\/(members|games)(\/|$)/.test(route)) return { fresh: 120000, retain: 600000 };
  if (/^\/(settings|providers|appearance)$/.test(route)) return { fresh: 300000, retain: 1800000 };
  if (route === "/notifications") return { fresh: 20000, retain: 120000 };
  if (route === "/cycles/current" || route === "/club/month") return { fresh: 60000, retain: 300000 };
  if (/^\/meetings(?:\/\d+)?$/.test(route)) return { fresh: 30000, retain: 300000 };
  if (/^\/(admin|meetings|cycles|credential)(\/|$)/.test(route)) return { fresh: 30000, retain: 30000 };
  return { fresh: 30000, retain: 600000 };
}
export type QueryEntry = { data?: unknown; expires: number; until: number; removed: boolean; error?: string; errorStatus?: number };
export class QueryCache {
  readonly entries = new Map<string, QueryEntry>();
  readonly limit: number;
  readonly protectedKey: (key: string) => boolean;
  private cursor = 0;
  constructor(limit = 100, protectedKey: (key: string) => boolean = () => false) { this.limit = limit; this.protectedKey = protectedKey; }
  prune(now = Date.now(), budget = 12) {
    const keys = [...this.entries.keys()];
    for (let i = 0; i < Math.min(budget, keys.length); i++) {
      const key = keys[(this.cursor + i) % keys.length], entry = this.entries.get(key)!;
      if (entry.until <= now && !this.protectedKey(key)) this.entries.delete(key);
    }
    this.cursor = keys.length ? (this.cursor + budget) % keys.length : 0;
  }
  get(key: string, now = Date.now()) {
    this.prune(now);
    const entry = this.entries.get(key);
    if (!entry) return;
    if (entry.until <= now && !this.protectedKey(key)) { this.entries.delete(key); return; }
    this.entries.delete(key); this.entries.set(key, entry);
    return entry;
  }
  set(key: string, data: unknown, now = Date.now()) {
    const policy = queryPolicy(key);
    return this.store(key, { data, expires: now + policy.fresh, until: now + policy.retain, removed: false });
  }
  restore(key: string, data: unknown, now = Date.now()) {
    if (this.entries.has(key)) return;
    this.store(key, { data, expires: 0, until: now + queryPolicy(key).retain, removed: false });
  }
  private store(key: string, entry: QueryEntry) {
    this.prune();
    if (!this.entries.has(key) && this.entries.size >= this.limit) {
      const victim = [...this.entries.keys()].find(candidate => !this.protectedKey(candidate));
      if (victim === undefined) return false; // Keep the hard cap and all live queries.
      this.entries.delete(victim);
    }
    this.entries.delete(key); this.entries.set(key, entry);
    return true;
  }
  invalidate(key: string, revive = false) {
    const entry = this.entries.get(key);
    if (entry && (!entry.removed || revive)) this.entries.set(key, { ...entry, expires: 0, removed: false, error: undefined, errorStatus: undefined });
  }
  remove(key: string, error?: string, errorStatus = 404) {
    this.store(key, { expires: 0, until: Date.now() + 600000, removed: true, error, errorStatus });
  }
  fail(key: string, error: string, errorStatus?: number) {
    const entry = this.entries.get(key);
    if (entry && !entry.removed) this.entries.set(key, { ...entry, expires: 0, error, errorStatus });
  }
  clear() { this.entries.clear(); }
}
