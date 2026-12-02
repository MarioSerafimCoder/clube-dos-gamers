import { HTTPException } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";
import { ZodError } from "zod";
import { access, identity } from "./auth";
import { digest, fail, router, stmt } from "./core";
import { feed } from "./feed";
import { games } from "./games";
import { catalog } from "./catalog";
import { meetings } from "./meetings";
import { members } from "./members";
import { progression } from "./progression";
import { achievements } from "./achievements";
import { missions } from "./missions";
import { drainProgression } from "./progression-queue";
import { onboarding } from "./onboarding";
import { journal } from "./journal";
import { gameLists } from "./game-lists";
import { recommendations } from "./recommendations";
import { affinity } from "./affinity";
import { challenges } from "./challenges";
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
const app = router().basePath("/api");
app.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  c.header("X-Content-Type-Options", "nosniff");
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
      (recoveryRequest ? "recovery" : authPath ? "auth" : write ? "write" : "read"),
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
    maxSize: c.req.path === "/api/images" ? imageLimit : 98304,
    onError: (c) => c.json({ error: "Corpo muito grande" }, 413),
  })(c, next),
);
app.route("/", access);
app.use("*", async (c, next) => {
  const member = await identity(c);
  c.set("member", member);
  if (c.req.path !== "/api/me" && member.status !== "active")
    fail(403, "Acesso depende da aprovação");
  await next();
});
app.get("/me", async (c) => {
  const member = c.get("member");
  if (member.status !== "active") return c.json({ ...member, onboardingStep: null, disabled: [] });
  c.executionCtx.waitUntil(drainProgression(c));
  const preferences = await stmt(c, `SELECT
    (SELECT step FROM member_onboarding WHERE member=?1) onboardingStep,
    (SELECT data FROM appearance_preferences WHERE member=?1) appearance,
    (SELECT value FROM settings WHERE key='disabled_features') disabled,
    u.name,m.nickname,m.profile,m.avatar,m.cover,m.character
    FROM members m JOIN user u ON u.id=m.id WHERE m.id=?1`, member.id)
    .first<{ onboardingStep: number | null; appearance: string | null; disabled: string | null;
      name: string; nickname: string | null; profile: string; avatar: number | null; cover: number | null; character: string | null }>();
  return c.json({ ...member, onboardingStep: preferences?.onboardingStep ?? null,
    name: preferences?.name, nickname: preferences?.nickname, profile: preferences?.profile,
    avatar: preferences?.avatar, cover: preferences?.cover, character: preferences?.character,
    disabled: readDisabledFeatures(preferences?.disabled), appearance: readAppearance(preferences?.appearance) });
});
app.use("*", async (c, next) => {
  const path = c.req.path;
  const feature = apiFeature(path);
  const disabled = feature ? await disabledFeatures(c) : null;
  if (feature && disabled?.includes(feature)) fail(503, "Este recurso está pausado no clube");
  await next();

  const write = ["PUT", "POST"].includes(c.req.method);
  const progressionAction = path === "/api/me" || path === "/api/progression/sync" ||
    (write && /^\/api\/(profile\/character|cycles\/\d+\/(progress|rating)|polls\/\d+\/vote|catalog\/games\/\d+\/(state|rating|reviews)|meetings\/\d+\/contributions)$/.test(path));
  const maySendPush = Boolean(c.env.WEB_PUSH_PRIVATE_JWK && (write || path === "/api/notifications"));
  if (!c.res.ok || (!progressionAction && !maySendPush)) return;
  c.executionCtx.waitUntil((async () => {
    const flags = disabled ?? await disabledFeatures(c);
    if (progressionAction && !flags.includes("journey")) await drainProgression(c);
    if (maySendPush && !flags.includes("webPush")) await deliverPush(c);
  })().catch((error) => console.error("Falha em atualização do clube", error.name)));
});
for (const module of [feed, games, catalog, meetings, members, media, progression, achievements, missions, onboarding, journal, gameLists, recommendations, affinity, challenges, push, retrospective, memories, calendar, appearance, governance, social])
  app.route("/", module);
app.notFound((c) => c.json({ error: "Rota ausente" }, 404));
app.onError((err, c) => {
  c.header("Cache-Control", "private, no-store");
  if (err instanceof HTTPException)
    return c.json({ error: err.message }, err.status);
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
  fetch: app.fetch,
  async scheduled(
    event: ScheduledController,
    env: import("./core").Env["Bindings"],
  ) {
    const tasks = await Promise.allSettled([
      env.DB.batch([
        purge,
        "DELETE FROM invites WHERE expires<=unixepoch()",
        "DELETE FROM limits WHERE bucket < unixepoch()/60-2",
      ].map((sql) => env.DB.prepare(sql))),
      runMonthlyCycle(env, event.scheduledTime),
      deliverScheduledPush(env),
    ]);
    const failures = tasks.flatMap((task) => task.status === "rejected" ? [task.reason] : []);
    if (failures.length) throw new AggregateError(failures, "Falha em tarefas agendadas do clube");
  },
};
