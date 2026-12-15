type Task = { run: () => Promise<unknown> | void; interval: number; key: string; due: number; running: boolean; failures: number };
const tasks = new Set<Task>();
let activity = Date.now();
const idleLimit = 120_000;
export async function exclusiveForeground<T>(key: string, run: () => Promise<T> | T) {
  if (document.hidden || !navigator.onLine) return;
  if (!navigator.locks) return run();
  return navigator.locks.request("clube-refresh:" + key, { ifAvailable: true }, lock =>
    lock && !document.hidden && navigator.onLine ? run() : undefined);
}
function activate() {
  if (!document.hidden) activity = Date.now();
  schedule();
}
let timer: ReturnType<typeof setTimeout> | undefined;
function schedule() {
  clearTimeout(timer);
  if (document.hidden || !navigator.onLine || Date.now() - activity > idleLimit) return;
  const waiting = [...tasks].filter(task => !task.running);
  if (!waiting.length) return;
  timer = setTimeout(tick, Math.max(0, Math.min(...waiting.map(task => task.due)) - Date.now()));
}
function tick() {
  if (document.hidden || !navigator.onLine || Date.now() - activity > idleLimit) return;
  for (const task of tasks) {
    if (task.running || task.due > Date.now()) continue;
    task.running = true;
    void Promise.resolve().then(() => exclusiveForeground(task.key, task.run)).then(() => { task.failures = 0; }, () => { task.failures = Math.min(3, task.failures + 1); }).finally(() => {
      task.running = false;
      task.due = Date.now() + Math.min(300000, task.interval * 2 ** task.failures) + Math.random() * 3_000;
      schedule();
    });
  }
  schedule();
}
export function watchForeground(run: Task["run"], interval: number, key: string) {
  const task: Task = { run, interval, key, due: Date.now() + interval + Math.random() * 3000, running: false, failures: 0 };
  if (!tasks.size) {
    activity = Date.now();
    document.addEventListener("visibilitychange", activate);
    window.addEventListener("online", activate);
    window.addEventListener("pointerdown", activate);
    window.addEventListener("keydown", activate);
  }
  tasks.add(task);
  schedule();
  return () => {
    tasks.delete(task);
    if (!tasks.size) {
      document.removeEventListener("visibilitychange", activate);
      window.removeEventListener("online", activate);
      window.removeEventListener("pointerdown", activate);
      window.removeEventListener("keydown", activate);
    }
    schedule();
  };
}
