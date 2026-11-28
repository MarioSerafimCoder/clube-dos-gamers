const encoder = new TextEncoder();
const decode = (value: string) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (character) => character.charCodeAt(0));
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function concat(...parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let next = 0;
  for (const part of parts) { out.set(part, next); next += part.length; }
  return out;
}
type PushKeys = { p256dh: string; auth: string };
export type PushSubscriptionRow = PushKeys & { endpoint: string };
export type PushConfig = { privateKey: JsonWebKey; publicKey: string; subject: string };

export function validatePushKeys({ p256dh, auth }: PushKeys) {
  try {
    const key = decode(p256dh);
    return key.length === 65 && key[0] === 4 && decode(auth).length === 16;
  } catch { return false; }
}
export function pushConfig(secret: string | undefined, subject: string): PushConfig | null {
  if (!secret) return null;
  try {
    const jwk = JSON.parse(secret) as JsonWebKey;
    if (jwk.kty !== "EC" || jwk.crv !== "P-256" || !jwk.x || !jwk.y || !jwk.d) return null;
    if ([jwk.x, jwk.y, jwk.d].some((value) => decode(value).length !== 32)) return null;
    return { privateKey: jwk, publicKey: encode(concat(Uint8Array.of(4), decode(jwk.x), decode(jwk.y))), subject };
  } catch { return null; }
}
export function allowedPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname;
    return url.protocol === "https:" && !url.port && !url.username && !url.password && !url.hash
      && (host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com"
        || host.endsWith(".push.apple.com") || host.endsWith(".notify.windows.com"));
  } catch { return false; }
}
async function derive(secret: ArrayBuffer, salt: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number) {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8);
}

export async function packPush(keys: PushKeys, message: string) {
  const receiver = decode(keys.p256dh);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const other = await crypto.subtle.importKey("raw", receiver, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secret = await crypto.subtle.deriveBits({ name: "ECDH", public: other }, pair.privateKey, 256);
  const authenticated = await derive(secret, decode(keys.auth), concat(encoder.encode("WebPush: info\0"), receiver, publicKey), 32);
  const [cek, nonce] = await Promise.all([
    derive(authenticated, salt, encoder.encode("Content-Encoding: aes128gcm\0"), 16),
    derive(authenticated, salt, encoder.encode("Content-Encoding: nonce\0"), 12),
  ]);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const payload = concat(encoder.encode(message), Uint8Array.of(2));
  if (payload.length > 3993) throw new Error("Push muito grande");
  const content = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, payload);
  return concat(salt, Uint8Array.of(0, 0, 16, 0, publicKey.length), publicKey, new Uint8Array(content));
}

export async function sendPush(config: PushConfig, subscription: PushSubscriptionRow, message: string) {
  if (!allowedPushEndpoint(subscription.endpoint)) return 410;
  const header = encode(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = encode(encoder.encode(JSON.stringify({
    aud: new URL(subscription.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: config.subject,
  })));
  const jwt = header + "." + payload;
  const key = await crypto.subtle.importKey("jwk", config.privateKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const [signature, body] = await Promise.all([
    crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, encoder.encode(jwt)),
    packPush(subscription, message),
  ]);
  const result = await fetch(subscription.endpoint, {
    method: "POST", redirect: "manual", signal: AbortSignal.timeout(4500), body,
    headers: { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
      Authorization: "vapid t=" + jwt + "." + encode(new Uint8Array(signature)) + ", k=" + config.publicKey,
      TTL: "1800", Urgency: "low" },
  });
  return result.status;
}
