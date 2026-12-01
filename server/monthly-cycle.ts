import type { Env } from "./core";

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
const monthAfter = (month: string) => {
  const [year, value] = month.split("-").map(Number);
  const next = new Date(Date.UTC(year, value, 1));
  return next.toISOString().slice(0, 7);
};
const monthStartAtFortaleza = (month: string) => {
  const [year, value] = month.split("-").map(Number);
  return Math.floor(Date.UTC(year, value - 1, 2, 3) / 1000);
};
function randomIndex(size: number) {
  if (size < 1) throw new Error("Sorteio sem finalistas");
  const range = 0x1_0000_0000;
  const limit = Math.floor(range / size) * size;
  const value = new Uint32Array(1);
  do crypto.getRandomValues(value); while (value[0] >= limit);
  return value[0] % size;
}

async function openNextPoll(env: Env["Bindings"], month: string, now: number) {
  const title = `Próximo jogo: ${month.slice(5)}/${month.slice(0, 4)}`;
  await env.DB.prepare(`INSERT OR IGNORE INTO polls(title,opens,closes,month)
    VALUES(?,?,?,?)`)
    .bind(title, now, monthStartAtFortaleza(month), month).run();
}

export async function runMonthlyCycle(env: Env["Bindings"], scheduledTime: number) {
  const date = fortalezaParts(scheduledTime);
  if (date.day !== "02") return;
  const month = `${date.year}-${date.month}`;
  const now = Math.floor(scheduledTime / 1000);

  // The club already chose Chrono Trigger for December 2026. January is the next draw.
  if (month === "2026-12") {
    await openNextPoll(env, "2027-01", now);
    return;
  }

  const poll = await env.DB.prepare(`SELECT id,month,winner,drawn_at drawnAt
    FROM polls WHERE month=? AND closes<=? LIMIT 1`).bind(month, now)
    .first<{ id: number; month: string; winner: number | null; drawnAt: number | null }>();

  if (poll && poll.drawnAt === null && poll.winner === null) {
    const existing = await env.DB.prepare("SELECT game FROM cycles WHERE month=?").bind(month)
      .first<{ game: number }>();
    if (existing) {
      await env.DB.prepare(`UPDATE polls SET winner=?,finalists='[]',drawn_at=?,draw_state='preserved'
        WHERE id=? AND drawn_at IS NULL AND winner IS NULL`).bind(existing.game, now, poll.id).run();
    } else {
      const nominations = await env.DB.prepare(`SELECT n.game,count(v.member) total
        FROM nominations n LEFT JOIN votes v ON v.poll=n.poll AND v.nomination=n.id
        WHERE n.poll=? GROUP BY n.id ORDER BY total DESC,n.id ASC`).bind(poll.id)
        .all<{ game: number; total: number }>();
      const hasVotes = nominations.results.some((item) => item.total > 0);
      let finalists = nominations.results;
      if (hasVotes && finalists.length > 3) {
        const cutoff = finalists[2].total;
        finalists = finalists.filter((item) => item.total >= cutoff);
      }
      if (!finalists.length) {
        await env.DB.prepare(`UPDATE polls SET finalists='[]',draw_state='needs_admin'
          WHERE id=? AND drawn_at IS NULL AND winner IS NULL`).bind(poll.id).run();
      } else {
        const games = finalists.map((item) => item.game);
        const winner = games[randomIndex(games.length)];
        await env.DB.batch([
          env.DB.prepare(`UPDATE polls SET finalists=?,winner=?,drawn_at=?,draw_state='complete'
            WHERE id=? AND month=? AND closes<=? AND drawn_at IS NULL AND winner IS NULL
              AND NOT EXISTS(SELECT 1 FROM cycles WHERE month=?)`)
            .bind(JSON.stringify(games), winner, now, poll.id, month, now, month),
          env.DB.prepare(`INSERT INTO cycles(game,month)
            SELECT winner,month FROM polls WHERE id=? AND draw_state='complete' AND winner=? AND drawn_at=?
              AND NOT EXISTS(SELECT 1 FROM cycles WHERE month=polls.month)
            ON CONFLICT(month) DO NOTHING`).bind(poll.id, winner, now),
        ]);
      }
    }
  }

  await openNextPoll(env, monthAfter(month), now);
}
