import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const { share, shareUrl, finished } = createRequire(import.meta.url)("../../static/share.js");

const mkBtn = () => { const span = { textContent: "Share this trip" }; return { span, getAttribute: (k) => ({ "data-share-text": "A trip", "data-copied": "Link copied" })[k] || null, querySelector: () => span }; };
const live = { textContent: "" };
const mkEnv = (nav) => { const events = [], timers = []; return { events, timers, location: { href: "https://nomadswipe.com/t/AbCdEf123456?utm_medium=x#h" }, document: { title: "Trip", getElementById: () => live }, navigator: nav, gtag: (...a) => events.push(a), setTimeout: (f) => timers.push(f) }; };

test("utm_source=share_sheet added, existing utm and hash handled", () => {
  assert.equal(shareUrl("https://nomadswipe.com/t/a?utm_medium=x#h"), "https://nomadswipe.com/t/a?utm_medium=x&utm_source=share_sheet");
});
test("a shared link keeps the #city- the text names, and no other hash", () => {
  const at = (hash) => new URL(shareUrl("https://nomadswipe.com/how-many-days.html?pace=slow" + hash)).hash;
  assert.equal(at("#city-buenos-aires"), "#city-buenos-aires");
  for (const hash of ["#city-", "#city-Lisbon", "#city-lisbon&x=1", "#trips=1_today_2027-01-01.2027-01-02", "#access_token=a"]) assert.equal(at(hash), "");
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

const { greet } = createRequire(import.meta.url)("../../static/share.js");
const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");

test("share text is the result's first line, else the button's own text; data-share-line wins", async () => {
  const run = async (first, attrs = {}) => {
    let arg; const env = mkEnv({ share: async (a) => { arg = a; } });
    env.document.querySelector = () => first && { textContent: first };
    await share(env, { getAttribute: (k) => ({ "data-share-text": "A tool", ...attrs })[k] || null });
    return arg.text;
  };
  assert.equal(await run("  100 USD =\n 88 EUR "), "100 USD = 88 EUR");
  assert.equal(await run(null), "A tool");
  assert.equal(await run("24 May to 23 May", { "data-share-line": "73 of 183 days." }), "73 of 183 days.");
});

test("a shared link shows the check-yours line above the result, any other visit does not", () => {
  const visit = (search, lang = "en", hash = "", opened) => {
    const added = [], result = { parentNode: { insertBefore: (p) => added.push(p) } };
    const performance = opened && { getEntriesByType: () => [{ name: opened }] };
    greet({ performance, location: { search, hash }, document: { documentElement: { lang }, getElementById: () => result, createElement: () => ({ setAttribute() {} }) } });
    return added.map((p) => p.textContent);
  };
  assert.deepEqual(visit("?a=1&utm_source=share_sheet"), ["A shared result. Change the details to check yours."]);
  assert.match(visit("?valor=10&utm_source=share_sheet", "pt-BR")[0], /compartilhado/);
  assert.deepEqual(visit("?a=1"), []);
  // no inputs, no line: tracking keys and a plain anchor do not count; a kept #city- and dates a head script already removed do
  assert.deepEqual(visit("?utm_source=share_sheet"), []);
  assert.deepEqual(visit("?utm_medium=x&utm_source=share_sheet&fbclid=abc", "en", "#result"), []);
  assert.equal(visit("?utm_source=share_sheet", "en", "#city-lisbon").length, 1);
  assert.equal(visit("?utm_source=share_sheet", "en", "", "https://nomadswipe.com/passport-validity.html?arrive=2027-01-01&utm_source=share_sheet").length, 1);
});

for (const [html, js] of [["jet-lag.html", "jet-lag.js"], ["day-count.html", "day-count.js"], ["currency.html", "currency.js"], ["packing-list.html", "packing-list.js"],
  ["pt/lista-de-mala.html", "packing-list-pt.js"], ["es/convertidor-de-moneda.html", "es/convertidor-de-moneda.js"]]) test(`${html} shares through share.js`, () => {
  const h = read(html), c = read(js);
  assert.ok(h.indexOf('src="/static/share.js"') > 0 && h.indexOf('src="/static/share.js"') < h.indexOf(js.split("/").pop() + '"'));
  assert.match(c, /data-share data-page-type="tool"/);
  assert.doesNotMatch(c, /navigator\.share/);
});

test("tool_result fires once, only for a real result after the visitor used the tool", () => {
  const on = {}, events = [], state = { text: "Default", err: false };
  let changed, stopped = 0;
  const inside = {}, field = {}, button = { closest: () => ({}) }, plain = { closest: () => null };
  const result = { get textContent() { return state.text; }, querySelector: () => (state.err ? {} : null), contains: (t) => t === inside };
  const env = {
    document: { getElementById: (id) => (id === "result" ? result : null), addEventListener: (t, f) => { on[t] = f; } },
    MutationObserver: class { constructor(f) { changed = () => { if (!stopped) f(); }; } observe() {} disconnect() { stopped++; } },
    gtag: (...a) => events.push(a),
  };
  finished(env);
  changed(); // default render
  on.click({ type: "click", target: inside }); changed(); // Copy inside the result
  on.click({ type: "click", target: plain }); changed(); // a tap on the page
  on.input({ type: "input", target: field, isTrusted: false }); changed(); // set by a script
  assert.equal(events.length, 0);
  on.click({ type: "click", target: button });
  state.err = true; changed();
  state.err = false; state.text = " "; changed();
  assert.equal(events.length, 0);
  state.text = "12 days left"; changed(); changed();
  assert.deepEqual(events, [["event", "tool_result", { page_type: "tool", transport_type: "beacon" }]]);
});
