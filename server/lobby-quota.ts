import { z } from "zod";
import { freeAttestation, lobbySyncVerified, type Env } from "./core.ts";

type Bindings = Env["Bindings"];
const key = "lobby_quota_proof";
const lifetime = 18 * 60_000;
const api = "https://api.cloudflare.com/client/v4";
const count = z.number().int().nonnegative();
// Other products can have null metadata. Only Workers must prove an active zero-price plan.
const plans = z.object({
  success: z.literal(true),
  result_info: z.unknown().optional(),
  result: z.array(z.object({
    id: z.unknown().optional(),
    currency: z.unknown().optional(),
    component_values: z.unknown().optional(),
    state: z.unknown(),
    price: z.unknown(),
    rate_plan: z.object({
      id: z.unknown(),
      public_name: z.string().nullish(),
      sets: z.array(z.string()).nullish(),
    }).nullish(),
  })),
});
function completeList({result, result_info}: z.infer<typeof plans>) {
  const info = z.object({
    page: count, count, total_count: count, per_page: count,
    total_pages: count.optional(),
  }).safeParse(result_info);
  return info.success && info.data.page === 1 &&
    info.data.count === result.length && info.data.total_count === result.length &&
    info.data.per_page >= result.length && (info.data.total_pages ?? 1) === 1;
}

// Bind the panel-confirmed configuration to this account. Never persist billing records.
export async function subscriptionSnapshot(account: string, data: z.infer<typeof plans>) {
  const {result} = data;
  const identified = result.length > 0 && new Set(result.map(row => row.id)).size === result.length &&
    result.every(row => typeof row.id === "string" && row.id.length > 0 &&
      typeof row.rate_plan?.id === "string" && row.rate_plan.id.length > 0);
  const allZero = result.every(row => row.price === 0);
  const active = result.every(row => typeof row.state === "string" && /^(paid|provisioned)$/i.test(row.state));
  const rows = result.map(row => JSON.stringify([
    row.id, row.state, row.currency, row.price, row.rate_plan?.id,
    row.rate_plan?.public_name, row.rate_plan?.sets?.slice().sort(),
    Array.isArray(row.component_values)
      ? row.component_values.map(component => JSON.stringify(component,
        component && typeof component === "object" ? Object.keys(component).sort() : undefined)).sort()
      : row.component_values,
  ])).sort();
  const bytes = new TextEncoder().encode(JSON.stringify([account, rows]));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const digest = Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("");
  return {identified, allZero, active, digest};
}
const workersFree = z.object({
  state: z.string().regex(/^(paid|provisioned)$/i),
  price: z.literal(0),
  rate_plan: z.object({ id: z.string().regex(/^free$/i) }),
});
const usage = z.object({errors:z.array(z.unknown()).length(0).nullish(),data:z.object({
  viewer:z.object({accounts:z.tuple([z.object({
    workers:z.tuple([z.object({sum:z.object({requests:count})})]),
    d1:z.tuple([z.object({sum:z.object({rowsRead:count,rowsWritten:count})})]),
  })])}),
})});
const query = `query LobbyQuota($id:string!,$start:Time!,$end:Time!) {
  viewer { accounts(filter:{accountTag:$id}) {
    workers:workersInvocationsAdaptive(limit:1,filter:{datetime_geq:$start,datetime_leq:$end}) { sum {requests} }
    d1:d1AnalyticsAdaptiveGroups(limit:1,filter:{datetime_geq:$start,datetime_leq:$end}) { sum {rowsRead rowsWritten} }
  } }
}`;
const dayStart = (time:number) => Math.floor(time / 86_400_000) * 86_400_000;
function baselineLobbyAllowed(env: Bindings, digest: string | undefined, now: number) {
  return !!digest && digest === env.LOBBY_FREE_BASELINE &&
    freeAttestation(env.LOBBY_FREE_VERIFIED_UNTIL, env.LOBBY_FREE_VERIFIED_AT, now);
}

