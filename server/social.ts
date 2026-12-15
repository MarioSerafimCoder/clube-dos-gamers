import { z } from "zod";
import { bezelLevel, badgeCatalog, playerLevel, playerLevels } from "../shared/progression";
import { activityKinds, socialActivityPreference } from "../shared/social";
import { playerXp } from "./progression";
import { body, fail, me, router, stmt } from "./core";

export const social = router();
const pending = z.object({
  id: z.number(), member: z.string(), kind: z.string(), ref: z.string(), title: z.string(),
  details: z.string(), xp: z.number(), created: z.number(),
});

social.get("/celebrations", async (c) => {
  const member = me(c), level = playerLevel(await playerXp(c));
  const saved = await stmt(c, "SELECT level FROM celebration_levels WHERE member=?", member).first<{ level: number }>();
  if (!saved) {
    await stmt(c, "INSERT INTO celebration_levels(member,level) VALUES(?,?) ON CONFLICT(member) DO NOTHING", member, level.level).run();
  } else if (saved.level < level.level) {
    const newLevels = playerLevels.filter((item) => item.level > saved.level && (item.level === level.level || item.level === bezelLevel && item.level <= level.level));
    const updates = newLevels.flatMap((item) => {
      const award = item.level === bezelLevel;
      const items = [stmt(c, `INSERT INTO celebration_events(member,kind,ref,title,details,xp)
        SELECT ?,'level',?,?,?,0 WHERE NOT EXISTS(SELECT 1 FROM paused_club_features WHERE feature='journey')
        ON CONFLICT(member,kind,ref) DO NOTHING`, member, String(item.level),
        `Nível ${item.level} · ${item.title}`, "Novo nível alcançado")];
      if (award) items.push(stmt(c, `INSERT INTO celebration_events(member,kind,ref,title,details,xp)
        SELECT ?,'cosmetic',?,?,?,0 WHERE NOT EXISTS(SELECT 1 FROM paused_club_features WHERE feature='journey')
        ON CONFLICT(member,kind,ref) DO NOTHING`, member, String(item.level),
        "Moldura desbloqueada", "Moldura disponível no perfil"));
      items.push(stmt(c, `INSERT INTO posts(author,body,activity_kind,activity_ref,activity_title)
        SELECT ?,?,'level',? ,? WHERE EXISTS(SELECT 1 FROM social_activity_preferences WHERE member=? AND kind='level' AND enabled=1)
        AND NOT EXISTS(SELECT 1 FROM paused_club_features WHERE feature='journey')
        ON CONFLICT DO NOTHING`, member, `Alcançou o nível ${item.level} · ${item.title}.`, `level:${item.level}`, item.title, member));
      return items;
    });
    updates.push(stmt(c, `INSERT INTO celebration_levels(member,level,updated)
      SELECT ?,?,unixepoch() WHERE NOT EXISTS(SELECT 1 FROM paused_club_features WHERE feature='journey')
      ON CONFLICT(member) DO UPDATE SET level=max(celebration_levels.level,excluded.level),updated=unixepoch()`, member, level.level));
    await c.env.DB.batch(updates);
  }
  const { results } = await stmt(c, `SELECT id,member,kind,ref,title,details,xp,created FROM celebration_events
    WHERE member=? AND kind NOT IN ('mission','challenge') AND NOT (kind='cosmetic' AND ref='5') AND acknowledged=0 ORDER BY id LIMIT 30`, member).all();
  return c.json((results as Array<z.infer<typeof pending>>).map((item) => {
    const badge = item.kind === "achievement" ? badgeCatalog.find((candidate) => candidate.code === item.ref) : undefined;
    return { ...item, rarity: badge?.rarity ?? null, description: badge?.description ?? item.details,
      destination: `#/perfil/${member}/jornada` };
  }));
});

social.put("/celebrations/:id/claim", async (c) => {
  const key = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(c.req.param("id"));
  const { client } = await body(c, z.strictObject({ client: z.string().uuid() }));
  const result = await stmt(c, `UPDATE celebration_events SET claimant=?,claim_until=unixepoch()+60
    WHERE id=? AND member=? AND acknowledged=0 AND (claim_until<unixepoch() OR claimant=?) RETURNING id`,
    client, key, me(c), client).first();
  return c.json({ claimed: Boolean(result) });
});

social.put("/celebrations/:id/ack", async (c) => {
  const key = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).parse(c.req.param("id"));
  const { client } = await body(c, z.strictObject({ client: z.string().uuid() }));
  const result = await stmt(c, `UPDATE celebration_events SET acknowledged=1,claimant=NULL,claim_until=0
    WHERE id=? AND member=? AND (claimant=? OR acknowledged=1) RETURNING id`, key, me(c), client).first();
  if (!result) fail(409, "Celebração reservada em outra sessão");
  return c.json({ acknowledged: true });
});

social.get("/activity/preferences", async (c) => {
  const { results } = await stmt(c, "SELECT kind,enabled FROM social_activity_preferences WHERE member=? AND kind NOT IN ('mission','challenge') ORDER BY kind", me(c)).all<{ kind: typeof activityKinds[number]; enabled: number }>();
  return c.json(results.map((item) => ({ kind: item.kind, enabled: Boolean(item.enabled) })));
});

social.put("/activity/preferences", async (c) => {
  const { kind, enabled } = await body(c, socialActivityPreference);
  const saved = await stmt(c, `INSERT INTO social_activity_preferences(member,kind,enabled)
    SELECT ?1,?2,?3 WHERE ?3=0 OR NOT EXISTS(SELECT 1 FROM paused_club_features WHERE feature='social')
    ON CONFLICT(member,kind) DO UPDATE SET enabled=excluded.enabled,updated=unixepoch()
    RETURNING enabled`, me(c), kind, +enabled).first();
  if (!saved) fail(503, "Compartilhamento social pausado.");
  return c.json({ kind, enabled });
});


social.post("/recommendations/share", async (c) => {
  const input = await body(c, z.strictObject({ provider: z.enum(["club", "igdb"]), game: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }));
  const game = input.provider === "igdb"
    ? await stmt(c, `SELECT g.id,g.title FROM game_sources s JOIN games g ON g.id=s.game WHERE s.provider='igdb' AND s.external_id=?`, input.game).first<{ id: number; title: string }>()
    : await stmt(c, "SELECT id,title FROM games WHERE id=?", input.game).first<{ id: number; title: string }>();
  if (!game) fail(404, "Jogo indisponível");
  const member = me(c), ref = `recommendation:${input.provider}:${input.game}:${crypto.randomUUID()}`;
  const result = await stmt(c, `INSERT INTO posts(author,body,game,game_provider,external_game_id,activity_kind,activity_ref,activity_title)
    VALUES(?,?,?, ?,?,?,?,?) RETURNING id`, member, `Recomendou ${game.title} para o clube.`, game.id,
    input.provider === "igdb" ? "igdb" : null, input.provider === "igdb" ? input.game : null,
    "recommendation", ref, game.title).first();
  if (!result) fail(503, "Compartilhamento social pausado.");
  return c.json(result, 201);
});
