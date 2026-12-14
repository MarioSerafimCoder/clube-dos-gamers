import { z } from "zod";
import { badgeCatalog, bezelLevel, playerLevels } from "../shared/progression";
import { featureList } from "../shared/features";
import { admin, body, me, router, stmt, type C } from "./core";
import { pushConfig } from "./web-push";

export const governance = router();
governance.get("/admin/diagnostics", async (c) => {
  admin(c);
  const [counts, progressionFailed] = await c.env.DB.batch([
  stmt(c, `SELECT
      (SELECT count(*) FROM progression_queue WHERE failed=0) progressionPending,
      (SELECT count(*) FROM progression_queue WHERE failed=1) progressionFailed,
      (SELECT count(*) FROM push_deliveries) pushPending,
      (SELECT count(*) FROM push_subscriptions) pushDevices,
      (SELECT coalesce(sum(bytes),0) FROM image_usage) imageBytes`),
    stmt(c, "SELECT member,attempts,updated FROM progression_queue WHERE failed=1 ORDER BY updated DESC LIMIT 20"),
  ]);
  const measured = counts.results[0];
  const migration = await stmt(c, "SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1").first<string>("name").catch(() => null);
  return c.json({ measured, progressionFailed: progressionFailed.results, migration,
    configured: { igdb: Boolean(c.env.IGDB_CLIENT_ID && c.env.IGDB_CLIENT_SECRET), push: Boolean(pushConfig(c.env.WEB_PUSH_PRIVATE_JWK, c.env.ORIGIN)) },
    unavailable: ["Worker CPU", "contas de requisições Cloudflare", "commit publicado", "disponibilidade ao vivo da IGDB"] });
});

export function readDisabledFeatures(raw?: string | null) {
  if (raw == null) return [];
  try {
    const values: unknown = JSON.parse(raw);
    return featureList.safeParse(Array.isArray(values) ? [...new Set(values.filter(value => value !== "characters"))] : values).data ?? ["social", "webPush"];
  } catch { return ["social", "webPush"]; }
}
export async function disabledFeatures(c: C) {
  return readDisabledFeatures(await stmt(c, "SELECT value FROM settings WHERE key='disabled_features'").first<string>("value"));
}

governance.get("/admin/social", async (c) => {
  admin(c);
  const [usage, flags] = await Promise.all([
    stmt(c, `SELECT
      (SELECT count(*) FROM members WHERE status='active') members,
      (SELECT count(*) FROM badges) badges,
      (SELECT count(*) FROM game_lists) lists,
      (SELECT count(*) FROM push_subscriptions) devices,
      (SELECT count(*) FROM push_deliveries) deliveries,
      (SELECT count(*) FROM memory_albums) albums,
      (SELECT coalesce(sum(bytes),0) FROM image_usage) imageBytes`).first(),
    disabledFeatures(c),
  ]);
  const { results: history } = await stmt(c, `SELECT member,detail,created FROM social_audit
    ORDER BY id DESC LIMIT 12`).all<{ member: string; detail: string; created: number }>();
  return c.json({
    usage, disabled: flags, history, badges: badgeCatalog, levels: playerLevels,
    rewards: { bezelLevel },
    availability: { igdb: Boolean(c.env.IGDB_CLIENT_ID && c.env.IGDB_CLIENT_SECRET),
      push: Boolean(pushConfig(c.env.WEB_PUSH_PRIVATE_JWK, c.env.ORIGIN)) },
  });
});

governance.put("/admin/feature-flags", async (c) => {
  admin(c);
  const { disabled } = await body(c, z.strictObject({ disabled: featureList }));
  const flags = [...new Set(disabled)].sort();
  const value = JSON.stringify(flags);
  await c.env.DB.batch([
    stmt(c, `INSERT INTO settings(key,value) VALUES('disabled_features',?)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE value<>excluded.value`, value),
    stmt(c, "INSERT INTO social_audit(member,detail) SELECT ?,? WHERE changes()=1", me(c), value),
    ...(flags.includes("webPush") ? [stmt(c, "DELETE FROM push_deliveries")] : []),
  ]);
  return c.json({ disabled: flags });
});
