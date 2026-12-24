// Run: node --test tests/push-reminder-function.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto as crypto } from "node:crypto";
import { handle, validate, pushEndpoint, nextFriday, encryptPayload, vapidHeader, sendDue, MAX_ROWS, MAX_PER_HOUR, MAX_PER_IP } from "../workers/push-reminder/index.js";

const b64u = (b) => Buffer.from(b).toString("base64url");
const un = (s) => new Uint8Array(Buffer.from(s, "base64url"));
const EP = "https://fcm.googleapis.com/fcm/send/abc";
const SECRET = "s".repeat(64);

test("RFC 8291 appendix A: our ciphertext is byte-identical", async () => {
  const asPub = un("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
  const jwk = { kty: "EC", crv: "P-256", x: b64u(asPub.slice(1, 33)), y: b64u(asPub.slice(33)) };
  const alg = { name: "ECDH", namedCurve: "P-256" };
  const keys = {
    privateKey: await crypto.subtle.importKey("jwk", { ...jwk, d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw" }, alg, false, ["deriveBits"]),
    publicKey: await crypto.subtle.importKey("raw", asPub, alg, true, []),
  };
  const sub = { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" };
  const out = await encryptPayload(sub, new TextEncoder().encode("When I grow up, I want to be a watermelon"), { keys, salt: un("DGv6ra1nlYgDCS1FRnbzlw") });
  assert.equal(b64u(out), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});

async function vapidEnv() {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { kp, env: {
    SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "service",
    VAPID_PUBLIC_KEY: b64u(await crypto.subtle.exportKey("raw", kp.publicKey)),
    VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey("jwk", kp.privateKey)).d,
  } };
}

test("VAPID header is an ES256 JWT for the push origin that verifies", async () => {
  const { kp, env } = await vapidEnv();
  const [, t, k] = /^vapid t=([^,]+), k=(.+)$/.exec(await vapidHeader(env, EP, 1_800_000_000_000));
  assert.equal(k, env.VAPID_PUBLIC_KEY);
  const [hd, bd, sig] = t.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(bd, "base64url")), { aud: "https://fcm.googleapis.com", exp: 1_800_043_200, sub: "https://nomadswipe.com" });
  assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, kp.publicKey, un(sig), new TextEncoder().encode(hd + "." + bd)));
});

test("push host allow list", () => {
  for (const ok of [EP, "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x", "https://db5p.notify.windows.com/w/?token=1"]) assert.ok(pushEndpoint(ok), ok);
  for (const bad of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.example/x", "https://evil.example/x", "https://127.0.0.1/x", "https://169.254.169.254/x",
    "https://fcm.googleapis.com:8443/x", "https://u:p@fcm.googleapis.com/x", "https://fcm.googleapis.com@evil.example/x", "https://notify.windows.com.evil.example/", "https://fcm.googleapis.com/" + "a".repeat(600), 5, undefined])
    assert.equal(pushEndpoint(bad), null, String(bad));
});

test("due time is Friday 17:00 local, across DST and half-hour zones", () => {
  const at = (iso, tz) => new Date(nextFriday(Date.parse(iso), tz)).toISOString();
  assert.equal(at("2026-12-08T10:00:00Z", "Europe/Lisbon"), "2026-12-11T17:00:00.000Z");
  assert.equal(at("2026-12-08T10:00:00Z", "Asia/Kolkata"), "2026-12-11T11:30:00.000Z");
  assert.equal(at("2026-12-11T16:59:00Z", "Europe/Lisbon"), "2026-12-11T17:00:00.000Z");
  assert.equal(at("2026-12-11T17:00:00Z", "Europe/Lisbon"), "2026-12-18T17:00:00.000Z");
  assert.equal(at("2027-03-27T12:00:00Z", "Europe/Lisbon"), "2027-04-02T16:00:00.000Z");
});

