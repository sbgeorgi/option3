// "Remind me Friday" sender (B23c2f7): Supabase edge function `push-remind` (Deno). Deploy with verify_jwt=false; see README.md.
// POST /subscribe and /unsubscribe are public (nomadswipe.com origin); POST /send is for the pg_cron job only (x-cron-secret).
// One encrypted Web Push per subscription on Friday evening in its own zone; the row is deleted as it is sent.
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (set by Supabase), VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, PUSH_CRON_SECRET.

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const enc = new TextEncoder();
const P256 = { name: "ECDH", namedCurve: "P-256" };

const ORIGINS = ["https://nomadswipe.com", "https://www.nomadswipe.com"];
// The browser push services. We POST to whatever is stored, so nothing else may be stored (no SSRF).
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
const LINK = /^https:\/\/(nomadswipe\.com\/go\/play\/[a-z0-9]{2,12}\/[a-z0-9-]{1,80}$|play\.google\.com\/store\/apps\/details\?id=com\.gchertkov\.SwipeNomad[&\w%=.-]{0,300}$)/;
const MESSAGE = { title: "NomadSwipe", body: "It is Friday. Open your trip on your phone and plan the weekend." };

export const MAX_ROWS = 2000; // waiting reminders
export const MAX_PER_HOUR = 100; // new reminders, all callers together
export const DUE_HOUR = 17; // local Friday; with a 6-hourly cron the push leaves between 17:00 and 23:00
const STALE_MS = 7 * 3600e3; // past local midnight "It is Friday" is wrong: drop instead of sending

// ---- validation (trust boundary) ----
export function pushEndpoint(s) {
  if (typeof s !== "string" || s.length > 600) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && !u.port && !u.username && !u.password && PUSH_HOSTS.test(u.hostname) ? u.href : null;
  } catch { return null; }
}

export async function validate(b) {
  try {
    const s = b.subscription, k = s.keys, endpoint = pushEndpoint(s.endpoint);
    if (!endpoint || typeof b.url !== "string" || !LINK.test(b.url)) return null;
    if (typeof k.p256dh !== "string" || typeof k.auth !== "string" || k.p256dh.length > 100 || k.auth.length > 30) return null;
    if (unb64u(k.auth).length !== 16) return null;
    await crypto.subtle.importKey("raw", unb64u(k.p256dh), P256, false, []); // throws unless it is a point on the curve
    if (typeof b.tz !== "string" || !b.tz || b.tz.length > 64) return null;
    new Intl.DateTimeFormat("en-US", { timeZone: b.tz }); // throws on an unknown zone
    return { endpoint, p256dh: k.p256dh, auth: k.auth, url: b.url, tz: b.tz };
  } catch { return null; }
}

// ---- due time: next Friday DUE_HOUR:00 wall clock in the zone, as epoch ms (ported from the growth worker's due.js) ----
function wall(ms, tz) { // the zone's wall clock at instant ms, read as if it were UTC
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" })
    .formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
export function nextFriday(now, tz) {
  const d = new Date(wall(now, tz));
  let add = (5 - d.getUTCDay() + 7) % 7;
  if (add === 0 && d.getUTCHours() >= DUE_HOUR) add = 7;
  const want = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + add, DUE_HOUR);
  const offset = (t) => wall(t, tz) - Math.floor(t / 1000) * 1000;
  return want - offset(want - offset(want)); // second pass settles a DST change between now and then
}

