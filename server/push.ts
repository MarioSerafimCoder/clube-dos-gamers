import { z } from "zod";
import { afterQuiet, pushDefaults, pushLabels, pushPreference, type PushCategory, type PushPreference } from "../shared/push";
import { body, fail, me, router, stmt, type C } from "./core";
import { allowedPushEndpoint, pushConfig, sendPush, validatePushKeys, type PushConfig, type PushSubscriptionRow } from "./web-push";

export const push = router();
type PrefRow = Omit<PushPreference, "categories"> & { categories: string | null };
const config = (c: C) => pushConfig(c.env.WEB_PUSH_PRIVATE_JWK, c.env.ORIGIN);
const applyPrefs = (row?: PrefRow | null): PushPreference => row?.categories
  ? { ...row, categories: (JSON.parse(row.categories) as PushCategory[]).filter((kind) => kind in pushLabels) } : pushDefaults;
const endpoint = z.string().max(2048).refine(allowedPushEndpoint);
const subscription = z.strictObject({
  endpoint, keys: z.strictObject({ p256dh: z.string().max(100), auth: z.string().max(30) }).refine(validatePushKeys),
});

push.get("/push", async (c) => {
  const settings = await stmt(c, "SELECT categories,quiet_start quietStart,quiet_end quietEnd,offset FROM push_preferences WHERE member=?", me(c)).first<PrefRow>();
  return c.json({ key: config(c)?.publicKey ?? null, preference: applyPrefs(settings) });
});
push.put("/push/preferences", async (c) => {
  const preferences = await body(c, pushPreference);
  await stmt(c, `INSERT INTO push_preferences(member,categories,quiet_start,quiet_end,offset) VALUES(?,?,?,?,?)
    ON CONFLICT(member) DO UPDATE SET categories=excluded.categories,quiet_start=excluded.quiet_start,
    quiet_end=excluded.quiet_end,offset=excluded.offset`,
    me(c), JSON.stringify([...new Set(preferences.categories)]), preferences.quietStart, preferences.quietEnd, preferences.offset).run();
  return c.json({ ok: true });
});
push.post("/push/subscriptions", async (c) => {
  if (!config(c)) fail(503, "Notificações do navegador indisponíveis");
  const { endpoint, keys } = await body(c, subscription);
  const [existing] = await c.env.DB.batch([
    stmt(c, `INSERT INTO push_subscriptions(member,endpoint,p256dh,auth)
      SELECT ?,?,?,? WHERE (SELECT count(*) FROM push_subscriptions WHERE member=?)<4
        OR EXISTS(SELECT 1 FROM push_subscriptions WHERE member=? AND endpoint=?)
      ON CONFLICT(endpoint) DO UPDATE SET member=excluded.member,p256dh=excluded.p256dh
      WHERE push_subscriptions.auth=excluded.auth RETURNING id`, me(c), endpoint, keys.p256dh, keys.auth, me(c), me(c), endpoint),
    stmt(c, `DELETE FROM push_deliveries WHERE subscription=(SELECT id FROM push_subscriptions WHERE endpoint=? AND member=?)
      AND notice IN (SELECT id FROM notices WHERE member<>?)`, endpoint, me(c), me(c)),
  ]);
  if (!existing.results.length) fail(409, "Limite de quatro dispositivos ou inscrição indisponível");
  return c.json({ ok: true });
});
push.post("/push/unsubscribe", async (c) => {
  const { endpoint: url } = await body(c, z.strictObject({ endpoint }));
  await stmt(c, "DELETE FROM push_subscriptions WHERE member=? AND endpoint=?", me(c), url).run();
  return c.json({ ok: true });
});

