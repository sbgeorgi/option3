// "Remind me Friday" sender (B23c2f7): Supabase edge function `push-remind` (Deno). Deploy with verify_jwt=false; see README.md.
// POST /subscribe and /unsubscribe are public (nomadswipe.com origin); POST /send is for the pg_cron job only (x-cron-secret).
// One encrypted Web Push per subscription on Friday evening in its own zone; the row is deleted as it is sent.
// GET /key returns the VAPID public key. Env: only SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (set by Supabase). The VAPID pair
// and the cron secret live in Vault, reached through the SQL functions of the web_push_reminders migration.

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const enc = new TextEncoder();
const P256 = { name: "ECDH", namedCurve: "P-256" };

const ORIGINS = ["https://nomadswipe.com", "https://www.nomadswipe.com"];
// The browser push services. We POST to whatever is stored, so nothing else may be stored (no SSRF).
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
const LINK = /^https:\/\/(nomadswipe\.com\/go\/play\/[a-z0-9]{2,12}\/[a-z0-9-]{1,80}$|play\.google\.com\/store\/apps\/details\?id=com\.gchertkov\.SwipeNomad(&(hl|gl|referrer|utm_[a-z]{1,10})=[\w%.~+-]*){0,8}$)/;
const MESSAGE = { title: "NomadSwipe", body: "It is Friday. Open your trip on your phone and plan the weekend." };

