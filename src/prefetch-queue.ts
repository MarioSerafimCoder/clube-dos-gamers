export type PrefetchTask = {
  key: string; kind: "module" | "query" | "catalog" | "feed"; route: string; priority: 1 | 2;
  run: (signal: AbortSignal) => Promise<boolean>; signal?: AbortSignal;
};
type Job = PrefetchTask & { controller: AbortController; promise: Promise<boolean>; resolve: (value: boolean) => void; started: boolean; claimed: boolean; epoch: number; detach: () => void };
type Hooks = {
  eligible: (priority: 1 | 2) => boolean;
  idle: (run: () => void) => () => void;
  report: (event: string, task: PrefetchTask) => void;
};

// Scheduling metadata only. Query/catalog/feed data stay in their existing caches.
export class PrefetchQueue {
  private jobs = new Map<string, Job>();
  private history = new Map<string, { task: PrefetchTask; ready: boolean; used: boolean }>();
  private running?: Job;
  private idleCancel?: () => void;
  private foreground = 0;
  private starts = 0;
  private epoch = 0;
  private paused = false;
  private hooks: Hooks;
  readonly limit: number;
  constructor(hooks: Hooks, limit = 8) { this.hooks = hooks; this.limit = limit; }
  enqueue(task: PrefetchTask): Promise<boolean> {
    if (task.signal?.aborted) return Promise.resolve(false);
    const existing = this.jobs.get(task.key);
    if (existing) { existing.priority = Math.min(existing.priority, task.priority) as 1 | 2; this.wake(); return existing.promise; }
    if (this.history.has(task.key) || this.starts + this.jobs.size >= this.limit || this.paused) return Promise.resolve(false);
    let resolve!: (value: boolean) => void;
    const promise = new Promise<boolean>(done => { resolve = done; });
    const job: Job = { ...task, promise, resolve, controller: new AbortController(), started: false, claimed: false, epoch: this.epoch, detach: () => {} };
    const cancel = () => this.cancel(job);
    task.signal?.addEventListener("abort", cancel, { once: true });
    job.detach = () => task.signal?.removeEventListener("abort", cancel);
    this.jobs.set(job.key, job); this.wake();
    return promise;
  }
  wake() {
    if (this.foreground || this.running || this.idleCancel || this.paused) return;
    const job = [...this.jobs.values()].filter(job => !job.started && this.hooks.eligible(job.priority)).sort((a,b) => a.priority-b.priority)[0];
    if (!job) return;
    this.idleCancel = this.hooks.idle(() => {
      this.idleCancel = undefined;
      if (this.foreground || this.running || this.paused) return;
      // Re-evaluate priority after the idle wait; an intention may have arrived.
      const next = [...this.jobs.values()].filter(item => !item.started && this.hooks.eligible(item.priority)).sort((a,b) => a.priority-b.priority)[0];
      if (!next) return;
      this.start(next);
    });
  }
  private start(job: Job) {
    job.started = true; this.running = job; this.starts++;
    this.hooks.report("started", job);
    void Promise.resolve().then(() => job.run(job.controller.signal)).then(ready => {
      if (job.controller.signal.aborted || job.epoch !== this.epoch) return;
      this.history.set(job.key, { task: { key: job.key, kind: job.kind, route: job.route, priority: job.priority, run: async () => false }, ready, used: job.claimed });
      if (ready) { this.hooks.report("completed", job); if (job.claimed) this.hooks.report("used", job); }
      job.resolve(ready);
    }, () => {
      if (job.epoch === this.epoch && !job.controller.signal.aborted)
        this.history.set(job.key, { task: { key: job.key, kind: job.kind, route: job.route, priority: job.priority, run: async () => false }, ready: false, used: false });
      job.resolve(false); // Never retry speculative failures automatically.
    }).finally(() => {
      job.detach();
      if (this.jobs.get(job.key) === job) this.jobs.delete(job.key);
      if (this.running === job) this.running = undefined;
      this.wake();
    });
  }
  claim(key: string) {
    const job = this.jobs.get(key);
    if (job && !job.started) { this.cancel(job); return; }
    if (job && !job.claimed && !job.controller.signal.aborted) job.claimed = true;
    const past = this.history.get(key);
    if (past?.ready && !past.used) { past.used = true; this.hooks.report("used", past.task); }
  }
  beginForeground() {
    const epoch = this.epoch;
    this.foreground++; this.idleCancel?.(); this.idleCancel = undefined;
    if (this.running && !this.running.claimed) this.cancel(this.running);
    let ended = false;
    return () => { if (!ended && epoch === this.epoch) { ended = true; this.foreground = Math.max(0, this.foreground-1); this.wake(); } };
  }
  suspend(pressure = false) {
    if (pressure) this.paused = true;
    this.idleCancel?.(); this.idleCancel = undefined;
    for (const job of this.jobs.values()) this.cancel(job);
  }
  private cancel(job: Job, force = false) {
    if (job.claimed && !force) return;
    if (job.controller.signal.aborted) return;
    job.controller.abort(); job.detach(); job.resolve(false);
    if (job.started && job.epoch === this.epoch) this.hooks.report("cancelled", job);
    if (!job.started) this.jobs.delete(job.key);
  }
  reset() {
    for (const job of this.jobs.values()) this.cancel(job, true);
    this.jobs.clear(); this.history.clear(); this.epoch++; this.starts = 0; this.foreground = 0; this.paused = false;
    this.idleCancel?.(); this.idleCancel = undefined;
    // A native module import cannot be physically aborted. Do not overlap it with another speculation.
  }
}
