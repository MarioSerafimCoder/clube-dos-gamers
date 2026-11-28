import assert from "node:assert/strict";
import test from "node:test";
import { afterQuiet, pushDefaults } from "../shared/push.ts";
import { allowedPushEndpoint, packPush, pushConfig } from "../server/web-push.ts";

test("Janela noturna cruza a meia-noite sem antecipar notificação", () => {
  const muted = Date.parse("2026-11-30T02:30:10Z") / 1000;
  assert.equal(afterQuiet(muted, pushDefaults), Date.parse("2026-11-30T11:00:00Z") / 1000);
  const relaxed = { ...pushDefaults, quietEnd: null, quietStart: null };
  assert.equal(afterQuiet(muted, relaxed), muted);
});
test("Push valida as origens e o destinatário consegue decifrar o registro aes128gcm", async () => {
  assert.equal(allowedPushEndpoint("https://web.push.apple.com/path"), true);
  assert.equal(allowedPushEndpoint("https://fcm.googleapis.com/path"), true);
  assert.equal(allowedPushEndpoint("https://host.push.apple.com.evil.test/path"), false);
  assert.equal(allowedPushEndpoint("https://user@fcm.googleapis.com/path"), false);
  assert.equal(allowedPushEndpoint("https://fcm.googleapis.com:8443/path"), false);
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const publicKey = Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const payload = await packPush({ p256dh: publicKey.toString("base64url"), auth: Buffer.from(auth).toString("base64url") }, "teste");
  const salt = payload.slice(0, 16);
  assert.equal(new DataView(payload.buffer).getUint32(16), 4096);
  const sender = payload.slice(21, 21 + payload[20]);
  const peer = await crypto.subtle.importKey("raw", sender, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secret = await crypto.subtle.deriveBits({ name: "ECDH", public: peer }, pair.privateKey, 256);
  const hkdf = async (raw, salt, info, length) => crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    await crypto.subtle.importKey("raw", raw, "HKDF", false, ["deriveBits"]), length);
  const ikm = await hkdf(secret, auth, Buffer.concat([Buffer.from("WebPush: info\0"), publicKey, sender]), 256);
  const key = await crypto.subtle.importKey("raw", await hkdf(ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 128), "AES-GCM", false, ["decrypt"]);
  const iv = await hkdf(ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 96);
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, payload.slice(21 + sender.length));
  assert.equal(Buffer.from(clear).toString(), "teste\u0002");
  assert.equal(pushConfig("{}", "https://example.com"), null);
});
