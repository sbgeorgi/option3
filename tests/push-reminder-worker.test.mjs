// Run: node --test tests/push-reminder-worker.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto as crypto } from "node:crypto";
import worker, { validate, isFridayEvening, encryptPayload, vapidHeader, fetchHandler, scheduledHandler } from "../workers/push-reminder/worker.js";

const b64u = (b) => Buffer.from(b).toString("base64url");
const kv = () => { const m = new Map(); return { m,
  meta: new Map(), gets: 0,
  put: async function (k, v, o) { m.set(k, v); this.meta.set(k, o?.metadata); }, get: async function (k) { this.gets++; return m.get(k) ?? null; }, delete: async (k) => m.delete(k),
  list: async function () { return { keys: [...m.keys()].map((name) => ({ name, metadata: this.meta.get(name) })), list_complete: true }; } }; };

async function subscriber() {
  const k = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { k, pub, auth, sub: { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: b64u(pub), auth: b64u(auth) } } };
}
const URL_OK = "https://nomadswipe.com/go/play/result/jet-lag";
const body = (s, over = {}) => ({ subscription: s.sub, url: URL_OK, tz: "Europe/Lisbon", ...over });

test("validate accepts a good body and rejects SSRF endpoints, foreign links, bad keys and bad zones", async () => {
  const s = await subscriber();
  assert.ok(validate(body(s)));
  assert.equal(validate(body(s, { url: "https://evil.example/x" })), null);
  assert.equal(validate(body(s, { url: "https://nomadswipe.com.evil.example/go/play/a/b" })), null);
  assert.equal(validate(body(s, { tz: "Mars/Base" })), null);
  for (const tz of [undefined, "", 5, null, {}]) assert.equal(validate(body(s, { tz })), null, String(tz));
  assert.equal(validate(body({ sub: { ...s.sub, endpoint: "https://internal.example/x" } })), null);
  assert.equal(validate(body({ sub: { ...s.sub, endpoint: "http://fcm.googleapis.com/x" } })), null);
  assert.equal(validate(body({ sub: { endpoint: s.sub.endpoint, keys: { p256dh: "AAAA", auth: s.sub.keys.auth } } })), null);
  assert.equal(validate(null), null);
});

test("Friday 18:xx local, once per zone per week", () => {
  // 2026-12-11 is a Friday. 18:00 UTC = 18:00 Lisbon (winter) = 23:30 Kolkata.
  assert.equal(isFridayEvening("Europe/Lisbon", new Date("2026-12-11T18:00:00Z")), true);
  assert.equal(isFridayEvening("Europe/Lisbon", new Date("2026-12-11T19:00:00Z")), true); // later hours retry a capped or failed run
  assert.equal(isFridayEvening("Europe/Lisbon", new Date("2026-12-11T17:00:00Z")), false);
  assert.equal(isFridayEvening("Europe/Lisbon", new Date("2026-12-12T00:00:00Z")), false); // Saturday
  assert.equal(isFridayEvening("Asia/Kolkata", new Date("2026-12-11T12:00:00Z")), false); // 17:30 IST
  assert.equal(isFridayEvening("Asia/Kolkata", new Date("2026-12-11T13:00:00Z")), true); // 18:30 IST
  assert.equal(isFridayEvening("America/Los_Angeles", new Date("2026-12-12T02:00:00Z")), true); // Fri 18:00 PST
  assert.equal(isFridayEvening("Europe/Lisbon", new Date("2026-12-10T18:00:00Z")), false); // Thursday
});

test("encryptPayload is RFC 8291: the subscriber can decrypt what we send", async () => {
  const s = await subscriber();
  const msg = new TextEncoder().encode('{"title":"t","url":"u"}');
  const out = await encryptPayload(s.sub, msg);
  const salt = out.slice(0, 16), rs = new DataView(out.buffer, out.byteOffset + 16, 4).getUint32(0), idlen = out[20];
  assert.equal(rs, 4096); assert.equal(idlen, 65);
  const asPub = out.slice(21, 86), ct = out.slice(86);
  const hkdf = async (saltB, ikm, info, len) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: saltB, info },
    await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), len * 8));
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", asPub, { name: "ECDH", namedCurve: "P-256" }, false, []) }, s.k.privateKey, 256));
  const e = new TextEncoder();
  const info = new Uint8Array([...e.encode("WebPush: info\0"), ...s.pub, ...asPub]);
  const ikm = await hkdf(s.auth, secret, info, 32);
  const cek = await hkdf(salt, ikm, e.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, e.encode("Content-Encoding: nonce\0"), 12);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]), ct));
  assert.equal(plain.at(-1), 2); // last-record delimiter
  assert.equal(new TextDecoder().decode(plain.slice(0, -1)), '{"title":"t","url":"u"}');
});

