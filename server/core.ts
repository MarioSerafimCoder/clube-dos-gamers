import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Member } from "../shared/contracts";
export type Env = {
  Bindings: {
    DB: D1Database;
    READ_LIMITER?: RateLimit;
    ASSETS: Fetcher;
    ORIGIN: string;
    ALLOW_PASSWORD_SIGNUP?: string;
    BETTER_AUTH_SECRET: string;
    WEB_PUSH_PRIVATE_JWK?: string;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    IGDB_CLIENT_ID?: string;
    IGDB_CLIENT_SECRET?: string;
    IGDB_MAX_YEAR?: string;
    YOUTUBE_API_KEY?: string;
    YOUTUBE_FREE_VERIFIED_AT?: string;
    YOUTUBE_FREE_VERIFIED_UNTIL?: string;
    YOUTUBE_DAILY_BUDGET?: string;
    YOUTUBE_DAILY_SEARCH_BUDGET?: string;
    CATALOG_FREE_VERIFIED_AT?: string;
    CATALOG_FREE_VERIFIED_UNTIL?: string;
    LOBBY_SYNC_VERIFIED_UNTIL?: string;
    LOBBY_QUOTA_API_TOKEN?: string;
    LOBBY_QUOTA_ACCOUNT_ID?: string;
    LOBBY_FREE_BASELINE?: string;
    LOBBY_FREE_VERIFIED_AT?: string;
    LOBBY_FREE_VERIFIED_UNTIL?: string;
    COLLECTIBLES_FREE_BASELINE?: string;
    COLLECTIBLES_FREE_VERIFIED_AT?: string;
    COLLECTIBLES_FREE_VERIFIED_UNTIL?: string;
    RESEND_API_KEY?: string;
    RECOVERY_FROM?: string;
    RECOVERY_FREE_VERIFIED_AT?: string;
    RECOVERY_FREE_VERIFIED_UNTIL?: string;
    RECOVERY_DAILY_BUDGET?: string;
    RECOVERY_PERIOD_BUDGET?: string;
  };
  Variables: { member: Member; preferences: Record<string, unknown>; collectibleRemaining: number };
};
export type C = Context<Env>;
export const isMeetingSync = (path: string) => /^\/api\/meetings\/\d+\/sync$/.test(path);
export function freeAttestation(until: string | undefined, checked?: string, now = Date.now()) {
  const expires = Date.parse(until ?? "");
  const issued = Date.parse(checked ?? "");
  return expires > now && issued <= now && expires <= issued + 86_400_000;
}
export function lobbySyncVerified(env: Env["Bindings"]) {
  const remaining = Date.parse(env.LOBBY_SYNC_VERIFIED_UNTIL ?? "") - Date.now();
  return Boolean(env.ALLOW_PASSWORD_SIGNUP === "true" && !env.LOBBY_QUOTA_ACCOUNT_ID &&
    !env.LOBBY_QUOTA_API_TOKEN && env.READ_LIMITER && remaining > 0 && remaining <= 86_400_000);
}
export const router = () => new Hono<Env>();
export function fail(
  status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429 | 503,
  message: string,
): never {
  throw new HTTPException(status, { message });
}
export const me = (c: C) => c.get("member").id;
export const admin = (c: C) => {
  if (c.get("member").role !== "admin") fail(403, "Apenas administradores");
};
export const stmt = (c: C, sql: string, ...args: unknown[]) =>
  c.env.DB.prepare(sql).bind(...args);
export const list = async (c: C, sql: string, ...args: unknown[]) =>
  c.json((await stmt(c, sql, ...args).all()).results);
export const one = async (c: C, sql: string, ...args: unknown[]) => {
  const row = await stmt(c, sql, ...args).first();
  if (!row) fail(404, "Registro ausente");
  return c.json(row);
};
export const run = async (c: C, sql: string, ...args: unknown[]) => {
  const r = await stmt(c, sql, ...args).run();
  return c.json({ changes: r.meta.changes, id: r.meta.last_row_id });
};
export const body = async <T extends z.ZodType>(
  c: C,
  s: T,
): Promise<z.output<T>> => {
  if (!c.req.header("Content-Type")?.startsWith("application/json"))
    fail(415, "Envie JSON");
  return s.parse(await c.req.json().catch(() => fail(400, "JSON inválido")));
};
export const digest = async (value: string | ArrayBuffer) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", typeof value === "string" ? new TextEncoder().encode(value) : value),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
export const before = (c: C) =>
  z.coerce
    .number()
    .int()
    .positive()
    .safeParse(c.req.query("before") ?? Number.MAX_SAFE_INTEGER).data ??
  fail(400, "Cursor inválido");
