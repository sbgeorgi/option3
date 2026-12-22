// "Remind me Friday" sender (B23c2f7). Cloudflare Worker: POST /subscribe stores a Chrome push subscription in KV;
// an hourly Cron Trigger sends each one a single Web Push at Friday 18:00 in its own time zone, then deletes it.
// Secrets (env): VAPID_PRIVATE_KEY (base64url, 32 bytes), VAPID_PUBLIC_KEY (base64url, 65 bytes), VAPID_SUBJECT (mailto: or https:).
// Binding: SUBS (KV). Nothing here is deployed by the repo; see README.md.

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const enc = new TextEncoder();

const ORIGINS = ["https://nomadswipe.com", "https://www.nomadswipe.com"];
// shortcut: only Chrome's push service (Android Chrome is the only opt-in client); add hosts here if other browsers are enabled.
const PUSH_HOST = "fcm.googleapis.com";
const LINK = /^https:\/\/(nomadswipe\.com\/go\/play\/[a-z0-9]{2,12}\/[a-z0-9-]{1,80}$|play\.google\.com\/store\/apps\/details\?id=com\.gchertkov\.SwipeNomad[&\w%=.-]*$)/;
const MESSAGE = { title: "NomadSwipe", body: "It is Friday. Open your trip on your phone and plan the weekend." };

// ---- validation (trust boundary: the body is untrusted, and we later POST to its endpoint) ----
export function validate(b) {
  try {
    const s = b.subscription, k = s.keys;
    if (new URL(s.endpoint).protocol !== "https:" || new URL(s.endpoint).hostname !== PUSH_HOST) return null;
    if (typeof k.p256dh !== "string" || typeof k.auth !== "string" || unb64u(k.p256dh).length !== 65 || unb64u(k.auth).length !== 16) return null;
    if (typeof b.url !== "string" || !LINK.test(b.url)) return null;
    if (typeof b.tz !== "string" || !b.tz) return null; // an undefined zone would pass the Intl check as "no zone"
    new Intl.DateTimeFormat("en-US", { timeZone: b.tz }); // throws on an unknown zone
    return { sub: { endpoint: s.endpoint, keys: { p256dh: k.p256dh, auth: k.auth } }, url: b.url, tz: b.tz };
  } catch { return null; }
}

// True from Friday 18:00 to midnight in tz: a run that hits the send cap, or a failed push, is retried by the next hourly runs.
export function isFridayEvening(tz, now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", hourCycle: "h23" })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return p.weekday === "Fri" && Number(p.hour) >= 18;
}

// ---- Web Push: RFC 8291 payload encryption (aes128gcm) + RFC 8292 VAPID ----
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}
export async function encryptPayload(sub, plaintext) {
  const ua = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(auth, secret, cat(enc.encode("WebPush: info\0"), ua, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(plaintext, new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, 65]), asPub, ct); // record size 4096, key id = our public key
}
export async function vapidHeader(env, endpoint, now = Date.now()) {
  const pub = unb64u(env.VAPID_PUBLIC_KEY);
  const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", d: env.VAPID_PRIVATE_KEY, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33)) },
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(head + "." + body)); // WebCrypto gives raw r||s, as JWS wants
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${env.VAPID_PUBLIC_KEY}`;
}
async function send(env, rec) {
  const body = await encryptPayload(rec.sub, enc.encode(JSON.stringify({ ...MESSAGE, url: rec.url })));
  return fetch(rec.sub.endpoint, {
    method: "POST", body,
    headers: { Authorization: await vapidHeader(env, rec.sub.endpoint), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400" }
  });
}

// ---- handlers ----
const subKey = async (endpoint) => b64u(await crypto.subtle.digest("SHA-256", enc.encode(endpoint)));
const cors = (origin) => ({ "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0], "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" });

export async function fetchHandler(request, env) {
  const h = cors(request.headers.get("Origin"));
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (request.method !== "POST" || new URL(request.url).pathname !== "/subscribe") return new Response("not found", { status: 404, headers: h });
  if (!ORIGINS.includes(request.headers.get("Origin"))) return new Response("forbidden", { status: 403, headers: h });
  const text = await request.text();
  let rec = null;
  if (text.length <= 4096) { try { rec = validate(JSON.parse(text)); } catch {} }
  if (!rec) return new Response("bad request", { status: 400, headers: h });
  // 14 days: a Friday always falls inside it, and a subscription that never gets sent cleans itself up
  await env.SUBS.put(await subKey(rec.sub.endpoint), JSON.stringify(rec), { expirationTtl: 14 * 86400, metadata: { tz: rec.tz } });
  return new Response(null, { status: 204, headers: h });
}

const MAX_SENDS = 40; // per run: stays under the Workers subrequest limit; the rest wait for the next hourly run
export async function scheduledHandler(env, now = new Date(), sender = send) {
  let cursor, sent = 0, tried = 0;
  do {
    const page = await env.SUBS.list({ cursor });
    for (const { name, metadata } of page.keys) { // tz rides in the key metadata, so only due keys cost a get
      if (!metadata || !isFridayEvening(metadata.tz, now)) continue;
      if (tried >= MAX_SENDS) return sent;
      const rec = JSON.parse((await env.SUBS.get(name)) || "null");
      if (!rec) continue;
      tried++;
      try {
        const r = await sender(env, rec);
        if (r.ok) sent++;
        if (r.ok || r.status === 404 || r.status === 410) await env.SUBS.delete(name); // dead subscription: drop; other failures retry next hour
      } catch {}
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return sent;
}

export default {
  fetch: (request, env) => fetchHandler(request, env),
  scheduled: (event, env, ctx) => { ctx.waitUntil(scheduledHandler(env)); }
};