test("vapidHeader is a valid ES256 JWT for the push service origin, built from base64url key secrets", async () => {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  const d = (await crypto.subtle.exportKey("jwk", kp.privateKey)).d; // what `web-push generate-vapid-keys` prints as the private key
  const env = { VAPID_PRIVATE_KEY: d, VAPID_PUBLIC_KEY: b64u(pub), VAPID_SUBJECT: "mailto:ops@example.com" };
  const h = await vapidHeader(env, "https://fcm.googleapis.com/fcm/send/abc", 1_800_000_000_000);
  const [, t, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h);
  assert.equal(k, env.VAPID_PUBLIC_KEY);
  const [hd, bd, sig] = t.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(bd, "base64url")), { aud: "https://fcm.googleapis.com", exp: 1_800_000_000 + 43200, sub: "mailto:ops@example.com" });
  assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, kp.publicKey, Buffer.from(sig, "base64url"), new TextEncoder().encode(hd + "." + bd)));
});

test("subscribe stores; cron sends on Friday evening once and deletes; other zones and days are left alone", async () => {
  const env = { SUBS: kv() };
  const s1 = await subscriber(), s2 = await subscriber();
  s2.sub.endpoint = "https://fcm.googleapis.com/fcm/send/other";
  const post = (b, origin = "https://nomadswipe.com") => fetchHandler(new Request("https://w.example/subscribe", { method: "POST", headers: { Origin: origin }, body: JSON.stringify(b) }), env);
  assert.equal((await post(body(s1))).status, 204);
  assert.equal((await post(body(s2, { tz: "Pacific/Auckland" }))).status, 204);
  assert.equal((await post(body(s1), "https://evil.example")).status, 403);
  assert.equal((await post({ nope: 1 })).status, 400);
  assert.equal(env.SUBS.m.size, 2);

  const sent = [];
  const sender = async (_e, rec) => { sent.push(rec); return { ok: true }; };
  const fri = new Date("2026-12-11T18:00:00Z"); // Lisbon Fri 18:00; Auckland is already Sat 07:00
  assert.equal(await scheduledHandler(env, fri, sender), 1);
  assert.equal(sent.length, 1); assert.equal(sent[0].tz, "Europe/Lisbon"); assert.equal(sent[0].url, URL_OK);
  assert.equal(env.SUBS.m.size, 1);                  // the sent one is gone
  assert.equal(env.SUBS.gets, 1);                    // the other-zone key was skipped on its metadata, no get
  assert.equal(await scheduledHandler(env, fri, sender), 0); // a second run sends nothing
});

test("a failed send keeps the key for the next run, a 410 drops it, and the default export has both handlers", async () => {
  const env = { SUBS: kv() }, s = await subscriber();
  await fetchHandler(new Request("https://w.example/subscribe", { method: "POST", headers: { Origin: "https://nomadswipe.com" }, body: JSON.stringify(body(s)) }), env);
  const fri = new Date("2026-12-11T18:00:00Z");
  await scheduledHandler(env, fri, async () => { throw new Error("push down"); });
  assert.equal(env.SUBS.m.size, 1);
  assert.equal(await scheduledHandler(env, fri, async () => ({ ok: false, status: 503 })), 0);
  assert.equal(env.SUBS.m.size, 1);
  assert.equal(await scheduledHandler(env, new Date("2026-12-11T19:00:00Z"), async () => ({ ok: false, status: 410 })), 0);
  assert.equal(env.SUBS.m.size, 0);
  assert.equal(typeof worker.fetch, "function"); assert.equal(typeof worker.scheduled, "function");
});

test("a run sends at most 40 and leaves the rest for the next hourly run", async () => {
  const env = { SUBS: kv() };
  for (let i = 0; i < 45; i++) { const k = "k" + i; env.SUBS.m.set(k, JSON.stringify({ tz: "Europe/Lisbon", url: URL_OK, sub: { endpoint: "e" + i } })); env.SUBS.meta.set(k, { tz: "Europe/Lisbon" }); }
  const sender = async () => ({ ok: true });
  assert.equal(await scheduledHandler(env, new Date("2026-12-11T18:00:00Z"), sender), 40);
  assert.equal(env.SUBS.m.size, 5);
  assert.equal(await scheduledHandler(env, new Date("2026-12-11T19:00:00Z"), sender), 5);
  assert.equal(env.SUBS.m.size, 0);
});
