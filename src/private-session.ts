// One cancellation boundary for private work, independent of React's Effect lifecycle.
type Reason = "logout" | "authorization" | "account-change";
type Cleanup = (previousMember: string | undefined, reason: Reason) => void;
let generation = 0;
let member: string | undefined;
let controller = new AbortController();
const cleanups = new Set<Cleanup>();
export const privateGeneration = () => generation;
export const privateSignal = () => controller.signal;
export const privateMember = () => member;
export function assertPrivateGeneration(expected: number) {
  if (expected !== generation) throw new DOMException("Sessão anterior encerrada", "AbortError");
}
export function onPrivateReset(cleanup: Cleanup) {
  cleanups.add(cleanup);
  return () => { cleanups.delete(cleanup); };
}
export function resetPrivateSession(reason: Reason, nextMember?: string) {
  const previous = member;
  generation++;
  member = nextMember;
  controller.abort();
  controller = new AbortController();
  for (const cleanup of cleanups) cleanup(previous, reason);
}
export function bindPrivateMember(id: string) {
  if (member !== id) resetPrivateSession("account-change", id);
}

const logoutKey = "clube-session-logout";
function openLogoutChannel() {
  try { return typeof BroadcastChannel === "undefined" ? undefined : new BroadcastChannel(logoutKey); }
  catch { return undefined; }
}
const logoutChannel = typeof window === "undefined" ? undefined : openLogoutChannel();

export function announceLogout(account: string) {
  if (logoutChannel) {
    logoutChannel.postMessage(account);
    return;
  }
  try {
    localStorage.setItem(logoutKey, account);
    localStorage.removeItem(logoutKey);
  } catch { /* Clearing this tab remains possible when browser storage is unavailable. */ }
}

export function onRemoteLogout(handle: (account: string) => void) {
  const receive = (account: unknown) => { if (typeof account === "string" && account) handle(account); };
  const message = (event: MessageEvent<unknown>) => receive(event.data);
  const storage = (event: StorageEvent) => { if (event.key === logoutKey) receive(event.newValue); };
  logoutChannel?.addEventListener("message", message);
  window.addEventListener("storage", storage);
  return () => {
    logoutChannel?.removeEventListener("message", message);
    window.removeEventListener("storage", storage);
  };
}
