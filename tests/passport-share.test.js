// Run: node --test tests/passport-share.test.js
// Both language pages' own scripts, in each page's order, on a stub DOM: passport expiry and issue dates never reach the link, the share text or Analytics.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const PAGES = [
  { file: "passport-validity.html", lang: "en", passes: /passes/, line: "Passport check for our trip: enter your own passport dates.", hello: /your own passport dates/ },
  { file: "pt/validade-do-passaporte.html", lang: "pt-BR", passes: /: atende/, line: "Validade do passaporte para a nossa viagem: informe as datas do seu passaporte.", hello: /datas do seu passaporte/ },
];
const EXPIRY = "2031-07-19", ISSUED = "2021-07-20";
const NEVER = /2031|2021|expiry|issued|validade=|emissao/i;

for (const PAGE of PAGES) {
const html = read(PAGE.file);
const URL_ = "https://nomadswipe.com/" + PAGE.file;

// Sync head scripts first, then the deferred ones in document order, then DOMContentLoaded.
const order = [...html.matchAll(/<script (?:defer )?src="([^"]+)"( defer)?/g)]
  .map((m) => ({ src: m[1].replace(/^\//, ""), defer: !!m[2] || /<script defer/.test(m[0]) }))
  .filter((s) => !s.src.startsWith("static/ns/"));
const scripts = [...order.filter((s) => !s.defer), ...order.filter((s) => s.defer)].map((s) => s.src);

function open(address) {
  const addresses = [], ready = [], clicks = [], shared = [], copied = [], els = {};
  const location = {};
  const go = (u) => {
    const x = new URL(u, location.href || "https://nomadswipe.com/");
    Object.assign(location, { href: x.href, origin: x.origin, pathname: x.pathname, search: x.search, hash: x.hash, hostname: x.hostname });
  };
  go(address);
  const element = (id) => ({
    id, attrs: {}, on: {}, value: "", type: "date", tagName: "INPUT", textContent: "", innerHTML: "",
    getAttribute(n) { return n in this.attrs ? this.attrs[n] : null; },
    setAttribute(n, v) { this.attrs[n] = String(v); },
    addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); },
    querySelector: () => null, closest: () => null, appendChild: (c) => c,
    fire(t) { (this.on[t] || []).forEach((f) => f()); },
  });
  ["expiry", "issued", "arrive", "depart", "result", "share"].forEach((id) => { els[id] = element(id); });
  // The button's attributes as the page has them.
  const tag = html.match(/<button[^>]*id="share"[^>]*>/)[0];
  for (const a of tag.matchAll(/([a-z-]+)="([^"]*)"/g)) els.share.attrs[a[1]] = a[2];
  els.result.parentNode = { insertBefore: (p) => { els[p.id] = p; } };
  const document = {
    title: "Passport Validity Checker", referrer: "", readyState: "loading", cookie: "",
    documentElement: Object.assign(element("html"), { lang: PAGE.lang, classList: { add() {}, remove() {} }, style: { setProperty() {}, removeProperty() {} } }),
    head: { appendChild() {} }, body: element("body"),
    getElementById: (id) => els[id] || null,
    querySelector: () => null, querySelectorAll: () => [],
    createElement: (t) => element(t),
    addEventListener: (t, f) => { if (t === "DOMContentLoaded") ready.push(f); if (t === "click") clicks.push(f); },
  };
  const window = {
    location, document, URL, URLSearchParams,
    performance: { getEntriesByType: () => [{ name: address }] }, // share.js reads the address as opened
    history: { replaceState: (s, t, u) => { go(u); addresses.push(location.href); } },
    navigator: { share: async (d) => { shared.push(d); }, clipboard: { writeText: async (t) => { copied.push(t); } }, language: "en" },
    localStorage: { getItem: (k) => (k === "ns_consent" ? "granted" : null), setItem() {} },
    addEventListener() {}, setTimeout: () => 0, clearTimeout() {},
  };
  window.window = window;
  vm.createContext(window);
  const strings = html.match(/<script>\s*(window\.PASSPORT_I18N[\s\S]*?)<\/script>/); // the page's inline translations
  if (strings) vm.runInContext(strings[1], window);
  scripts.forEach((src) => {
    vm.runInContext(read(src), window, { filename: src });
    if (src === "static/consent.js") assert.ok(window.dataLayer.some((a) => a[0] === "config"), "Analytics loaded");
  });
  ready.forEach((f) => f());
  const type = (id, v) => { els[id].value = v; els[id].fire("input"); els[id].fire("change"); };
  const click = () => clicks.forEach((f) => f({ target: { closest: (s) => (/#share/.test(s) ? els.share : null) } }));
  // Everything Analytics can see: queued gtag calls plus the address it reads at any point.
  const analytics = () => JSON.stringify(Array.from(window.dataLayer, (a) => Array.from(a))) + addresses.join() + location.href;
  return { window, els, shared, copied, type, click, analytics, location };
}

test(PAGE.file + ": the page loads the date cleaner before Analytics, and share.js and form-url.js before the checker", () => {
  const at = (s) => { assert.ok(scripts.includes(s), s); return scripts.indexOf(s); };
  assert.ok(at("static/passport-validity.js") < at("static/consent.js"));
  assert.ok(at("static/share.js") < at("passport-validity.js"));
  assert.ok(at("static/form-url.js") < at("passport-validity.js"));
});

test(PAGE.file + ": expiry and issue dates filled in: not in the link, the share text or Analytics", async () => {
  const p = open(URL_ + "?utm_source=x");
  p.type("expiry", EXPIRY);
  p.type("issued", ISSUED);
  p.type("arrive", "2027-03-10");
  p.type("depart", "2027-03-20");
  assert.match(p.els.result.innerHTML, PAGE.passes); // the checker really ran on those dates
  p.click();
  p.window.navigator.share = undefined; // desktop: copy the link
  p.click();
  await new Promise((r) => setImmediate(r));
  assert.equal(p.shared.length, 1);
  const link = URL_ + "?utm_source=share_sheet&arrive=2027-03-10&depart=2027-03-20";
  assert.equal(p.shared[0].url, link);
  assert.deepEqual(p.copied, [link]);
  assert.equal(p.shared[0].text, PAGE.line);
  assert.doesNotMatch(JSON.stringify([p.shared, p.copied, p.els.share.attrs]), NEVER);
  assert.match(p.analytics(), /share_tap/);
  assert.doesNotMatch(p.analytics(), NEVER);
  assert.doesNotMatch(p.analytics(), /2027/); // trip dates are never written to the address either
});

test(PAGE.file + ": an opened link fills the trip dates only, and Analytics reads a clean address", () => {
  const p = open(URL_ + "?utm_source=share_sheet&arrive=2027-03-10&depart=2027-03-20&expiry=" + EXPIRY + "&issued=" + ISSUED);
  assert.equal(p.els.arrive.value, "2027-03-10");
  assert.equal(p.els.depart.value, "2027-03-20");
  assert.equal(p.els.expiry.value, "");
  assert.equal(p.els.issued.value, "");
  assert.equal(p.location.search, "?utm_source=share_sheet");
  assert.match(p.els.shared.textContent, PAGE.hello);
  assert.doesNotMatch(p.analytics(), /2027|2031|2021|arrive|depart|expiry|issued/);
});

test(PAGE.file + ": a bad date in a link is ignored and no date means no date in the link", () => {
  const p = open(URL_ + "?arrive=soon");
  assert.equal(p.els.arrive.value, "");
  assert.equal(p.els.share.attrs["data-share-url"], URL_);
});
}
