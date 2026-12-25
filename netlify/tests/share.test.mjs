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

// A page with an output (#result, or [data-result]) on which finished() is watching. msg: a data-no-result element is in it.
const rig = (at = "id") => {
  const on = {}, events = [], out = { text: "Default", msg: false, err: false };
  let changed = () => {}, stopped = false;
  const inside = {}, el = (...is) => ({ closest: (s) => (s.split(", ").some((x) => is.includes(x)) ? {} : null) });
  const result = { get textContent() { return out.text; }, contains: (t) => t === inside,
    querySelector: (s) => ((s === "[data-no-result]" && out.msg) || (s === ".err" && out.err) ? {} : null) };
  finished({
    document: { getElementById: (id) => (at === "id" && id === "result" ? result : null), querySelector: (s) => (at === "data" && s === "[data-result]" ? result : null), addEventListener: (t, f) => { on[t] = f; } },
    MutationObserver: class { constructor(f) { changed = (records) => { if (!stopped) f(records); }; } observe() {} disconnect() { stopped = true; } },
    gtag: (...a) => events.push(a),
  });
  const fire = (type, target, more) => { on[type]?.({ type, target, ...more }); changed(); };
  return { events, out, inside, el, fire, changed: (records) => changed(records) };
};
const counted = [["event", "tool_result", { page_type: "tool", transport_type: "beacon" }]];

test("tool_result fires once, only after the visitor used the tool", () => {
  const r = rig();
  r.changed(); // default render
  r.fire("click", r.inside); // Copy inside the output
  r.fire("click", r.el()); // a tap on the page
  r.fire("input", r.el("input"), { isTrusted: false }); // set by a script
  assert.equal(r.events.length, 0);
  r.fire("click", r.el("button")); r.changed();
  assert.deepEqual(r.events, counted);
});
test("tool_result counts a negative verdict styled with class err", () => {
  const r = rig();
  r.out.err = true; r.out.text = "No: a 200 Wh power bank is refused.";
  r.fire("change", r.el("input"));
  assert.deepEqual(r.events, counted);
});
test("tool_result skips a data-no-result message and an empty output", () => {
  const r = rig();
  r.out.msg = true; r.fire("input", r.el("input"));
  r.out.msg = false; r.out.text = " "; r.changed();
  assert.equal(r.events.length, 0);
  r.out.text = "12 days left"; r.changed();
  assert.deepEqual(r.events, counted);
});
test("tool_result: clicks on the consent box and the share button are not use", () => {
  const r = rig();
  r.fire("click", r.el("button", ".ns-consent"));
  r.fire("click", r.el("button", "#share"));
  r.fire("click", r.el("button", "[data-share]"));
  assert.equal(r.events.length, 0);
});
test("tool_result: focusing a field before a late default render is not use", () => {
  const r = rig();
  r.fire("click", r.el("input")); r.fire("click", r.el("select")); r.changed();
  assert.equal(r.events.length, 0);
});
test("tool_result: 'Link copied' on a button in the output is not an answer", () => {
  const r = rig(), button = r.el("button"), label = { parentNode: button };
  r.out.msg = true; r.fire("change", r.el("input")); r.out.msg = false; // edited, not submitted
  r.changed([{ target: button }, { target: label }, { target: r.el("#share-status") }]);
  assert.equal(r.events.length, 0);
  r.changed([{ target: label }, { target: r.el() }]);
  assert.deepEqual(r.events, counted);
});
test("tool_result watches [data-result] where a page has no #result", () => {
  const r = rig("data");
  r.fire("change", r.el("select"));
  assert.deepEqual(r.events, counted);
  assert.match(read("country-card.html"), /id="card" data-result/);
});

// Each line (or the one after it) that writes a message which is not an answer marks it data-no-result.
const NO_ANSWER = {
  "day-count.js": ["Saved stays cleared", "The dates are not in this address", 'class="dc-big"'],
  "holidays.js": ["holiday list could not be loaded", "Choose a country first", "Checking holidays", "No dates listed for", "The holidays could not be loaded"],
  "currency.js": ["is not in today", "could not be loaded", 'class="dc-big"'],
  "es/convertidor-de-moneda.js": ["no está en las tasas", "No se pudieron cargar", 'class="dc-big"'],
  "power-bank-check.js": ["T.empty +", "T.errs[e.message]"],
  "layover.js": ["Enter a layover between", "did not load"],
  "country-card.js": ["did not load"],
  "carry-on-size.js": ["Enter length, width and height", "did not load"],
  "trip-app-cost-calculator.js": ["Pick at least one app", "p.textContent = e.message"],
  "es/presupuesto-viaje-dolar-tarjeta.js": ["Completá el presupuesto"],
  "packing-list.js": ["Reading the weather for"],
  "packing-list-pt.js": ["Lendo o clima de"],
  "pto-stretcher.js": ["Pick a country and enter", "esc(e.message)", "did not load"],
  "daylight.js": ["Pick a city and an end date"],
  "distance-between-cities.js": ["Pick two different cities"],
  "tourist-tax.js": ["p.textContent = e.message"],
  "esim-data-calculator.js": ["T.errs[e.message] ||"],
  "how-many-days.js": ["status.textContent = e.message"],
  "schengen-calculator.js": ["T.both +", "T.add +", "(T.errs || {})[e.message]"],
  "passport-validity.js": ["T.start ||", "textContent: e.message"],
  "pt/calculadora-iof-viagem.html": ["Informe o valor em reais.</p>", "Informe um valor em reais maior"],
};
test("every known message that is not an answer keeps data-no-result", () => {
  for (const [file, markers] of Object.entries(NO_ANSWER)) {
    const lines = read(file).split("\n");
    for (const m of markers) {
      const hits = lines.flatMap((l, i) => (l.includes(m) ? [l + (lines[i + 1] || "")] : []));
      assert.ok(hits.length, `${file}: "${m}" not found`);
      for (const h of hits) assert.match(h, /data-no-result/, `${file}: "${m}"`);
    }
  }
});

for (const [html, js] of [["schengen-calculator.html", "schengen-calculator.js"], ["carry-on-size.html", "carry-on-size.js"], ["trip-app-cost-calculator.html", "trip-app-cost-calculator.js"],
  ["es/presupuesto-viaje-dolar-tarjeta.html", "es/presupuesto-viaje-dolar-tarjeta.js"]]) test(`${html} loads share.js before its tool script`, () => {
  const h = read(html), sh = h.indexOf('src="/static/share.js" defer');
  assert.ok(sh > 0 && sh < h.indexOf(js.split("/").pop() + '"'));
});
