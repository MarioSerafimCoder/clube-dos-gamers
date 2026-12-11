import type { Env } from "./core";
import { eligibleEntries } from "./nominations";

const timezone = "America/Fortaleza";
function fortalezaParts(timestamp: number) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(timestamp));
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}
const shiftMonth = (month: string, offset: number) => {
  const [year, value] = month.split("-").map(Number);
  const next = new Date(Date.UTC(year, value - 1 + offset, 1));
  return next.toISOString().slice(0, 7);
};
const closesAtFortaleza = (month: string) => {
  const [year, value] = month.split("-").map(Number);
  return Math.floor(Date.UTC(year, value - 1, 2, 3) / 1000);
};
function randomIndex(size: number) {
  if (size < 1) throw new Error("Sorteio sem indicações");
  const range = 0x1_0000_0000;
  const limit = Math.floor(range / size) * size;
  const value = new Uint32Array(1);
  do crypto.getRandomValues(value); while (value[0] >= limit);
  return value[0] % size;
}

async function openNextPoll(env: Env["Bindings"], month: string, now: number, sameMonth: boolean) {
  const title = `Próximo jogo: ${month.slice(5)}/${month.slice(0, 4)}`;
  await env.DB.prepare(`INSERT OR IGNORE INTO polls(title,opens,closes,month)
    SELECT ?,?,?,? WHERE ?=0 OR NOT EXISTS(SELECT 1 FROM cycles WHERE month=?)`)
    .bind(title, now, closesAtFortaleza(month), month, +sameMonth, month).run();
}

export async function runMonthlyCycle(env: Env["Bindings"], scheduledTime: number) {
  const date = fortalezaParts(scheduledTime);
  const month = `${date.year}-${date.month}`;
  const now = Math.floor(scheduledTime / 1000);
  const beforeDrawDay = date.day === "01";
  const latestDue = beforeDrawDay ? shiftMonth(month, -1) : month;
  const next = beforeDrawDay ? month : shiftMonth(month, 1);

  const state = await env.DB.prepare(`WITH pending AS (
      SELECT id,month FROM polls
      WHERE month IS NOT NULL AND month<=? AND closes<=?
        AND drawn_at IS NULL AND winner IS NULL AND draw_state IS NULL
      ORDER BY month LIMIT 1
    )
    SELECT (SELECT id FROM pending) id,(SELECT month FROM pending) month,
      (NOT EXISTS(SELECT 1 FROM polls WHERE month=?) AND (?=0 OR NOT EXISTS(SELECT 1 FROM cycles WHERE month=?))) needsOpen`)
    .bind(latestDue, now, next, +beforeDrawDay, next)
    .first<{ id: number | null; month: string | null; needsOpen: number }>();
  if (!state) return;
  try {
    if (state.id !== null && state.month !== null) await closePoll(env, state.id, state.month, now);
  } finally {
    if (state.needsOpen) await openNextPoll(env, next, now, beforeDrawDay);
  }
}

async function closePoll(env: Env["Bindings"], poll: number, month: string, now: number) {
  const unresolved = "drawn_at IS NULL AND winner IS NULL AND draw_state IS NULL";
  const candidateList = "SELECT json_group_array(game) FROM candidates";
  const result = await env.DB.prepare(`${eligibleEntries}
    SELECT (${candidateList}) entries`).bind(poll).first<{ entries: string }>();
  const entries: number[] = JSON.parse(result?.entries ?? "[]");
  const winner = entries.length ? entries[randomIndex(entries.length)] : null;

  await env.DB.batch([
    env.DB.prepare(`UPDATE polls SET winner=(SELECT game FROM cycles WHERE month=?),
      finalists='[]',drawn_at=?,draw_state='preserved' WHERE id=? AND ${unresolved}
      AND EXISTS(SELECT 1 FROM cycles WHERE month=?)`).bind(month, now, poll, month),
    env.DB.prepare(`${eligibleEntries} UPDATE polls SET winner=?2,draw_entries=?3,drawn_at=?4,
      draw_state=CASE WHEN ?2 IS NULL THEN 'needs_admin' ELSE 'complete' END
      WHERE id=?1 AND month=?5 AND closes<=?4 AND ${unresolved}
        AND (${candidateList})=?3 AND NOT EXISTS(SELECT 1 FROM cycles WHERE month=?5)`)
      .bind(poll, winner, JSON.stringify(entries), now, month),
    env.DB.prepare(`INSERT INTO cycles(game,month)
      SELECT winner,month FROM polls WHERE id=? AND draw_state='complete' AND winner IS NOT NULL
      ON CONFLICT(month) DO NOTHING`).bind(poll),
  ]);
}