export async function verifyLobbyQuota(env:Bindings, time:number, request = fetch) {
  const { LOBBY_QUOTA_API_TOKEN:token, LOBBY_QUOTA_ACCOUNT_ID:account } = env;
  if (!token || !account || !/^[a-f\d]{32}$/.test(account) || !env.READ_LIMITER) return;
  const headers = {Authorization:"Bearer " + token, "Content-Type":"application/json"};
  const start = dayStart(time);
  let until = 0;
  let reason = "verification_failed";
  let albumUntil = 0;
  let snapshot: {digest: string} | undefined;
  let planCheck: { matches: number; total?: number; workerHint?: boolean; freeId?: boolean; zeroPrice?: boolean; active?: boolean; paidName?: boolean } | undefined;
  try {
    // Workers aceita "manual" e "follow". Rejeite 3xx via response.ok sem encaminhar o token.
    let subscriptions:Response;
    try {
      subscriptions = await request(api + "/accounts/" + account + "/subscriptions", {
        headers, redirect:"manual", signal:AbortSignal.timeout(4500),
      });
    } catch (error) {
      reason = error instanceof DOMException && error.name === "TimeoutError" ?
        "subscriptions_timeout" : "subscriptions_request_failed";
      throw Error();
    }
    if (!subscriptions.ok) { reason = `subscriptions_http_${subscriptions.status}`; throw Error(); }
    const subscriptionData = plans.safeParse(await subscriptions.json());
    if (!subscriptionData.success) { reason = "subscriptions_response_invalid"; throw Error(); }
    const {result} = subscriptionData.data;
    if (subscriptionData.data.result_info !== undefined && !completeList(subscriptionData.data)) {
      reason = "subscriptions_incomplete";
      throw Error();
    }
    // The API uses the generic rate-plan ID "free". Identify Workers by product set/name.
    // Empty, unrelated, or unrecognized billing data grants no proof.
    const workers = result.filter(({ rate_plan: plan }) =>
      plan?.sets?.some(set => /^workers$/i.test(set)) ||
      /^workers (free|paid|standard|bundled|unbound)(?: plan)?$/i.test(plan?.public_name ?? ""));
    const candidates = result.filter(({rate_plan:p}) =>
      [p?.id,p?.public_name,...(p?.sets ?? [])].some(v => typeof v === "string" && /worker/i.test(v)));
    planCheck = { matches: workers.length, total:result.length, workerHint: candidates.length > 0 };
    const defaultPlan = candidates.length === 0;
    if (defaultPlan) {
      const current = await subscriptionSnapshot(account, subscriptionData.data);
      if (subscriptionData.data.result_info === undefined || !current.identified || !current.allZero || !current.active ||
          current.digest !== env.COLLECTIBLES_FREE_BASELINE) {
        reason = "workers_free_plan_not_proven";
        throw Error();
      }
      snapshot = {digest: current.digest};
    }
    if (workers.length === 1) {
      const worker = workers[0];
      planCheck = {
        matches: 1,
        freeId: typeof worker.rate_plan?.id === "string" && /^free$/i.test(worker.rate_plan.id),
        zeroPrice: worker.price === 0,
        active: typeof worker.state === "string" && /^(paid|provisioned)$/i.test(worker.state),
        paidName: /^workers (paid|standard|bundled|unbound)\b/i.test(worker.rate_plan?.public_name ?? ""),
      };
    }
    if (!defaultPlan && (candidates.length !== 1 || workers.length !== 1 || !workersFree.safeParse(workers[0]).success ||
        /worker/i.test(workers[0].rate_plan?.public_name ?? "") &&
        !/^workers free(?: plan)?$/i.test(workers[0].rate_plan?.public_name ?? ""))) {
      reason = "workers_free_plan_not_proven";
      throw Error();
    }
    let response:Response;
    try {
      response = await request(api + "/graphql", {
        method:"POST", headers, redirect:"manual", signal:AbortSignal.timeout(4500),
        body:JSON.stringify({query,variables:{id:account,start:new Date(start).toISOString(),end:new Date(time).toISOString()}}),
      });
    } catch (error) {
      reason = error instanceof DOMException && error.name === "TimeoutError" ?
        "analytics_timeout" : "analytics_request_failed";
      throw Error();
    }
    if (!response.ok) { reason = `analytics_http_${response.status}`; throw Error(); }
    const usageData = usage.safeParse(await response.json());
    if (!usageData.success) { reason = "analytics_response_invalid"; throw Error(); }
    const [current] = usageData.data.data.viewer.accounts;
    const {rowsRead,rowsWritten} = current.d1[0].sum;
    if (current.workers[0].sum.requests + 35_000 <= 70_000 &&
        rowsRead + 650_000 <= 3_500_000 && rowsWritten + 3500 <= 70_000) {
      const expiry = Math.min(time + lifetime, start + 86_400_000);
      if (defaultPlan) {
        albumUntil = expiry;
        reason = "album_usage_verified";
        if (baselineLobbyAllowed(env, snapshot?.digest, time)) {
          until = Math.min(expiry, Date.parse(env.LOBBY_FREE_VERIFIED_UNTIL!));
          reason = "baseline_verified";
        }
      } else { until = expiry; reason = "verified"; }
    }
    else reason = "quota_reserve_exceeded";
  } catch {
    console.warn("Verificação do Player Lobby:", reason);
  }
  await env.DB.prepare(`INSERT INTO settings(key,value) VALUES(?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value
    WHERE coalesce(json_extract(CASE WHEN json_valid(settings.value) THEN settings.value ELSE '{}' END,'$.checked'),0) < ?`)
    .bind(key, JSON.stringify({account,checked:time,until,reason,planCheck,albumUntil,snapshot}), time).run();
}