// ---- Web Push: RFC 8291 payload encryption (aes128gcm) + RFC 8292 VAPID ----
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}
// `fixed` ({ keys, salt }) exists only so the test can reproduce the RFC 8291 vector.
export async function encryptPayload(sub, plaintext, fixed) {
  const ua = unb64u(sub.p256dh), auth = unb64u(sub.auth);
  const eph = fixed?.keys ?? await crypto.subtle.generateKey(P256, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua, P256, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(auth, secret, cat(enc.encode("WebPush: info\0"), ua, asPub), 32);
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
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
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || "https://nomadswipe.com" })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(head + "." + body)); // WebCrypto gives raw r||s, as JWS wants
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${env.VAPID_PUBLIC_KEY}`;
}

// ---- storage: table web_push_reminders over PostgREST with the service role ----
async function db(env, io, method, query, body, prefer) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await io(`${env.SUPABASE_URL}/rest/v1/web_push_reminders${query}`, {
    method, body: body && JSON.stringify(body),
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(prefer && { Prefer: prefer }) }
  });
  if (!r.ok) throw new Error(`db ${method} ${r.status}`);
  return r;
}
const count = async (env, io, filter) => {
  const n = Number((await db(env, io, "GET", `?select=due_at&limit=1${filter}`, undefined, "count=exact")).headers.get("content-range")?.split("/")[1]);
  if (!Number.isFinite(n)) throw new Error("db count"); // fail closed: no count, no insert
  return n;
};
const byEndpoint = (e) => `?endpoint=eq.${encodeURIComponent(e)}`;

// Claim (delete) before sending, so overlapping runs cannot send twice; only a retryable failure puts the row back.
export async function sendDue(env, io = fetch, now = Date.now()) {
  const due = `due_at=lte.${new Date(now).toISOString()}`;
  const stats = { sent: 0, gone: 0, retry: 0 };
  const retry = [], started = Date.now();
  await db(env, io, "DELETE", `?due_at=lt.${new Date(now - STALE_MS).toISOString()}`);
  const one = async ({ endpoint }) => {
    const [row] = await (await db(env, io, "DELETE", `${byEndpoint(endpoint)}&${due}`, undefined, "return=representation")).json();
    if (!row || !pushEndpoint(row.endpoint)) return;
    let status = 0;
    try {
      const body = await encryptPayload(row, enc.encode(JSON.stringify({ ...MESSAGE, url: row.url })));
      const r = await io(row.endpoint, {
        method: "POST", body, redirect: "manual", signal: AbortSignal.timeout(5000),
        headers: { Authorization: await vapidHeader(env, row.endpoint), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "21600" }
      });
      status = r.status;
    } catch {}
    if (status >= 200 && status < 300) stats.sent++;
    else if (status === 400 || status === 404 || status === 410) stats.gone++;
    else { stats.retry++; retry.push(row); }
  };
  // shortcut: stops after about 100 s (edge wall limit 150 s); the rest wait for the next run. Shard when MAX_ROWS grows.
  while (Date.now() - started < 100e3) {
    const rows = await (await db(env, io, "GET", `?select=endpoint&${due}&order=due_at&limit=100`)).json();
    if (!rows.length) break;
    for (let i = 0; i < rows.length; i += 20) await Promise.all(rows.slice(i, i + 20).map(one));
  }
  if (retry.length) await db(env, io, "POST", "", retry, "resolution=ignore-duplicates"); // after the loop, so this run cannot spin on them
  return stats;
}

// Constant time: compare fixed-length digests, every byte.
async function sameSecret(a, b) {
  const [x, y] = await Promise.all([a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))));
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}

export async function handle(request, env, io = fetch, now = Date.now()) {
  const origin = request.headers.get("Origin");
  const h = { "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0], "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" };
  const reply = (status, body = null) => new Response(body, { status, headers: h });
  const action = new URL(request.url).pathname.split("/").pop();
  if (request.method === "OPTIONS") return reply(204);
  if (request.method !== "POST" || !["subscribe", "unsubscribe", "send"].includes(action)) return reply(404, "not found");
  try {
    if (action === "send") {
      const want = env.PUSH_CRON_SECRET || "";
      if (want.length < 32 || !(await sameSecret(request.headers.get("x-cron-secret") || "", want))) return reply(401, "unauthorized");
      return reply(200, JSON.stringify(await sendDue(env, io, now)));
    }
    if (!ORIGINS.includes(origin)) return reply(403, "forbidden");
    if (Number(request.headers.get("content-length") || 0) > 4096) return reply(413, "too large");
    const text = await request.text();
    if (text.length > 4096) return reply(413, "too large");
    let b;
    try { b = JSON.parse(text); } catch { return reply(400, "bad request"); }
    if (action === "unsubscribe") {
      const e = pushEndpoint(b?.endpoint);
      if (!e) return reply(400, "bad request");
      await db(env, io, "DELETE", byEndpoint(e));
      return reply(204);
    }
    const rec = await validate(b);
    if (!rec) return reply(400, "bad request");
    // shortcut: count-then-insert can overshoot by the requests in flight; a DB trigger if the cap must be exact.
    if (await count(env, io, `&created_at=gt.${new Date(now - 3600e3).toISOString()}`) >= MAX_PER_HOUR || await count(env, io, "") >= MAX_ROWS) return reply(429, "busy");
    const { tz, ...row } = rec; // the zone only decides due_at and is not stored
    await db(env, io, "POST", "", { ...row, due_at: new Date(nextFriday(now, tz)).toISOString() }, "resolution=merge-duplicates"); // one per endpoint
    return reply(204);
  } catch (e) {
    console.error(e.message);
    return reply(500, "error");
  }
}

if (globalThis.Deno?.serve) Deno.serve((req) => handle(req, Deno.env.toObject()));
