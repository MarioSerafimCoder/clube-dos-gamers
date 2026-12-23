import { readLobbyQuota, verifyLobbyQuota } from "./lobby-quota";
import { HTTPException } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";
import { ZodError } from "zod";
import { access, identity } from "./auth";
import { digest, fail, isMeetingSync, lobbySyncVerified, router, stmt } from "./core";
import { feed } from "./feed";
import { games } from "./games";
import { collection } from "./collection";
import { collectibles } from "./collectibles";
import { catalog } from "./catalog";
import { meetings } from "./meetings";
import { nominations } from "./nominations";
import { scores, expireScores } from "./scores";
import { lifecycle } from "./lifecycle";
import { members } from "./members";
import { progression } from "./progression";
import { achievements } from "./achievements";
import { drainProgression } from "./progression-queue";
import { onboarding } from "./onboarding";
import { gameLists } from "./game-lists";
import { recommendations } from "./recommendations";
import { deliverPush, deliverScheduledPush, push } from "./push";
import { runMonthlyCycle } from "./monthly-cycle";
import { retrospective } from "./retrospective";
import { memories } from "./memories";
import { calendar } from "./calendar";
import { appearance, readAppearance } from "./appearance";
import { disabledFeatures, governance, readDisabledFeatures } from "./governance";
import { social } from "./social";
import { apiFeature } from "../shared/features";
import { imageLimit, media, purge } from "./images";
import { manual } from "./manual";
const app = router().basePath("/api");
app.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Robots-Tag", "noindex, nofollow, noarchive");
  const sync = isMeetingSync(c.req.path);
  if (sync && !c.env.LOBBY_QUOTA_API_TOKEN && !lobbySyncVerified(c.env))
    return c.json({ error: "Sincronização automática indisponível.", code: "lobby_sync_unverified" }, 503);
  const write = !["GET", "HEAD"].includes(c.req.method);
  if (write && c.req.header("Origin") !== c.env.ORIGIN)
    fail(403, "Origem inválida");
  const authPath = /^\/api\/(register|google|auth\/)/.test(c.req.path);
  const recoveryRequest = c.req.path === "/api/auth/request-password-reset";
  const limit = recoveryRequest ? 5 : authPath ? 30 : write ? 80 : 240;
  const bucket = Math.floor(Date.now() / 60000);
  const key = await digest(
    c.env.BETTER_AUTH_SECRET +
      ":" +
      (c.req.header("CF-Connecting-IP") ?? "local") +
      ":" +
      (recoveryRequest ? "recovery" : authPath ? "auth" : write ? "write" : sync ? "meeting-sync" : "read"),
  );
  if (!authPath && !write && c.env.READ_LIMITER) {
    const { success } = await c.env.READ_LIMITER.limit({ key });
    if (!success) fail(429, "Tente novamente em um minuto");
    return next();
  }
  const result = await stmt(
    c,
    `INSERT INTO limits VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN bucket=excluded.bucket THEN hits+1 ELSE 1 END,bucket=excluded.bucket WHERE bucket<>excluded.bucket OR hits<? RETURNING hits`,
    key,
    bucket,
    limit,
  ).first();
  if (!result) fail(429, "Tente novamente em um minuto");
  if (Math.random() < 0.01)
    await stmt(c, "DELETE FROM limits WHERE bucket<?", bucket - 2).run();
  await next();
});
app.use(
  "*",
  (c, next) => bodyLimit({
    maxSize: c.req.path === "/api/images" || c.req.path === "/api/admin/manual/media" ? imageLimit :
      c.req.path === "/api/collectibles/redeem" ? 256 : 98304,
    onError: (c) => c.json({ error: "Corpo muito grande" }, 413),
  })(c, next),
);
app.route("/", access);
app.use("*", async (c, next) => {
  const member = await identity(c);
  c.set("member", member);
  if (c.req.path !== "/api/me" && member.status !== "active")
    fail(403, "Acesso depende da aprovação");
  if (isMeetingSync(c.req.path) && !((await readLobbyQuota(c.env)) ?? lobbySyncVerified(c.env)))
    return c.json({ error: "Sincronização automática indisponível.", code: "lobby_sync_unverified" }, 503);
  await next();
});
app.get("/me", async (c) => {
  const member = c.get("member");
  if (member.status !== "active") return c.json({ ...member, email: c.get("preferences").email, onboardingStep: null, disabled: [] });
  const preferences = c.get("preferences");
  const disabled = readDisabledFeatures(typeof preferences?.disabled === "string" ? preferences.disabled : null);
  let xp: number | undefined;
  if (!disabled.includes("journey")) {
    c.executionCtx.waitUntil(drainProgression(c));
    if (preferences.visitedToday) xp = Number(preferences.xp);
    else {
      const [, total] = await c.env.DB.batch<{ xp: number }>([
        stmt(c, `INSERT INTO xp_award(member,kind,ref) VALUES(?,'visit',date('now','-3 hours'))`, member.id),
        stmt(c, "SELECT xp FROM xp_totals WHERE member=?", member.id),
      ]);
      xp = total.results[0]?.xp;
    }
  }
  return c.json({ ...member, xp, onboardingStep: preferences?.onboardingStep ?? null,
    name: preferences?.name, nickname: preferences?.nickname, profile: preferences?.profile,
    avatar: preferences?.avatar, cover: preferences?.cover,
    disabled, appearance: readAppearance(typeof preferences?.appearance === "string" ? preferences.appearance : null) });
});
app.use("*", async (c, next) => {
  const path = c.req.path;
  const feature = apiFeature(path, c.req.method);
  const disabled = feature ? await disabledFeatures(c) : null;
  if (feature && disabled?.includes(feature)) fail(503, "Este recurso está pausado no clube");
  await next();

  if (/^\/api\/(?:admin\/)?(?:collectibles|manual)(?:\/|$)/.test(path)) return;
  const write = ["PUT", "POST", "PATCH"].includes(c.req.method);
  const progressionAction = write && /^\/api\/(cycles\/\d+\/(progress|rating)|polls\/\d+\/vote|catalog\/games\/\d+\/(state|rating|reviews)|admin\/contributions\/\d+\/validate)$/.test(path);
  const maySendPush = Boolean(c.env.WEB_PUSH_PRIVATE_JWK && (write || path === "/api/notifications"));
  if (!c.res.ok || (!progressionAction && !maySendPush)) return;
  c.executionCtx.waitUntil((async () => {
    const flags = disabled ?? await disabledFeatures(c);
    if (progressionAction && !flags.includes("journey")) await drainProgression(c);
    if (maySendPush && !flags.includes("webPush")) await deliverPush(c);
  })().catch((error) => console.error("Falha em atualização do clube", error.name)));
});
for (const module of [feed, games, catalog, collection, collectibles, meetings, members, nominations, lifecycle, scores, media, manual, progression, achievements, onboarding, gameLists, recommendations, push, retrospective, memories, calendar, appearance, governance, social])
  app.route("/", module);