// fake PostgREST + fake push service behind one fetch
function world() {
  const rows = new Map(), pushes = [];
  const w = { rows, pushes, pushStatus: 201, fake: {}, secret: SECRET, vault: null };
  w.io = async (input, init) => {
    const u = new URL(input);
    if (u.hostname !== "db.test") { pushes.push({ url: input, init }); return new Response(null, { status: w.pushStatus }); }
    const q = u.searchParams;
    if (u.pathname.endsWith("/rpc/push_reminder_cron_ok")) return Response.json(JSON.parse(init.body).p_secret === w.secret);
    if (u.pathname.endsWith("/rpc/push_reminder_vapid")) return Response.json(w.vault ??= JSON.parse(init.body).p_new ?? null); // insert if absent
    const match = (r) => ["endpoint", "due_at", "created_at", "ip_hash"].every((c) => q.getAll(c).every((f) => {
      const [op, v] = [f.slice(0, f.indexOf(".")), f.slice(f.indexOf(".") + 1)];
      return op === "eq" ? r[c] === v : op === "lte" ? r[c] <= v : op === "lt" ? r[c] < v : r[c] > v;
    }));
    const hit = [...rows.values()].filter(match);
    if (init.method === "GET") {
      const n = w.fake[q.has("ip_hash") ? "ip" : q.has("created_at") ? "hour" : "total"] ?? hit.length;
      return Response.json(hit.slice(0, Number(q.get("limit") ?? 1000)), { headers: { "content-range": `0-0/${n}` } });
    }
    if (init.method === "DELETE") { hit.forEach((r) => rows.delete(r.endpoint)); return Response.json(hit); }
    const r = JSON.parse(init.body); // merge-duplicates and ignore-duplicates, like PostgREST
    if (!rows.has(r.endpoint)) rows.set(r.endpoint, r);
    else if (init.headers.Prefer.includes("merge")) Object.assign(rows.get(r.endpoint), r);
    return new Response(null, { status: 201 });
  };
  return w;
}
async function subscription(endpoint = EP) {
  const k = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  return { endpoint, keys: { p256dh: b64u(await crypto.subtle.exportKey("raw", k.publicKey)), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) } };
}
const post = (action, body, headers = { Origin: "https://nomadswipe.com" }) =>
  new Request("https://x.supabase.co/push-remind/" + action, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
const NOW = Date.parse("2026-12-08T10:00:00Z"), DUE = Date.parse("2026-12-11T18:07:00Z");

test("subscribe validates, stores one row per endpoint without the zone, unsubscribe removes it", async () => {
  const { env } = await vapidEnv(), w = world(), s = await subscription();
  const good = { subscription: s, url: "https://nomadswipe.com/go/play/result/jet-lag", tz: "Europe/Lisbon" };
  const status = async (req) => (await handle(req, env, w.io, NOW)).status;
  for (const bad of [{ url: "https://evil.example/" }, { tz: "Mars/Base" }, { tz: undefined }, { subscription: { ...s, endpoint: "https://evil.example/x" } }, { subscription: { ...s, keys: { ...s.keys, p256dh: b64u(new Uint8Array(65)) } } }])
    assert.equal(await validate({ ...good, ...bad }), null, JSON.stringify(bad));
  assert.equal(await status(post("subscribe", good, { Origin: "https://evil.example" })), 403);
  assert.equal(await status(post("subscribe", good, {})), 403);
  assert.equal(await status(post("subscribe", "x".repeat(5000))), 413);
  assert.equal(await status(post("subscribe", "{")), 400);
  assert.equal(w.rows.size, 0);
  assert.equal(await status(post("subscribe", good)), 204);
  assert.equal(await status(post("subscribe", good)), 204);
  assert.equal(w.rows.size, 1);
  assert.equal(w.rows.get(EP).due_at, "2026-12-11T17:00:00.000Z");
  assert.equal("tz" in w.rows.get(EP), false);
  assert.equal(await status(post("unsubscribe", { endpoint: EP })), 204);
  assert.equal(w.rows.size, 0);
});

const URL_X = "https://nomadswipe.com/go/play/result/x";
const from = (ip) => ({ Origin: "https://nomadswipe.com", "cf-connecting-ip": ip });
const stats = (o = {}) => ({ sent: 0, gone: 0, retry: 0, unknown: 0, failed: 0, ...o });

test("row cap and hourly cap answer 429 and store nothing", async () => {
  const { env } = await vapidEnv(), s = await subscription();
  for (const fake of [{ total: MAX_ROWS + 1 }, { hour: MAX_PER_HOUR + 1 }]) {
    const w = world();
    w.fake = fake;
    assert.equal((await handle(post("subscribe", { subscription: s, url: URL_X, tz: "UTC" }), env, w.io, NOW)).status, 429);
    assert.equal(w.rows.size, 0);
  }
});

test("per-IP cap holds under a parallel burst, stores only a hash, and frees up after an hour", async () => {
  const { env } = await vapidEnv(), w = world(), s = await subscription();
  const add = (i, ip, now = NOW) => handle(post("subscribe", { subscription: { ...s, endpoint: EP + i }, url: URL_X, tz: "UTC" }, from(ip)), env, w.io, now).then((r) => r.status);
  await Promise.all(Array.from({ length: 20 }, (_, i) => add(i, "203.0.113.9")));
  assert.ok(w.rows.size <= MAX_PER_IP, String(w.rows.size));
  w.rows.clear();
  for (let i = 0; i < MAX_PER_IP; i++) assert.equal(await add(i, "203.0.113.9"), 204);
  assert.equal(await add("over", "203.0.113.9"), 429);
  assert.equal(await add(0, "203.0.113.9"), 204); // the same browser again adds no row
  assert.equal(await add("other", "198.51.100.7"), 204);
  assert.equal(await add("later", "203.0.113.9", NOW + 3601e3), 204);
  assert.ok(!JSON.stringify([...w.rows.values()]).includes("203.0.113"));
  assert.match(w.rows.get(EP + 0).ip_hash, /^[\w-]{43}$/);
});

test("a capped caller's burst does not lock out others; an IPv6 /64 is one caller", async () => {
  const { env } = await vapidEnv(), w = world(), s = await subscription();
  const io = async (u, i) => { if (i.method === "DELETE") await new Promise((r) => setTimeout(r, 20)); return w.io(u, i); }; // rows over the cap linger a moment
  const add = (i, ip) => handle(post("subscribe", { subscription: { ...s, endpoint: EP + i }, url: URL_X, tz: "UTC" }, from(ip)), env, io, NOW).then((r) => r.status);
  for (let i = 0; i < MAX_PER_IP; i++) assert.equal(await add(i, `2001:db8:1:2::${i + 1}`), 204);
  assert.equal(await add("same64", "2001:db8:1:2:a:b:c:d"), 429);
  assert.equal(await add("next64", "2001:db8:1:3::1"), 204);
  const burst = Array.from({ length: 150 }, (_, i) => add("b" + i, "2001:db8:1:2::9"));
  const others = await Promise.all(Array.from({ length: 10 }, (_, i) => add("o" + i, "198.51.100." + i)));
  assert.deepEqual([...new Set(others)], [204]);
  assert.deepEqual([...new Set(await Promise.all(burst))], [429]);
});

test("send is refused without the exact secret; only the database check is asked", async () => {
  const { env } = await vapidEnv(), w = world(), asked = [];
  const io = (u, i) => { asked.push(new URL(u).pathname); return w.io(u, i); };
  for (const h of [{}, { "x-cron-secret": "" }, { "x-cron-secret": SECRET + "x" }, { "x-cron-secret": SECRET.slice(1) }, { "x-cron-secret": "s".repeat(500) }, { Authorization: "Bearer " + SECRET }])
    assert.equal((await handle(post("send", {}, h), env, io)).status, 401, JSON.stringify(h));
  assert.deepEqual([...new Set(asked)], ["/rest/v1/rpc/push_reminder_cron_ok"]);
});

test("GET /key makes the pair once, two first calls agree, the private half never leaves", async () => {
  const { env } = await vapidEnv(), w = world();
  const get = async () => (await handle(new Request("https://x.supabase.co/push-remind/key"), env, w.io)).text();
  const [a, b] = await Promise.all([get(), get()]);
  assert.equal(a, b);
  assert.equal(await get(), a);
  assert.deepEqual(Object.keys(JSON.parse(a)), ["key"]);
  assert.equal(JSON.parse(a).key, JSON.parse(w.vault).pub);
  assert.ok(!a.includes(JSON.parse(w.vault).d));
});

test("link allow list", async () => {
  const s = await subscription(), ok = async (url) => !!(await validate({ subscription: s, url, tz: "UTC" }));
  const play = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad";
  for (const u of [play, play + "&referrer=utm_source%3Dx", play + "&hl=en&utm_source=nomadswipe.com&utm_medium=get&referrer=utm_source%3Dy"]) assert.ok(await ok(u), u);
  for (const u of [play + "Evil", play + "&id=com.evil", play + "&referrer=a&id=com.evil", play + "#x", play + "&referrer=" + "a".repeat(400)]) assert.ok(!(await ok(u)), u);
});

test("send delivers once; 429/5xx is retried in the run and kept; dead and stale rows go", async () => {
  const { env } = await vapidEnv(), w = world(), s = await subscription();
  const add = () => handle(post("subscribe", { subscription: s, url: URL_X, tz: "Europe/Lisbon" }), env, w.io, NOW);
  const run = async (now) => (await handle(post("send", {}, { "x-cron-secret": SECRET }), env, w.io, now)).json();
  await add();
  assert.deepEqual(await run(NOW), stats());
  w.pushStatus = 503;
  assert.deepEqual(await run(DUE), stats({ retry: 1 }));
  assert.equal(w.pushes.length, 2); // tried twice within the run
  assert.equal(w.rows.size, 1);
  w.pushStatus = 201;
  assert.deepEqual(await run(DUE), stats({ sent: 1 }));
  assert.deepEqual(await run(DUE), stats());
  assert.equal(w.pushes.length, 3);
  assert.equal(w.pushes[2].init.redirect, "manual");
  assert.equal(w.pushes[2].init.headers["Content-Encoding"], "aes128gcm");
  await add(); w.pushStatus = 410;
  assert.deepEqual(await run(DUE), stats({ gone: 1 }));
  await add();
  assert.deepEqual(await run(DUE + 12 * 3600e3), stats()); // Saturday: deleted unsent
  assert.equal(w.rows.size, 0);
  assert.equal(w.pushes.length, 4);
});

test("a push that timed out is treated as sent", async () => {
  const { env } = await vapidEnv(), w = world();
  await seed(w, 1);
  let tried = 0;
  const io = (u, i) => new URL(u).hostname === "db.test" ? w.io(u, i) : (tried++, Promise.reject(new DOMException("timed out", "TimeoutError")));
  assert.deepEqual(await sendDue(env, io, DUE), stats({ unknown: 1 }));
  assert.deepEqual(await sendDue(env, io, DUE), stats());
  assert.equal(tried, 1);
});

test("two runs at once send each row once, with one VAPID signature per push origin per run", async () => {
  const { env } = await vapidEnv(), w = world();
  await seed(w, 30);
  await Promise.all([sendDue(env, w.io, DUE), sendDue(env, w.io, DUE)]);
  assert.equal(w.pushes.length, 30);
  assert.equal(new Set(w.pushes.map((p) => p.url)).size, 30);
  assert.ok(new Set(w.pushes.map((p) => p.init.headers.Authorization)).size <= 2);
});

test("a Vault failure claims nothing", async () => {
  const { env } = await vapidEnv(), w = world();
  await seed(w, 3);
  const io = (u, i) => u.includes("push_reminder_vapid") ? new Response("", { status: 500 }) : w.io(u, i);
  await assert.rejects(sendDue(env, io, DUE), /db POST 500/);
  assert.equal(w.rows.size, 3);
});

test("a second tap after 17:00 on Friday keeps this week's unsent reminder", async () => {
  const { env } = await vapidEnv(), w = world(), s = await subscription();
  const tap = (iso) => handle(post("subscribe", { subscription: s, url: URL_X, tz: "UTC" }), env, w.io, Date.parse(iso));
  await tap("2026-12-08T10:00:00Z");
  await tap("2026-12-11T18:00:00Z");
  assert.equal(w.rows.get(EP).due_at, "2026-12-11T17:00:00.000Z");
});

test("every zone: the first cron run (7 */6 * * *) after due is the same local Friday evening", () => {
  for (const tz of [...Intl.supportedValuesOf("timeZone"), "Etc/GMT+12", "Etc/GMT-14"]) {
    const local = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", hourCycle: "h23" });
    for (const week of ["2026-12-07", "2027-03-08", "2027-03-22", "2027-03-29", "2027-09-27", "2027-10-25", "2027-11-01"]) {
      const due = nextFriday(Date.parse(week + "T00:00:00Z"), tz), first = 7 * 60e3, every = 6 * 3600e3;
      const run = first + Math.ceil((due - first) / every) * every;
      assert.match(local.format(run), /^Fri,? (1[789]|2[0-3])/, `${tz} ${week} ${local.format(run)}`);
    }
  }
});

const seed = async (w, n, due_at = "2026-12-11T17:00:00.000Z") => {
  const { keys } = await subscription();
  for (let i = 0; i < n; i++) w.rows.set(EP + i, { endpoint: EP + i, ...keys, url: "https://nomadswipe.com/go/play/result/x", due_at });
};

test("finding 1: one caller cannot take the hourly cap from the next visitor", async () => {
  const { env } = await vapidEnv(), w = world(), s = await subscription();
  const send = (i, ip) => handle(post("subscribe", { subscription: { ...s, endpoint: EP + i }, url: "https://nomadswipe.com/go/play/result/x", tz: "UTC" },
    { Origin: "https://nomadswipe.com", "cf-connecting-ip": ip }), env, w.io, NOW);
  for (let i = 0; i < 100; i++) await send(i, "203.0.113.9");
  assert.equal((await send("visitor", "198.51.100.7")).status, 204);
});

test("finding 2: TTL ends with the local evening", async () => {
  const { env } = await vapidEnv(), w = world();
  await seed(w, 1);
  await handle(post("send", {}, { "x-cron-secret": SECRET }), env, w.io, Date.parse("2026-12-11T22:37:00Z"));
  assert.equal(w.pushes[0].init.headers.TTL, String(83 * 60));
});

test("finding 3: a database failure mid-run loses no row", async () => {
  const { env } = await vapidEnv(), w = world();
  await seed(w, 60);
  w.pushStatus = 503;
  let n = 0;
  const io = w.io;
  await handle(post("send", {}, { "x-cron-secret": SECRET }), env, async (u, i) => i.method === "DELETE" && u.includes("endpoint=") && ++n === 45 ? new Response("", { status: 503 }) : io(u, i), DUE);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(w.rows.size, 60);
});
