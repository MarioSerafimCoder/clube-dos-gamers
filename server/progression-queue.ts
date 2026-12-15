import { me, stmt, type C } from "./core";
import { reconcileBadges } from "./progression-facts";

type Job = { revision: number; attempts: number };

export async function drainProgression(c: C) {
  const now = Math.floor(Date.now() / 1000);
  const lease = now + 90;
  const job = await stmt(c, `UPDATE progression_queue SET locked_until=?2
    WHERE member=?1 AND failed=0 AND available<=?3 AND locked_until<=?3
      AND EXISTS(SELECT 1 FROM members WHERE id=?1 AND status='active')
      AND NOT EXISTS(SELECT 1 FROM paused_club_features WHERE feature='journey')
    RETURNING revision,attempts`, me(c), lease, now).first<Job>();
  if (!job) return [];
  try {
    const unlocked = await reconcileBadges(c, lease);
    // A newer event may have arrived during reconciliation. Keep its work queued.
    await c.env.DB.batch([
      stmt(c, `DELETE FROM progression_queue WHERE member=? AND revision=? AND locked_until=?
        AND NOT EXISTS(SELECT 1 FROM paused_club_features WHERE feature='journey')`, me(c), job.revision, lease),
      stmt(c, `UPDATE progression_queue SET locked_until=0 WHERE member=? AND locked_until=?`, me(c), lease),
    ]);
    return unlocked;
  } catch (error) {
    const attempts = job.attempts + 1;
    await c.env.DB.batch([
      stmt(c, `UPDATE progression_queue SET attempts=?,available=?,locked_until=0,failed=?,updated=unixepoch()
        WHERE member=? AND revision=? AND locked_until=?`, attempts,
        now + Math.min(3600, 30 * 2 ** attempts), Number(attempts >= 5), me(c), job.revision, lease),
      stmt(c, `UPDATE progression_queue SET locked_until=0 WHERE member=? AND locked_until=?`, me(c), lease),
    ]);
    console.error(JSON.stringify({ event: "progression_reconcile_failed", attempts, kind: (error as Error).name }));
    return [];
  }
}
