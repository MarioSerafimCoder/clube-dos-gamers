import { badgeCatalog, type EarnedBadge } from "../shared/progression";
import { router, stmt } from "./core";

export const achievements = router();

achievements.get("/members/:id/achievements", async (c) => {
  const { results } = await stmt(c, `SELECT b.code,b.earned,b.xp,
    EXISTS(SELECT 1 FROM featured_badges f WHERE f.member=b.member AND f.code=b.code) pinned
    FROM badges b JOIN members m ON m.id=b.member
    WHERE m.status='active' AND b.member=? AND b.xp>0
    ORDER BY pinned DESC,b.earned DESC,b.code`, c.req.param("id"))
    .all<{ code: string; earned: number; xp: number; pinned: number }>();
  const catalog = new Map(badgeCatalog.map((badge) => [badge.code, badge]));
  const items: EarnedBadge[] = results.flatMap((row) => {
    const badge = catalog.get(row.code);
    if (!badge) return [];
    const { metric: _metric, secret: _secret, ...details } = badge;
    return [{ ...details, earned: row.earned, xp: row.xp, pinned: Boolean(row.pinned) }];
  });
  return c.json(items);
});
