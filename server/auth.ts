import { betterAuth } from "better-auth";
import { z } from "zod";
import { body, fail, freeAttestation, isMeetingSync, router, stmt, type C } from "./core";
import type { Member } from "../shared/contracts";
const google = (c: C) =>
  Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET);
const recoveryConfigured = (c: C) => Boolean(c.env.RESEND_API_KEY && c.env.RECOVERY_FROM);
export function recoveryDiagnostic(c: C) {
  const { RECOVERY_FREE_VERIFIED_AT: checked, RECOVERY_FREE_VERIFIED_UNTIL: until,
    RECOVERY_DAILY_BUDGET: daily, RECOVERY_PERIOD_BUDGET: period } = c.env;
  if (!recoveryConfigured(c)) return "recovery_bindings_missing";
  if (!freeAttestation(until, checked)) return "recovery_free_quota_unverified";
  if (!Number.isInteger(Number(daily)) || Number(daily) < 1 || Number(daily) > 70 ||
      !Number.isInteger(Number(period)) || Number(period) < 1 || Number(period) > 2100)
    return "recovery_budget_unverified";
}
const recovery = (c: C) => recoveryDiagnostic(c) === undefined;
async function reserveRecovery(c: C) {
  if (!recovery(c)) return false;
  // Reserve both rolling budgets before the network call.
  const row = await stmt(c, `INSERT INTO settings(key,value) VALUES('recovery_email_budget',json_array(unixepoch()))
    ON CONFLICT(key) DO UPDATE SET value=(
      SELECT json_group_array(value) FROM (
        SELECT CAST(value AS INTEGER) value FROM json_each(settings.value) WHERE value>unixepoch()-2678400
        UNION ALL SELECT unixepoch()
      ))
    WHERE json_valid(settings.value) AND json_type(settings.value)='array'
    AND NOT EXISTS(SELECT 1 FROM json_each(settings.value) WHERE type<>'integer' OR value>unixepoch())
    AND (SELECT count(*) FROM json_each(settings.value) WHERE value>unixepoch()-86400)<?
    AND (SELECT count(*) FROM json_each(settings.value) WHERE value>unixepoch()-2678400)<? RETURNING 1`,
    Number(c.env.RECOVERY_DAILY_BUDGET), Number(c.env.RECOVERY_PERIOD_BUDGET)).first();
  return Boolean(row);
}
function auth(c: C, readOnly = false) {
  return betterAuth({
    database: c.env.DB,
    // Migrations and the local authentication suite validate the schema before release.
    advanced: { database: { validateSchema: false } },
    baseURL: c.env.ORIGIN,
    secret: c.env.BETTER_AUTH_SECRET,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 900,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: recoveryConfigured(c) ? async ({ user, token }) => {
        if (!await reserveRecovery(c)) return;
        const link = c.env.ORIGIN + "/#/redefinir/" + encodeURIComponent(token);
        const sent = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + c.env.RESEND_API_KEY },
          body: JSON.stringify({
            from: c.env.RECOVERY_FROM,
            to: [user.email],
            subject: "Redefinição de senha do Clube dos Gamers",
            text: "Abra este link em até 15 minutos para escolher uma senha. Se você não solicitou a troca, ignore esta mensagem.\n\n" + link,
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (!sent.ok) console.warn("Recuperação: provedor recusou o envio", sent.status);
      } : undefined,
      onPasswordReset: async () => { console.info("Recuperação: senha redefinida"); },
    },
    socialProviders: google(c)
      ? {
          google: {
            clientId: c.env.GOOGLE_CLIENT_ID!,
            clientSecret: c.env.GOOGLE_CLIENT_SECRET!,
            disableImplicitSignUp: true,
          },
        }
      : {},
    account: {
      accountLinking: {
        enabled: true,
        requireLocalEmailVerified: false,
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 14, deferSessionRefresh: readOnly },
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            if (ctx?.path?.startsWith("/callback") && !user.emailVerified)
              throw Error("E-mail Google sem verificação");
          },
        },
      },
    },
    verification: { storeIdentifier: { default: "plain", overrides: { "reset-password": "hashed" } } },
    telemetry: { enabled: false },
  });
}
export const access = router();
access.get("/providers", (c) => c.json({
  google: google(c),
  recovery: recovery(c),
  emailSignup: c.env.ALLOW_PASSWORD_SIGNUP === "true",
}));
access.post("/auth/request-password-reset", async (c) => {
  const { email } = await body(c, z.object({ email: z.email().toLowerCase() }));
  if (!recovery(c)) return c.json({ status: true });
  c.executionCtx.waitUntil((async () => {
    const member = await stmt(c, `SELECT 1 FROM user u JOIN members m ON m.id=u.id
      JOIN account a ON a.userId=u.id AND a.providerId='credential' AND a.password IS NOT NULL
      WHERE u.email=? AND m.status='active'`, email).first();
    if (member) await auth(c).api.requestPasswordReset({ body: { email }, headers: c.req.raw.headers });
  })().catch(() => console.warn("Recuperação: solicitação não processada")));
  return c.json({ status: true });
});
access.post("/auth/reset-password", async (c) => {
  if (!recoveryConfigured(c)) fail(503, "Recuperação automática indisponível");
  const input = await body(c, z.object({
    token: z.string().regex(/^[A-Za-z0-9]{24}$/),
    newPassword: z.string().min(12).max(128),
  }));
  return auth(c).api.resetPassword({ body: input, headers: c.req.raw.headers, asResponse: true });
});
access.post("/register", async (c) => {
  if (c.env.ALLOW_PASSWORD_SIGNUP !== "true")
    fail(404, "Cadastro por senha indisponível");
  const v = await body(
    c,
    z.object({
      email: z.email().toLowerCase(),
      name: z.string().trim().min(1).max(100),
      password: z.string().min(12).max(128),
    }),
  );
  return auth(c).api.signUpEmail({
    body: { name: v.name, email: v.email, password: v.password },
    headers: c.req.raw.headers,
    asResponse: true,
  });
});
access.post("/google", async (c) => {
  if (!google(c)) fail(404, "Google indisponível");
  // Novas contas ficam pendentes de aprovação administrativa no banco.
  return auth(c).api.signInSocial({
    body: {
      provider: "google",
      callbackURL: c.env.ORIGIN,
      requestSignUp: true,
    additionalParams: { prompt: "select_account" },
    },
    headers: c.req.raw.headers,
    asResponse: true,
  });
});
access.get("/auth/callback/google", (c) => auth(c).handler(c.req.raw));
access.post("/auth/sign-in/email", async (c) => {
  const v = await body(
    c,
    z.object({ email: z.email(), password: z.string().max(128) }),
  );
  return auth(c).api.signInEmail({
    body: v,
    headers: c.req.raw.headers,
    asResponse: true,
  });
});
access.post("/auth/sign-out", (c) =>
  auth(c).api.signOut({ headers: c.req.raw.headers, asResponse: true }),
);
export async function identity(c: C): Promise<Member> {
  const readOnly = isMeetingSync(c.req.path);
  const session = await auth(c, readOnly).api.getSession({
    headers: c.req.raw.headers, query: readOnly ? { disableRefresh: true } : undefined,
  });
  if (!session) fail(401, "Entre para continuar");
  if (c.req.path === "/api/me") {
    const profile = await stmt(c, `SELECT m.id,a.role,a.status,u.name,u.email,m.nickname,m.profile,m.avatar,m.cover,
      (SELECT step FROM member_onboarding WHERE member=m.id) onboardingStep,
      (SELECT data FROM appearance_preferences WHERE member=m.id) appearance,
      CASE WHEN m.status='active' THEN (SELECT xp FROM xp_totals WHERE member=m.id) END xp,
      m.status='active' AND EXISTS(SELECT 1 FROM xp_events WHERE member=m.id AND kind='visit'
        AND ref=date('now','-3 hours')) visitedToday,
      (SELECT value FROM settings WHERE key='disabled_features') disabled
      FROM members m JOIN user u ON u.id=m.id JOIN member_authority a ON a.id=m.id WHERE m.id=?`, session.user.id)
      .first<Member & Record<string, unknown>>();
    if (!profile) fail(403, "Integrante ausente");
    c.set("preferences", profile);
    return { id: profile.id, role: profile.role, status: profile.status };
  }
  return (
    (await stmt(
      c,
      "SELECT id,role,status FROM member_authority WHERE id=?",
      session.user.id,
    ).first<Member>()) ?? fail(403, "Integrante ausente")
  );
}
