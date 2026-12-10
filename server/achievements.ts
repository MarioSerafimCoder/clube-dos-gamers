import { badgeCatalog, type EarnedBadge } from "../shared/progression";
import { router, stmt, type C } from "./core";

export const achievements = router();

export type EarnedBadgeRow = { code: string; earned: number; xp: number; pinned: number };
const earnedBadgeCatalog = new Map(badgeCatalog.map((badge) => [badge.code, badge]));

export function earnedBadgeQuery(c: C, memberId: string) {
  return stmt(c, `SELECT b.code,b.earned,b.xp,
    EXISTS(SELECT 1 FROM featured_badges f WHERE f.member=b.member AND f.code=b.code) pinned
    FROM badges b JOIN members m ON m.id=b.member
    WHERE m.status='active' AND b.member=? AND b.xp>0
    ORDER BY pinned DESC,b.earned DESC,b.code`, memberId);
}

export function earnedBadges(rows: EarnedBadgeRow[]) {
  return rows.flatMap((row): EarnedBadge[] => {
    const badge = earnedBadgeCatalog.get(row.code);
    if (!badge) return [];
    const { metric: _metric, secret: _secret, ...details } = badge;
    return [{ ...details, earned: row.earned, xp: row.xp, pinned: Boolean(row.pinned) }];
  });
}

achievements.get("/members/:id/achievements", async (c) => {
  const { results } = await earnedBadgeQuery(c, c.req.param("id")).all<EarnedBadgeRow>();
  return c.json(earnedBadges(results));
});
