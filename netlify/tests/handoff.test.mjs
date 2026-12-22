// Run: node --test netlify/tests/handoff.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import handler, { validate, link, config } from "../edge-functions/handoff.js";

const req = (body, ip) => new Request("https://nomadswipe.com/api/handoff", { method: "POST", headers: { origin: "https://nomadswipe.com", "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });

test("validate: email, src allow-list, city", () => {
  assert.equal(validate(null), null);
  assert.equal(validate({ email: "nope" }), null);
  assert.equal(validate({ email: "a@b" }), null);
  assert.equal(validate({ email: "a".repeat(250) + "@x.com" }), null);
  assert.deepEqual(validate({ email: " me@example.com ", src: "get", city: "  Lisbon " }), { email: "me@example.com", src: "get", city: "Lisbon" });
  assert.equal(validate({ email: "me@example.com", src: "evil<script>" }).src, "other");
  assert.equal(validate({ email: "me@example.com", city: "x".repeat(200) }).city.length, 80);
  assert.equal(link("São Paulo & <b>"), "https://nomadswipe.com/go/app?src=email_form&city=S%C3%A3o%20Paulo%20%26%20%3Cb%3E");
});

test("handler: 400 invalid, 503 without key, one Resend call with escaped city, key never in body", async () => {
  assert.equal(config.path, "/api/handoff");
  assert.equal((await handler(req("not json"), {})).status, 400);
  assert.equal((await handler(req({ email: "bad" }), {})).status, 400);
  assert.equal((await handler(req({ email: "me@example.com" }), {})).status, 503);
  globalThis.Deno = { env: { get: (k) => (k === "RESEND_API_KEY" ? "re_test_dummy" : undefined) } };
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, opts) => { calls.push({ url: String(url), opts }); return { ok: true, status: 200, json: async () => ({}) }; };
  try {
    const res = await handler(req({ email: "me@example.com", src: "home", city: "<b>Rome</b>" }), { waitUntil() {}, ip: "1.1.1.1" });
    assert.equal(res.status, 200);
    const mail = calls.find((c) => c.url === "https://api.resend.com/emails");
    assert.equal(calls.filter((c) => c.url.includes("resend")).length, 1);
    const b = JSON.parse(mail.opts.body);
    assert.deepEqual(b.to, ["me@example.com"]);
    assert.ok(b.html.includes("&#60;b&#62;Rome&#60;/b&#62;") && !b.html.includes("<b>Rome"));
    assert.ok(b.text.includes("/go/app?src=email_form&city=%3Cb%3ERome%3C%2Fb%3E"));
    const count = calls.find((c) => c.url.endsWith("/rpc/ns_count"));
    assert.ok(count && !count.opts.body.includes("example.com")); // the address never reaches the count
  } finally { globalThis.fetch = real; delete globalThis.Deno; }
});