// shortcut: 500 keeps a full run inside the edge CPU limit (2000 rows cost 3 s of CPU); raise after measuring the deployed function.
export const MAX_ROWS = 500; // waiting reminders
export const MAX_PER_HOUR = 100; // new reminders, all callers together
export const MAX_PER_IP = 5; // new reminders per caller per hour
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
    if (!endpoint || typeof b.url !== "string" || b.url.length > 400 || !LINK.test(b.url)) return null;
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
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: "https://nomadswipe.com" })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(head + "." + body)); // WebCrypto gives raw r||s, as JWS wants
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${env.VAPID_PUBLIC_KEY}`;
}

// ---- storage: table web_push_reminders and the Vault functions, over PostgREST with the service role ----
async function rest(env, io, method, path, body, prefer) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await io(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    method, body: body && JSON.stringify(body),
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(prefer && { Prefer: prefer }) }
  });
  if (!r.ok) throw new Error(`db ${method} ${r.status}`);
  return r;
}
const db = (env, io, method, query, body, prefer) => rest(env, io, method, `web_push_reminders${query}`, body, prefer);
const rpc = async (env, io, name, args) => (await rest(env, io, "POST", `rpc/${name}`, args)).json();
const count = async (env, io, filter) => {
  const n = Number((await db(env, io, "GET", `?select=due_at&limit=1${filter}`, undefined, "count=exact")).headers.get("content-range")?.split("/")[1]);
  if (!Number.isFinite(n)) throw new Error("db count");
  return n;
};
const byEndpoint = (e) => `?endpoint=eq.${encodeURIComponent(e)}`;

// The VAPID pair is made on first need. The RPC inserts only if absent and returns what is stored, so two first calls agree.
async function vapidKeys(env, io) {
  let stored = await rpc(env, io, "push_reminder_vapid", {});
  if (!stored) {
    const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
    const pair = { pub: b64u(await crypto.subtle.exportKey("raw", k.publicKey)), d: (await crypto.subtle.exportKey("jwk", k.privateKey)).d };
    stored = await rpc(env, io, "push_reminder_vapid", { p_new: JSON.stringify(pair) });
  }
  const { pub, d } = JSON.parse(stored);
  return { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: d };
}

// Claim (delete) before sending, so overlapping runs cannot send twice. A row goes back at once unless the push may have arrived.
export async function sendDue(env, io = fetch, now = Date.now()) {
  const due = `due_at=lte.${new Date(now).toISOString()}`;
  const stats = { sent: 0, gone: 0, retry: 0, unknown: 0, failed: 0 };
  const started = Date.now();
  await db(env, io, "DELETE", `?due_at=lt.${new Date(now - STALE_MS).toISOString()}`);
  const rows = await (await db(env, io, "GET", `?select=endpoint&${due}&order=due_at&limit=1000`)).json();
  if (!rows.length) return stats;
  const keys = await vapidKeys(env, io); // before any claim: a Vault failure must not touch a row
  const heads = new Map(); // one VAPID signature per push origin per run
  const auth = (endpoint) => {
    const o = new URL(endpoint).origin;
    if (!heads.has(o)) heads.set(o, vapidHeader(keys, endpoint, now));
    return heads.get(o);
  };
  const one = async ({ endpoint }) => {
    let row;
    try { [row] = await (await db(env, io, "DELETE", `${byEndpoint(endpoint)}&${due}`, undefined, "return=representation")).json(); }
    catch { stats.failed++; return; } // still in the table
    if (!row || !pushEndpoint(row.endpoint)) return;
    let status = 503; // stays 503 (put back) if the request cannot even be built
    try {
      const body = await encryptPayload(row, enc.encode(JSON.stringify({ ...MESSAGE, url: row.url })));
      const ttl = Math.max(0, Math.floor((Date.parse(row.due_at) + STALE_MS - now) / 1000));
      const headers = { Authorization: await auth(row.endpoint), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(ttl) };
      for (let tries = 0; tries < 2 && (tries === 0 || status === 429 || status >= 500); tries++) {
        if (tries) await new Promise((r) => setTimeout(r, 500));
        try { status = (await io(row.endpoint, { method: "POST", body, headers, redirect: "manual", signal: AbortSignal.timeout(5000) })).status; }
        catch { status = 0; } // timeout or broken connection: it may have been delivered, never send again
      }
    } catch {}
    if (status === 0) stats.unknown++;
    else if (status >= 200 && status < 300) stats.sent++;
    else if (status === 401 || status === 403 || status === 429 || status >= 500) {
      try { await db(env, io, "POST", "", row, "resolution=ignore-duplicates"); stats.retry++; }
      catch { stats.failed++; }
    } else stats.gone++;
  };
  // shortcut: stops claiming after about 100 s (edge wall limit 150 s); the rest wait for the next run.
  for (let i = 0; i < rows.length && Date.now() - started < 100e3; i += 20) await Promise.all(rows.slice(i, i + 20).map(one));
  return stats;
}

// Salted with a key only the function has, so the stored value cannot be turned back into an address.
// cf-connecting-ip is written by the Cloudflare edge in front of the function and a forged one is refused with 403 (checked live 2026-12-24).
async function ipHash(request, env) {
  let ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",").pop().trim() || "unknown";
  if (ip.includes(":") && !ip.includes(".")) { // one IPv6 line owns a whole /64: cap that, not each address
    const [head, tail] = ip.split("::");
    ip = [...head.split(":"), ...(tail === undefined ? [] : ["0", "0", "0", "0"])].slice(0, 4).join(":");
  }
  return b64u(await crypto.subtle.digest("SHA-256", enc.encode(`${env.SUPABASE_SERVICE_ROLE_KEY}|${ip}`)));
}

// Store first, count second, take back if over: parallel requests then cannot slip past a cap together.
async function save(request, env, io, rec, now) {
  const { tz, ...row } = rec; // the zone only decides due_at and is not stored
  const [old] = await (await db(env, io, "GET", `${byEndpoint(row.endpoint)}&select=due_at`)).json();
  if (old) { // the same browser tapping again adds no row; a due but unsent reminder keeps this Friday
    const was = Date.parse(old.due_at);
    const due = was <= now && was >= now - STALE_MS ? was : nextFriday(now, tz);
    await db(env, io, "POST", "", { ...row, due_at: new Date(due).toISOString() }, "resolution=merge-duplicates");
    return true;
  }
  const hash = await ipHash(request, env), lastHour = `&created_at=gt.${new Date(now - 3600e3).toISOString()}`;
  const fromIp = () => count(env, io, `&ip_hash=eq.${hash}${lastHour}`);
  if (await fromIp() >= MAX_PER_IP) return false; // no insert: a capped caller's burst must not fill the hourly cap for others
  await db(env, io, "POST", "", { ...row, ip_hash: hash, created_at: new Date(now).toISOString(), due_at: new Date(nextFriday(now, tz)).toISOString() }, "resolution=merge-duplicates");
  let ok = false;
  try {
    ok = await fromIp() <= MAX_PER_IP
      && await count(env, io, lastHour) <= MAX_PER_HOUR && await count(env, io, "") <= MAX_ROWS;
  } finally {
    if (!ok) await db(env, io, "DELETE", byEndpoint(row.endpoint));
  }
  return ok;
}

export async function handle(request, env, io = fetch, now = Date.now()) {
  const origin = request.headers.get("Origin");
  const h = { "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0], "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" };
  const reply = (status, body = null) => new Response(body, { status, headers: h });
  const action = new URL(request.url).pathname.split("/").pop();
  if (request.method === "OPTIONS") return reply(204);
  if (request.method !== (action === "key" ? "GET" : "POST") || !["key", "subscribe", "unsubscribe", "send"].includes(action)) return reply(404, "not found");
  try {
    if (action === "key") return reply(200, JSON.stringify({ key: (await vapidKeys(env, io)).VAPID_PUBLIC_KEY }));
    if (action === "send") {
      const got = request.headers.get("x-cron-secret") || "";
      // compared inside the database, as digests: the function never holds the secret
      if (got.length < 32 || got.length > 200 || (await rpc(env, io, "push_reminder_cron_ok", { p_secret: got })) !== true) return reply(401, "unauthorized");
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
    return (await save(request, env, io, rec, now)) ? reply(204) : reply(429, "busy");
  } catch (e) {
    console.error(e.message); // only our own "db <method> <status>" or a runtime message, never a key
    return reply(500, "error");
  }
}

if (globalThis.Deno?.serve) Deno.serve((req) => handle(req, Deno.env.toObject()));
