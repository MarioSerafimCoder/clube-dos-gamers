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
