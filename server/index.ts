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
import { progression, reconcileBadges } from "./progression";
import { missions, reconcileMissions } from "./missions";
import { onboarding } from "./onboarding";
import { journal } from "./journal";
import { gameLists } from "./game-lists";
import { recommendations } from "./recommendations";
import { affinity } from "./affinity";
import { challenges } from "./challenges";
import { deliverPush, push } from "./push";
import { retrospective } from "./retrospective";
import { memories } from "./memories";
import { calendar } from "./calendar";
import { appearance } from "./appearance";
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
  const onboardingStep = member.status === "active"
    ? await stmt(c, "SELECT step FROM member_onboarding WHERE member=?", member.id).first<number>("step")
    : null;
  return c.json({ ...member, onboardingStep });
});
app.use("*", async (c, next) => {
  await next();
  if (!c.res.ok) return;
  const path = c.req.path;
  const write = ["PUT", "POST"].includes(c.req.method);
  if ((write || path === "/api/notifications") && c.env.WEB_PUSH_PRIVATE_JWK)
    c.executionCtx.waitUntil(deliverPush(c).catch((error) => console.error("Fila Push falhou", error.name)));
  if (!write) return;
  if (!/^\/api\/(profile\/character|cycles\/\d+\/(progress|rating)|polls\/\d+\/vote|catalog\/games\/\d+\/(state|rating|reviews)|meetings\/\d+\/contributions)$/.test(path)) return;
  c.executionCtx.waitUntil(
    Promise.all([reconcileBadges(c), reconcileMissions(c)]).then(() => deliverPush(c)).catch(() => {
      console.error("Falha ao atualizar a progressão");
    }),
  );
});
for (const module of [feed, games, catalog, meetings, members, media, progression, missions, onboarding, journal, gameLists, recommendations, affinity, challenges, push, retrospective, memories, calendar, appearance])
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
    _event: ScheduledController,
    env: import("./core").Env["Bindings"],
  ) {
    await env.DB.batch(
      [
        purge,
        "DELETE FROM invites WHERE expires<=unixepoch()",
        "DELETE FROM limits WHERE bucket < unixepoch()/60-2",
      ].map((sql) => env.DB.prepare(sql)),
    );
  },
};
