// Run: node --test tests/push-reminder-function.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto as crypto } from "node:crypto";
import { handle, validate, pushEndpoint, nextFriday, encryptPayload, vapidHeader, MAX_ROWS, MAX_PER_HOUR } from "../workers/push-reminder/index.js";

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
    SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "service", PUSH_CRON_SECRET: SECRET,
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
  const w = { rows, pushes, pushStatus: 201, fake: {} };
  w.io = async (input, init) => {
    const u = new URL(input);
    if (u.hostname !== "db.test") { pushes.push({ url: input, init }); return new Response(null, { status: w.pushStatus }); }
    const q = u.searchParams;
    const match = (r) => ["endpoint", "due_at", "created_at"].every((c) => q.getAll(c).every((f) => {
      const [op, v] = [f.slice(0, f.indexOf(".")), f.slice(f.indexOf(".") + 1)];
      return op === "eq" ? r[c] === v : op === "lte" ? r[c] <= v : op === "lt" ? r[c] < v : r[c] > v;
    }));
    const hit = [...rows.values()].filter(match);
    if (init.method === "GET") {
      const n = w.fake[q.has("created_at") ? "hour" : "total"] ?? hit.length;
      return Response.json(hit.slice(0, Number(q.get("limit"))), { headers: { "content-range": `0-0/${n}` } });
    }
    if (init.method === "DELETE") { hit.forEach((r) => rows.delete(r.endpoint)); return Response.json(hit); }
    for (const r of [JSON.parse(init.body)].flat()) rows.set(r.endpoint, { created_at: new Date().toISOString(), ...r });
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

test("row cap and hourly cap answer 429 and store nothing", async () => {
  const { env } = await vapidEnv(), s = await subscription();
  for (const fake of [{ total: MAX_ROWS }, { hour: MAX_PER_HOUR }]) {
    const w = world();
    w.fake = fake;
    assert.equal((await handle(post("subscribe", { subscription: s, url: "https://nomadswipe.com/go/play/result/x", tz: "UTC" }), env, w.io, NOW)).status, 429);
    assert.equal(w.rows.size, 0);
  }
});

test("send is refused without the exact secret, and when none is configured", async () => {
  const { env } = await vapidEnv(), w = world();
  w.io = async () => assert.fail("nothing may be touched");
  for (const h of [{}, { "x-cron-secret": "" }, { "x-cron-secret": SECRET + "x" }, { "x-cron-secret": SECRET.slice(1) }, { Authorization: "Bearer " + SECRET }])
    assert.equal((await handle(post("send", {}, h), env, w.io)).status, 401, JSON.stringify(h));
  assert.equal((await handle(post("send", {}, { "x-cron-secret": "" }), { ...env, PUSH_CRON_SECRET: undefined }, w.io)).status, 401);
});

test("send delivers a due row once, keeps a 503 for later, drops dead and stale rows", async () => {
  const { env } = await vapidEnv(), w = world(), s = await subscription();
  const add = () => handle(post("subscribe", { subscription: s, url: "https://nomadswipe.com/go/play/result/x", tz: "Europe/Lisbon" }), env, w.io, NOW);
  const run = async (now) => (await handle(post("send", {}, { "x-cron-secret": SECRET }), env, w.io, now)).json();
  await add();
  assert.deepEqual(await run(NOW), { sent: 0, gone: 0, retry: 0 });
  assert.equal(w.rows.size, 1);
  w.pushStatus = 503;
  assert.deepEqual(await run(DUE), { sent: 0, gone: 0, retry: 1 });
  assert.equal(w.rows.size, 1);
  w.pushStatus = 201;
  assert.deepEqual(await run(DUE), { sent: 1, gone: 0, retry: 0 });
  assert.equal(w.rows.size, 0);
  assert.deepEqual(await run(DUE), { sent: 0, gone: 0, retry: 0 });
  assert.equal(w.pushes.length, 2);
  assert.equal(w.pushes[1].init.redirect, "manual");
  assert.equal(w.pushes[1].init.headers["Content-Encoding"], "aes128gcm");
  await add(); w.pushStatus = 410;
  assert.deepEqual(await run(DUE), { sent: 0, gone: 1, retry: 0 });
  assert.equal(w.rows.size, 0);
  await add();
  assert.deepEqual(await run(DUE + 12 * 3600e3), { sent: 0, gone: 0, retry: 0 }); // Saturday: deleted unsent
  assert.equal(w.rows.size, 0);
  assert.equal(w.pushes.length, 3);
});