const permits = new Map<string, { checked: number; remaining: number }>();

async function readQuotaProof(env:Bindings) {
  const value = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(key).first<string>("value");
  return z.object({account:z.string(),checked:count,until:count,reason:z.string().optional(),
    snapshot:z.object({digest:z.string().regex(/^[0-9a-f]{64}$/)}).optional(),albumUntil:count.optional()})
    .parse(JSON.parse(value ?? "null"));
}
type QuotaProof = Awaited<ReturnType<typeof readQuotaProof>>;
function currentProof(env: Bindings, proof: QuotaProof, now: number) {
  return proof.account === env.LOBBY_QUOTA_ACCOUNT_ID && proof.checked <= now && dayStart(now) === dayStart(proof.checked);
}
function validExpiry(proof: QuotaProof, until: number | undefined, now: number) {
  return !!until && until > now && until <= proof.checked + lifetime;
}
function albumAllowed(env: Bindings, proof: QuotaProof, now: number) {
  if (!currentProof(env, proof, now)) return false;
  if (proof.reason === "album_usage_verified" || proof.reason === "baseline_verified")
    return !!proof.snapshot && proof.snapshot.digest === env.COLLECTIBLES_FREE_BASELINE && validExpiry(proof, proof.albumUntil, now);
  return proof.reason === "verified" && validExpiry(proof, proof.until, now);
}
function lobbyAllowed(env: Bindings, proof: QuotaProof, now: number) {
  if (!currentProof(env, proof, now) || !validExpiry(proof, proof.until, now)) return false;
  return proof.reason === "verified" || (proof.reason === "baseline_verified" &&
    proof.snapshot?.digest === env.COLLECTIBLES_FREE_BASELINE && baselineLobbyAllowed(env, proof.snapshot?.digest, now));
}

export async function readCollectiblesQuota(env:Bindings): Promise<boolean> {
  if (!env.LOBBY_QUOTA_ACCOUNT_ID || !env.LOBBY_QUOTA_API_TOKEN || !env.READ_LIMITER) return false;
  try {
    const proof = await readQuotaProof(env);
    return albumAllowed(env, proof, Date.now());
  } catch {
    return false;
  }
}