app.notFound((c) => c.json({ error: "Rota ausente" }, 404));
app.onError((err, c) => {
  c.header("Cache-Control", "private, no-store");
  if (err instanceof HTTPException)
    return c.json({ error: err.message,
      ...(err.status === 403 && err.message === "Acesso depende da aprovação" ? { code: "member_inactive" } : {}),
      ...(err.status === 403 && err.message === "Integrante ausente" ? { code: "member_missing" } : {}),
      ...(err.status === 429 && err.message.startsWith("Limite diário de cartas") ? { code: "collectibles_daily_quota_reached" } : {}),
    }, err.status);
  if (err instanceof ZodError)
    return c.json(
      {
        error: "Dados inválidos",
        fields: err.issues.map((i) => i.path.join(".")),
      },
      400,
    );
  if (/constraint|image quota/i.test(err.message))
    return c.json({ error: "Registro em conflito ou cota alcançada" }, 409);
  console.error("Erro interno", err.name, c.req.method, c.req.routePath);
  return c.json({ error: "Erro interno" }, 500);
});
export default {
  async fetch(request: Request, env: import("./core").Env["Bindings"], ctx: ExecutionContext) {
    const url = new URL(request.url);
    const headers = { "X-Robots-Tag": "noindex, nofollow, noarchive", "Cache-Control": "private, no-store" };
    if (url.origin !== env.ORIGIN) return new Response("Origem indisponível", { status: 404, headers });
    if (url.pathname.startsWith("/assets/collectibles/"))
      return new Response("Arte indisponível", { status: 404, headers });
    if (["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname))
      return new Response("Aplicativo privado, sem sitemap", { status: 410, headers });
    const result = await app.fetch(request, env, ctx);
    const response = new Response(result.body, result);
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    return response;
  },
  async scheduled(
    event: ScheduledController,
    env: import("./core").Env["Bindings"],
  ) {
    const tasks = await Promise.allSettled([
      env.DB.batch([
        purge,
        "DELETE FROM limits WHERE bucket < unixepoch()/60-2",
      ].map((sql) => env.DB.prepare(sql))),
      verifyLobbyQuota(env, event.scheduledTime),
      expireScores(env.DB),
      runMonthlyCycle(env, event.scheduledTime),
      deliverScheduledPush(env),
    ]);
    const failures = tasks.flatMap((task) => task.status === "rejected" ? [task.reason] : []);
    if (failures.length) throw new AggregateError(failures, "Falha em tarefas agendadas do clube");
  },
};
