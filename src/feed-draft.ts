import { onPrivateReset, privateMember } from "./private-session.ts";

const prefix = "club-feed-draft:";
const key = (member: string) => prefix + member;
const retention = 7 * 86_400_000;

export function readFeedDraft(member: string): { text: string; operation?: string } {
  try {
    const raw = localStorage.getItem(key(member));
    if (raw === null) return { text: "" };
    let value;
    try { value = JSON.parse(raw); } catch { /* Older drafts were stored as plain text. */ }
    if (!value || value.version !== 1) {
      saveFeedDraft(member, raw);
      return { text: raw };
    }
    if (typeof value.text === "string" && typeof value.expires === "number" && value.expires > Date.now())
      return { text: value.text, operation: typeof value.operation === "string" ? value.operation : undefined };
    clearFeedDraft(member);
  } catch { /* Storage is optional. */ }
  return { text: "" };
}

export function saveFeedDraft(member: string, text: string, operation?: string) {
  try { localStorage.setItem(key(member), JSON.stringify({ version: 1, text, expires: Date.now() + retention, operation })); }
  catch { /* Storage is optional. */ }
}

export function clearFeedDraft(member: string) {
  try { localStorage.removeItem(key(member)); } catch { /* Storage is optional. */ }
}

onPrivateReset((previous, reason) => {
  try {
    if (reason === "logout" && previous) clearFeedDraft(previous);
    if (reason !== "account-change" || !privateMember()) return;
    const current = key(privateMember()!);
    for (const stored of Object.keys(localStorage)) {
      if (stored.startsWith(prefix) && stored !== current) localStorage.removeItem(stored);
    }
  } catch { /* Storage is optional. */ }
});
