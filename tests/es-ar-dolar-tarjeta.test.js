// Run: node --test tests/es-ar-dolar-tarjeta.test.js
// Bc59eea: es-AR dolar tarjeta trip budget page: pure calc, hreflang pairs, Play CTA with utm, QR, sitemap.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const PAGE = "es/presupuesto-viaje-dolar-tarjeta.html";
const URL = "https://nomadswipe.com/" + PAGE;
const { calc, CITIES } = require("../es/presupuesto-viaje-dolar-tarjeta.js");

test("calc: card rate is official plus the typed surcharge, MEP is its own rate", () => {
  const r = calc(2000, 1650, 30, 1661.3, 14);
  assert.ok(Math.abs(r.card - 2145) < 1e-9);
  assert.ok(Math.abs(r.rows.oficial - 3300000) < 1e-6);
  assert.ok(Math.abs(r.rows.tarjeta - 4290000) < 1e-6);
  assert.ok(Math.abs(r.rows.mep - 3322600) < 1e-6);
  assert.ok(Math.abs(r.perDay.tarjeta - 4290000 / 14) < 1e-6);
  assert.ok(Math.abs(r.cardVsMep - 967400) < 1e-6);
});

test("calc: no days gives no per-day row; bad input gives null", () => {
  assert.equal(calc(100, 1000, 0, 1100, NaN).perDay, null);
  assert.equal(calc(100, 0, 30, 1100, 5), null);
  assert.equal(calc(100, 1000, -1, 1100, 5), null);
  assert.equal(calc(NaN, 1000, 30, 1100, 5), null);
});

test("city list comes from the deck data (city-places-2026-12.json), without Buenos Aires", () => {
  const deck = JSON.parse(read("data/city-places-2026-12.json")).cities.map((c) => c.city);
  assert.equal(CITIES.length, deck.length - 1);
  assert.ok(deck.includes("Buenos Aires") && !CITIES.some((c) => c[0] === "Buenos Aires"));
});

test("page: es-AR hreflang pair, canonical, one /go store CTA, cta.js slug and QR", () => {
  const t = read(PAGE);
  assert.ok(t.startsWith("<!doctype html>\n<html lang=\"es-AR\">") || t.startsWith("<!doctype html>\r\n<html lang=\"es-AR\">"));
  assert.ok(t.includes(`rel="canonical" href="${URL}"`));
  assert.ok(t.includes(`hreflang="es-AR" href="${URL}"`));
  // type hold 2026-12-22 (SEARCH.md): while held the page names only itself; restore the cluster when it is opened
  assert.equal((t.match(/<link rel="alternate" hreflang=/g) || []).length, 1);
  // B13b334: the CTA goes through /go/app (device routing; go.js adds utm_campaign=<slug>), never straight to Play.
  assert.equal((t.match(/href="\/go\/app\/(top|inline)\/es-presupuesto-viaje-dolar-tarjeta"/g) || []).length, 2); // header button (B438fa8) + the inline one
  assert.ok(!/href="https:\/\/play\.google\.com/.test(t));
  assert.equal((t.match(/static\/ns\/cta\.js/g) || []).length, 1);
  assert.ok(t.includes('data-slug="es-presupuesto-viaje-dolar-tarjeta"'));
  assert.ok(fs.existsSync(path.join(root, "static/ns/qr/es-presupuesto-viaje-dolar-tarjeta.svg")));
});

test("page: FAQPage JSON-LD parses and every question is visible in the page", () => {
  const t = read(PAGE);
  const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(t)[1]);
  const faq = ld["@graph"].find((n) => n["@type"] === "FAQPage");
  assert.ok(faq.mainEntity.length >= 3);
  for (const q of faq.mainEntity) assert.ok(t.includes(`<summary>${q.name}</summary>`), q.name);
});

test("page: example rates carry a dated source link and nothing is fetched", () => {
  const t = read(PAGE), js = read("es/presupuesto-viaje-dolar-tarjeta.js");
  assert.ok(t.includes("https://dolarapi.com/v1/dolares") && t.includes("18 de diciembre de 2026"));
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(js));
});

test("held page: no alternate points at it, not in the sitemap", () => {
  for (const f of ["es/convertidor-de-moneda.html", "currency.html"]) assert.ok(!read(f).includes(`<link rel="alternate" hreflang="es-AR"`), f); // no indexable page names a noindex alternate
  // type hold 2026-12-22 (SEARCH.md): held new page types ship noindex, out of sitemap and llms.txt
  assert.ok(!read("sitemap.xml").includes(`<loc>${URL}</loc>`));
  assert.match(read("es/presupuesto-viaje-dolar-tarjeta.html"), /<meta name="robots" content="noindex,follow"/);
});

// The page's own form, form-url.js and script on a stub DOM; returns the inputs and what Share would send.
function open(search, typed = {}) {
  const vm = require("node:vm"), html = read(PAGE), els = {};
  const node = (id) => els[id] = { id, attrs: {}, on: {}, tagName: "INPUT", type: "", value: "", hidden: true, innerHTML: "",
    setAttribute(n, v) { this.attrs[n] = v; }, addEventListener(t, f) { this.on[t] = f; } };
  for (const m of html.matchAll(/<input type="number" id="(pv-\w+)"([^>]*)>/g)) {
    const at = (n) => (m[2].match(new RegExp(`\\b${n}="([^"]*)"`)) || [])[1] || "";
    Object.assign(node(m[1]), { type: "number", min: at("min"), max: at("max"), step: at("step"), value: at("value") });
  }
  Object.assign(node("pv-city"), { tagName: "SELECT", options: [], add(o) { this.options.push(o); } });
  ["result", "share", "share-row", "pv-form"].forEach(node);
  const location = new globalThis.URL(URL + search);
  const ctx = vm.createContext({ document: { getElementById: (id) => els[id] }, location, URLSearchParams, Intl, console,
    Option: function (text, value) { this.text = text; this.value = value; } });
  ctx.window = ctx;
  vm.runInContext(read("static/form-url.js"), ctx);
  vm.runInContext(read("es/presupuesto-viaje-dolar-tarjeta.js"), ctx);
  for (const id in typed) els[id].value = typed[id];
  els["pv-form"].on.input();
  return { v: (id) => els[id].value, result: els.result.innerHTML, hidden: els["share-row"].hidden, link: els.share.attrs["data-share-url"] };
}
const query = (link) => link.slice(link.indexOf("?"));

test("share: the link opens with the same numbers, also with the days cleared or typed as .5 and 1e4", () => {
  for (const typed of [{ "pv-city": "Lisboa", "pv-usd": "500", "pv-days": "5" }, { "pv-days": "" }, { "pv-usd": ".5", "pv-off": "1e4" }]) {
    const sent = open("", typed), got = open(query(sent.link));
    assert.equal(sent.hidden, false);
    assert.equal(got.result, sent.result, JSON.stringify(typed));
  }
  assert.equal(open(query(open("", { "pv-days": "" }).link)).v("pv-days"), "");
  assert.equal(open("").v("pv-days"), "14", "a plain visit keeps the example days");
});

test("share: hidden when the link could not carry a number", () => {
  assert.equal(open("", { "pv-usd": "12345678901" }).hidden, true);
  assert.equal(open("", { "pv-usd": "" }).hidden, true);
});