export async function readLobbyQuota(env:Bindings, reserve = true) {
  if (!env.LOBBY_QUOTA_API_TOKEN) return undefined;
  if (!env.LOBBY_QUOTA_ACCOUNT_ID || !env.LOBBY_QUOTA_API_TOKEN || !env.READ_LIMITER) return false;
  try {
    const proof = await readQuotaProof(env);
    const now = Date.now();
    if (!lobbyAllowed(env, proof, now)) return false;
    if (!reserve) return true;
    const local = permits.get(proof.account);
    if (local?.checked === proof.checked && local.remaining > 0) {
      local.remaining--;
      return true;
    }
    // 2048 starts per proof, amortized in blocks of 8. An unused block expires with the proof.
    const reservation = await env.DB.prepare(`INSERT INTO lobby_quota_reservation(singleton,account,checked,reserved)
      SELECT 1,?1,?2,8 FROM settings WHERE key=?3 AND json_valid(value)
        AND json_extract(value,'$.account')=?1 AND json_extract(value,'$.checked')=?2
        AND json_extract(value,'$.until')>?4
      ON CONFLICT(singleton) DO UPDATE SET account=excluded.account,checked=excluded.checked,
        reserved=CASE WHEN lobby_quota_reservation.account=?1 AND lobby_quota_reservation.checked=?2 THEN reserved+8 ELSE 8 END
      WHERE lobby_quota_reservation.account<>?1 OR lobby_quota_reservation.checked<?2
        OR (lobby_quota_reservation.checked=?2 AND reserved<=2040) RETURNING reserved`)
      .bind(proof.account, proof.checked, key, now).first();
    if (!reservation || Date.now() >= proof.until) return false;
    const shared = permits.get(proof.account);
    if (shared?.checked === proof.checked) shared.remaining += 7;
    else if (!shared || shared.checked < proof.checked) permits.set(proof.account, { checked: proof.checked, remaining: 7 });
    else return false;
    return true;
  } catch {
    return false;
  }
}

// Only expose operational state, never the account ID, hash or credentials.
export async function quotaDiagnostics(env: Bindings) {
  if (!env.READ_LIMITER) return { lobby: false, album: false, reason: "limiter_missing", checked: null, until: null, albumUntil: null };
  if (!env.LOBBY_QUOTA_API_TOKEN || !env.LOBBY_QUOTA_ACCOUNT_ID) {
    const local = env.ALLOW_PASSWORD_SIGNUP === "true" && !env.LOBBY_QUOTA_ACCOUNT_ID && !env.LOBBY_QUOTA_API_TOKEN;
    const lobby = lobbySyncVerified(env);
    const album = local && freeAttestation(env.COLLECTIBLES_FREE_VERIFIED_UNTIL, env.COLLECTIBLES_FREE_VERIFIED_AT);
    return { lobby, album, reason: lobby || album ? "local_attestation" : "bindings_missing", checked: null,
      until: lobby ? Date.parse(env.LOBBY_SYNC_VERIFIED_UNTIL!) : null,
      albumUntil: album ? Date.parse(env.COLLECTIBLES_FREE_VERIFIED_UNTIL!) : null };
  }
  try {
    const proof = await readQuotaProof(env);
    const now = Date.now();
    const lobby = lobbyAllowed(env, proof, now);
    const album = albumAllowed(env, proof, now);
    const reason = ["verified", "baseline_verified", "album_usage_verified"].includes(proof.reason ?? "") && !lobby && !album
      ? "proof_expired_or_invalid" : !lobby && album ? "album_usage_verified" : proof.reason ?? "invalid_proof";
    return { lobby, album, reason, checked: proof.checked,
      until: proof.until || null, albumUntil: proof.albumUntil || (proof.reason === "verified" ? proof.until : null) };
  } catch {
    return { lobby: false, album: false, reason: "invalid_proof", checked: null, until: null, albumUntil: null };
  }
}