type Job = PushSubscriptionRow & PrefRow & {
  notice: number; subscription: number; attempts: number; created: number; kind: PushCategory; ref: string;
};
const validity: Record<PushCategory, number> = {
  polls: 2 * 86400, cycles: 3 * 86400, meetings: 2 * 86400,
  achievement: 7 * 86400,
  admin: 7 * 86400, mention: 3 * 86400, comment: 3 * 86400,
};
export async function deliverPush(c: C) {
  const settings = config(c);
  if (!settings) return;
  await deliverPushJobs(c.env.DB, settings);
}
export async function deliverScheduledPush(env: { DB: D1Database; WEB_PUSH_PRIVATE_JWK?: string; ORIGIN: string }) {
  const settings = pushConfig(env.WEB_PUSH_PRIVATE_JWK, env.ORIGIN);
  if (!settings) return;
  await deliverPushJobs(env.DB, settings);
}
async function deliverPushJobs(db: D1Database, settings: PushConfig) {
  const now = Math.floor(Date.now() / 1000);
  const prepare = (sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args);
  const { results } = await prepare(`UPDATE push_deliveries SET available=?1+45
    WHERE NOT EXISTS(SELECT 1 FROM paused_club_features WHERE feature='webPush')
    AND (notice,subscription) IN (
      SELECT notice,subscription FROM push_deliveries WHERE available<=?1 ORDER BY available LIMIT 4
    ) RETURNING notice,subscription`, now).all<{ notice: number; subscription: number }>();
  if (!results.length) return;
  const jobs = await db.batch<Job>([...results.map(({ notice, subscription }) => prepare(
    `SELECT n.id notice,d.subscription,d.attempts,n.kind,n.ref,n.created,s.endpoint,s.p256dh,s.auth,
      p.categories,p.quiet_start quietStart,p.quiet_end quietEnd,p.offset
      FROM push_deliveries d JOIN push_subscriptions s ON s.id=d.subscription
      JOIN notices n ON n.id=d.notice AND n.member=s.member JOIN members m ON m.id=s.member AND m.status='active'
      LEFT JOIN push_preferences p ON p.member=m.id WHERE d.notice=? AND d.subscription=?`,
      notice, subscription)),
    prepare("SELECT 1 paused FROM paused_club_features WHERE feature='webPush' LIMIT 1")]);
  if (jobs.pop()?.results.length) return;
  await Promise.all(jobs.map(async (job, index) => {
    const { notice, subscription } = results[index];
    const finish = () => prepare("DELETE FROM push_deliveries WHERE notice=? AND subscription=?", notice, subscription).run();
    const item = job.results[0];
    if (!item || !(item.kind in validity) || item.created + validity[item.kind] <= now || item.attempts >= 5) return finish();
    const preference = applyPrefs(item);
    if (!preference.categories.includes(item.kind)) return finish();
    const available = afterQuiet(now, preference);
    if (available > now) return prepare(`UPDATE push_deliveries SET available=? WHERE notice=? AND subscription=?`, Math.min(available, item.created + validity[item.kind]), notice, subscription).run();
    const [post, comment] = item.ref.split(":");
    const path = /^\d+$/.test(item.ref) && ['cycles', 'meetings'].includes(item.kind)
      ? `/#/${item.kind === 'cycles' ? 'ciclo' : 'encontro'}/${item.ref}`
      : ['comment', 'mention'].includes(item.kind) && /^\d+$/.test(post)
        ? `/#/?post=${post}${comment && /^\d+$/.test(comment) ? '&comment=' + comment : ''}`
        : item.kind === 'polls' ? '/#/jogos/votacoes' : '/#/notificacoes';
    const status = await sendPush(settings, item, JSON.stringify({
      title: "Clube dos Gamers", body: pushLabels[item.kind] + " · Você tem uma novidade no clube.",
      tag: "club-" + notice, path,
    })).catch((error) => { console.error("Push falhou", (error as Error).name); return 503; });
    if (status === 404 || status === 410) return prepare("DELETE FROM push_subscriptions WHERE id=? AND endpoint=? AND auth=?",
      subscription, item.endpoint, item.auth).run();
    if (status >= 200 && status < 300) return finish();
    return prepare("UPDATE push_deliveries SET attempts=attempts+1,available=? WHERE notice=? AND subscription=?",
      now + Math.min(3600, 60 * 2 ** item.attempts), notice, subscription).run();
  }));
}
