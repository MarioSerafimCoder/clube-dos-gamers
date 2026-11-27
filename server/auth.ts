import { betterAuth } from "better-auth";
import { z } from "zod";
import { body, digest, fail, router, stmt, type C } from "./core";
import type { Member } from "../shared/contracts";
const google = (c: C) =>
  Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET);
function auth(c: C) {
  return betterAuth({
    database: c.env.DB,
    baseURL: c.env.ORIGIN,
    secret: c.env.BETTER_AUTH_SECRET,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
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
    account: { accountLinking: { enabled: false } },
    session: { expiresIn: 60 * 60 * 24 * 14 },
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
    telemetry: { enabled: false },
  });
}
export const access = router();
access.get("/providers", (c) => c.json({ google: google(c) }));
access.post("/register", async (c) => {
  const v = await body(
    c,
    z.object({
      email: z.email().toLowerCase(),
      name: z.string().trim().min(1).max(100),
      password: z.string().min(12).max(128),
      invite: z.string().min(16).max(150),
    }),
  );
  if (
    !(await stmt(
      c,
      "SELECT 1 FROM invites WHERE email=? AND digest=? AND expires>unixepoch()",
      v.email,
      await digest(v.invite),
    ).first())
  )
    fail(403, "Convite inválido ou vencido");
  return auth(c).api.signUpEmail({
    body: { name: v.name, email: v.email, password: v.password },
    headers: c.req.raw.headers,
    asResponse: true,
  });
});
access.post("/google", async (c) => {
  if (!google(c)) fail(404, "Google indisponível");
  // O banco exige convite para o e-mail verificado do provedor ao criar qualquer membro.
  return auth(c).api.signInSocial({
    body: {
      provider: "google",
      callbackURL: c.env.ORIGIN,
      requestSignUp: true,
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
  const session = await auth(c).api.getSession({ headers: c.req.raw.headers });
  if (!session) fail(401, "Entre para continuar");
  return (
    (await stmt(
      c,
      "SELECT id,role,status FROM members WHERE id=?",
      session.user.id,
    ).first<Member>()) ?? fail(403, "Integrante ausente")
  );
}
