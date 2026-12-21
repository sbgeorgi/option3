import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const { share, shareUrl } = createRequire(import.meta.url)("../../static/share.js");

const mkBtn = () => { const span = { textContent: "Share this trip" }; return { span, getAttribute: (k) => ({ "data-share-text": "A trip", "data-copied": "Link copied" })[k] || null, querySelector: () => span }; };
const live = { textContent: "" };
const mkEnv = (nav) => { const events = [], timers = []; return { events, timers, location: { href: "https://nomadswipe.com/t/AbCdEf123456?utm_medium=x#h" }, document: { title: "Trip", getElementById: () => live }, navigator: nav, gtag: (...a) => events.push(a), setTimeout: (f) => timers.push(f) }; };

test("utm_source=share_sheet added, existing utm and hash handled", () => {
  assert.equal(shareUrl("https://nomadswipe.com/t/a?utm_medium=x#h"), "https://nomadswipe.com/t/a?utm_medium=x&utm_source=share_sheet");
});
test("navigator.share present: native sheet + share_tap native", async () => {
  let arg; const env = mkEnv({ share: async (a) => { arg = a; } });
  await share(env, mkBtn());
  assert.deepEqual(arg, { title: "Trip", text: "A trip", url: "https://nomadswipe.com/t/AbCdEf123456?utm_medium=x&utm_source=share_sheet" });
  assert.deepEqual(env.events[0], ["event", "share_tap", { page_type: "trip", method: "native", transport_type: "beacon" }]);
});
test("navigator.share absent: clipboard copy, Link copied then restored, share_tap copy", async () => {
  let copied; const env = mkEnv({ clipboard: { writeText: async (u) => { copied = u; } } }), b = mkBtn();
  await share(env, b);
  assert.match(copied, /utm_source=share_sheet$/);
  assert.equal(b.span.textContent, "Link copied"); assert.equal(live.textContent, "Link copied");
  env.timers[0](); assert.equal(b.span.textContent, "Share this trip"); assert.equal(live.textContent, "");
  assert.equal(env.events[0][2].method, "copy");
});

test("navigator.share rejects (not cancel): falls back to copy", async () => {
  let copied; const env = mkEnv({ share: async () => { throw Object.assign(new Error("x"), { name: "NotAllowedError" }); }, clipboard: { writeText: async (u) => { copied = u; } } });
  await share(env, mkBtn()); assert.ok(copied);
});
test("demo.js carries navigator.share and the city share_tap", () => {
  const d = readFileSync(new URL("../../demo.js", import.meta.url), "utf8");
  assert.match(d, /navigator\.share/); assert.match(d, /page_type: 'city'/);
});

for (const p of ["t", "es/t", "pt/t"]) test(`${p}/index.html loads consent.js before share.js, has a polite live region and no inline style on the button`, () => {
  const h = readFileSync(new URL(`../../${p}/index.html`, import.meta.url), "utf8");
  const c = h.indexOf('src="/static/consent.js"'), sh = h.indexOf('src="/static/share.js"');
  assert.ok(c > -1 && sh > c);
  assert.match(h, /id="share-status"[^>]*aria-live="polite"/);
  assert.doesNotMatch(h.match(/<button[^>]*id="share"[^>]*>/)[0], /style=/);
});
