type Task = { run: () => Promise<unknown> | void; interval: number; due: number; running: boolean; failures: number };
const tasks = new Set<Task>();
let timer: ReturnType<typeof setTimeout> | undefined;
function schedule() {
  clearTimeout(timer);
  if (document.hidden || !navigator.onLine) return;
  const waiting = [...tasks].filter(task => !task.running);
  if (!waiting.length) return;
  timer = setTimeout(tick, Math.max(0, Math.min(...waiting.map(task => task.due)) - Date.now()));
}
function tick() {
  for (const task of tasks) {
    if (task.running || task.due > Date.now()) continue;
    task.running = true;
    void Promise.resolve().then(task.run).then(() => { task.failures = 0; }, () => { task.failures = Math.min(3, task.failures + 1); }).finally(() => {
      task.running = false;
      task.due = Date.now() + Math.min(300000, task.interval * 2 ** task.failures);
      schedule();
    });
  }
  schedule();
}
export function watchForeground(run: Task["run"], interval: number) {
  const task: Task = { run, interval, due: Date.now() + interval, running: false, failures: 0 };
  if (!tasks.size) {
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("online", schedule);
  }
  tasks.add(task);
  schedule();
  return () => {
    tasks.delete(task);
    if (!tasks.size) {
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("online", schedule);
    }
    schedule();
  };
}
