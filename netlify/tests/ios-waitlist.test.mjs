import test from "node:test";
import assert from "node:assert/strict";
import handler, { config } from "../edge-functions/ios-waitlist.js";

const URL_ = "https://nomadswipe.com/api/ios-waitlist";
const ADDR = "reader@example.com";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1";
const FORM = { "content-type": "application/x-www-form-urlencoded" };

// Fakes fetch: join answers `join`, anything else answers ok; records every call.
async function run({ method = "POST", headers = {}, body, join = "ok", http = 200, throws = false } = {}) {
  const real = globalThis.fetch, calls = [], pending = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url: String(url), body: JSON.parse(opts.body) });
    if (throws) throw new Error("boom");
    return { ok: http < 300, status: http, json: async () => join };
  };
  try {
    const req = new Request(URL_, { method, headers: { origin: "https://nomadswipe.com", "user-agent": UA, ...headers }, body });
    const res = await handler(req, { waitUntil: (p) => pending.push(p) });
    await Promise.all(pending);
    return { res, calls, rpcs: calls.map((c) => c.url.split("/rpc/")[1]) };
  } finally { globalThis.fetch = real; }
}
const form = (o) => new URLSearchParams(o).toString();

test("POST only", async () => {
  const { res, calls } = await run({ method: "GET" });
  assert.equal(res.status, 405);
  assert.equal(calls.length, 0);
});

test("cross-origin 403", async () => {
  for (const headers of [{ origin: "https://evil.example" }, { origin: "null" }]) {
    const { res, calls } = await run({ headers: { ...FORM, ...headers }, body: form({ email: ADDR }) });
    assert.equal(res.status, 403);
    assert.equal(calls.length, 0);
  }
  // no origin: sec-fetch-site decides
  const mk = (h) => run({ headers: { ...FORM, origin: "", ...h }, body: form({ email: ADDR }) });
  assert.equal((await mk({})).res.status, 403);
  assert.equal((await mk({ "sec-fetch-site": "cross-site" })).res.status, 403);
  assert.equal((await mk({ "sec-fetch-site": "same-origin" })).res.status, 303);
});

test("honeypot ok without RPC", async () => {
  const { res, calls } = await run({ headers: FORM, body: form({ email: ADDR, ns_hp: "x" }) });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/iphone.html#w-ok");
  assert.equal(calls.length, 0);
  const j = await run({ headers: { ...FORM, accept: "application/json" }, body: form({ email: ADDR, ns_hp: "x" }) });
  assert.deepEqual(await j.res.json(), { status: "ok" });
  assert.equal(j.calls.length, 0);
});

test("303 to /iphone.html#w-<status> for forms, JSON for fetch", async () => {
  for (const [join, code] of [["ok", 200], ["invalid", 422], ["full", 429]]) {
    const f = await run({ headers: FORM, body: form({ email: ADDR, src: "x-y" }), join });
    assert.equal(f.res.status, 303);
    assert.equal(f.res.headers.get("location"), "/iphone.html#w-" + join);
    assert.equal(f.res.headers.get("cache-control"), "no-store");
    const j = await run({ headers: { ...FORM, accept: "application/json, text/plain" }, body: form({ email: ADDR, src: "x-y" }), join });
    assert.equal(j.res.status, code);
    assert.deepEqual(await j.res.json(), { status: join });
    assert.equal(j.res.headers.get("cache-control"), "no-store");
  }
  const err = await run({ headers: FORM, body: form({ email: ADDR }), http: 500 });
  assert.equal(err.res.headers.get("location"), "/iphone.html#w-error");
  const jerr = await run({ headers: { ...FORM, accept: "application/json" }, body: form({ email: ADDR }), throws: true });
  assert.equal(jerr.res.status, 503);
  assert.deepEqual(await jerr.res.json(), { status: "error" });
  const odd = await run({ headers: FORM, body: form({ email: ADDR }), join: "constructor" });
  assert.equal(odd.res.headers.get("location"), "/iphone.html#w-error");
  const bad = await run({ headers: FORM, body: form({ email: "not an address" }) });
  assert.equal(bad.res.headers.get("location"), "/iphone.html#w-invalid");
  assert.equal(bad.calls.length, 0);
});

test("live answer: JSON 200, form 303 without fragment, nothing counted", async () => {
  const j = await run({ headers: { ...FORM, accept: "application/json" }, body: form({ email: ADDR, src: "x-y" }), join: "live" });
  assert.equal(j.res.status, 200);
  assert.deepEqual(await j.res.json(), { status: "live" });
  assert.deepEqual(j.rpcs, ["ns_ios_waitlist_join"]);
  const f = await run({ headers: FORM, body: form({ email: ADDR, src: "x-y" }), join: "live" });
  assert.equal(f.res.status, 303);
  assert.equal(f.res.headers.get("location"), "/iphone.html");
  assert.deepEqual(f.rpcs, ["ns_ios_waitlist_join"]);
});

test("join calls the RPC, counts ios-join for ok only, JSON body works", async () => {
  const r = await run({ headers: { "content-type": "application/json" }, body: JSON.stringify({ email: ` ${ADDR} `, src: "x-y" }) });
  assert.deepEqual(r.rpcs, ["ns_ios_waitlist_join", "ns_count"]);
  assert.deepEqual(r.calls[0].body, { p_email: ADDR, p_src: "x-y" });
  assert.deepEqual(r.calls[1].body, { p_slug: "x-y", p_what: "ios-join", p_device: "ios" });
  assert.deepEqual((await run({ headers: FORM, body: form({ email: ADDR }), join: "full" })).rpcs, ["ns_ios_waitlist_join"]);
  for (const h of [{ "sec-gpc": "1" }, { dnt: "1" }])
    assert.deepEqual((await run({ headers: { ...FORM, ...h }, body: form({ email: ADDR }) })).rpcs, ["ns_ios_waitlist_join"]);
});

test("leave", async () => {
  const r = await run({ headers: { ...FORM, accept: "application/json" }, body: form({ email: ADDR, action: "leave" }) });
  assert.deepEqual(r.rpcs, ["ns_ios_waitlist_leave"]);
  assert.deepEqual(await r.res.json(), { status: "left" });
  const f = await run({ headers: FORM, body: form({ email: ADDR, action: "leave" }) });
  assert.equal(f.res.headers.get("location"), "/iphone.html#w-left");
});

test("email never in Location", async () => {
  const email = "a.b+tag@example.com";
  for (const [join, http] of [["ok", 200], ["invalid", 200], ["full", 200], ["ok", 500]]) {
    const { res } = await run({ headers: FORM, body: form({ email, src: "x-y", action: "join" }), join, http });
    const loc = res.headers.get("location");
    assert.ok(!decodeURIComponent(loc).includes("example.com") && !loc.includes("tag"), loc);
  }
});

test("bad src becomes direct", async () => {
  for (const src of ["Bad Src", "x_y", "a".repeat(81), "", "../x"]) {
    const r = await run({ headers: FORM, body: form({ email: ADDR, src }) });
    assert.equal(r.calls[0].body.p_src, "direct", src);
    assert.equal(r.calls[1].body.p_slug, "direct", src);
  }
  assert.equal((await run({ headers: FORM, body: form({ email: ADDR }) })).calls[0].body.p_src, "direct");
});

test("config", () => { assert.deepEqual(config, { path: "/api/ios-waitlist", onError: "bypass" }); });
