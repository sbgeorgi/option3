// Run: node --test tests/nsdest.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const D = require("../static/ns/dest.js");
const vm = require("node:vm");
const root = path.join(__dirname, "..");

const HERO = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&utm_source=nomadswipe.com&utm_medium=landing&utm_campaign=hero&referrer=utm_source%3Dnomadswipe.com%26utm_medium%3Dlanding%26utm_campaign%3Dhero";

test("slug folds accents and aliases, and is empty for cities the app lacks", () => {
  assert.equal(D.slug("Lisbon"), "lisbon");
  assert.equal(D.slug("Kraków"), "krakow");
  assert.equal(D.slug("New York"), "new-york-city");
  assert.equal(D.slug("Buenos Aires"), "buenos-aires");
  assert.equal(D.slug("Atlantis"), "");
  assert.equal(D.slug(""), "");
});

test("href adds nsdest inside the url-encoded Play referrer, and /go/ links get a query", () => {
  const u = D.href(HERO, "New York");
  assert.ok(u.endsWith("%26utm_campaign%3Dhero%26nsdest%3Dnew-york-city"));
  assert.equal(decodeURIComponent(new URL(u).searchParams.get("referrer")), "utm_source=nomadswipe.com&utm_medium=landing&utm_campaign=hero&nsdest=new-york-city");
  assert.equal(D.href("/go/play/result/currency", "Tokyo"), "/go/play/result/currency?d=tokyo");
  assert.ok(D.href(HERO, "Bali").endsWith("%26nsdest%3Ddenpasar")); // the app's only "Bali" is in Cameroon
  assert.equal(D.href(HERO, "Atlantis"), HERO);
});

test("every country gateway and layover and currency city is a slug the app knows", () => {
  const root = path.join(__dirname, "..");
  const cc = fs.readFileSync(path.join(root, "country-card.js"), "utf8");
  const gateway = [...cc.match(/var GATEWAY = \{([^}]*)\}/)[1].matchAll(/: "([^"]+)"/g)].map((m) => m[1]);
  const lay = Object.keys(JSON.parse(fs.readFileSync(path.join(root, "data", "layover.json"), "utf8")).cities);
  const places = JSON.parse(fs.readFileSync(path.join(root, "static", "ns", "home", "places.json"), "utf8")).map((p) => p.city);
  const fx = [...fs.readFileSync(path.join(root, "currency.js"), "utf8").matchAll(/\['([^']+)', '[A-Z]{3}'\]/g)].map((m) => m[1]);
  assert.ok(gateway.length > 30 && fx.length === 27);
  for (const c of [...gateway, ...lay, ...places, ...fx]) assert.ok(D.slug(c), c);
});

test("apply rewrites from the original href each time and restores it for an unknown city", () => {
  const a = { _h: HERO, dataset: {}, getAttribute() { return this._h; }, setAttribute(_, v) { this._h = v; } };
  global.document = { querySelectorAll: () => [a] };
  D.apply("Lisbon"); D.apply("Tokyo");
  assert.ok(a._h.endsWith("%26nsdest%3Dtokyo") && !a._h.includes("lisbon"));
  D.apply("");
  assert.equal(a._h, HERO);
  delete global.document;
});

// Currency (en, es) and jet lag: run each page's real script on a stub DOM and read the result link it renders.
function page(file, search) {
  const made = {}, links = [];
  const el = (id) => made[id] || (made[id] = {
    value: id === "cx-amt" ? "1000" : "", options: [], on: {},
    add(o) { this.options.push(o); if (this.options.length === 1) this.value = o.value; },
    addEventListener(e, f) { this.on[e] = f; },
    set innerHTML(html) {
      this.html = html;
      if (id !== "result") return;
      links.length = 0;
      for (const [, h] of html.matchAll(/href="(\/go\/[^"]+)"/g)) links.push({ h, dataset: {}, getAttribute() { return this.h; }, setAttribute(_, v) { this.h = v; } });
    },
    get innerHTML() { return this.html || ""; },
  });
  const ctx = {
    document: { getElementById: el, querySelectorAll: () => links }, location: { search, href: "" }, history: { replaceState(_, __, u) { ctx.address = u; } },
    navigator: { language: "es-MX" }, localStorage: { getItem: () => JSON.stringify({ at: Date.now(), date: "2026-12-23", rates: { EUR: 1, USD: 1.1, PLN: 4.3, MXN: 19 } }), setItem() {} },
    Option: function (text, value) { this.text = text; this.value = value; }, URLSearchParams, Intl, console,
  };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(root, "static", "ns", "dest.js"), "utf8"), ctx);
  ctx.NSDest = ctx.window.NSDest;
  vm.runInNewContext(fs.readFileSync(path.join(root, file), "utf8"), ctx);
  return { el, link: () => links[0] && links[0].h, address: () => ctx.address };
}
const tick = () => new Promise((r) => setImmediate(r)); // the converters render after their rates promise

for (const [file, base, pick] of [["currency.js", "/go/app/result/currency", "Kraków"], ["es/convertidor-de-moneda.js", "/go/app/result/es-convertidor-de-moneda", "Ciudad de México"]]) {
  test(file + ": the result link carries ?d= only for a picked city", async () => {
    const want = pick === "Kraków" ? "krakow" : "mexico-city";
    const p = page(file, "");
    await tick();
    assert.equal(p.link(), base);
    p.el("cx-city").value = pick; p.el("cx-city").onchange();
    assert.equal(p.link(), base + "?d=" + want);
    p.el("cx-city").value = ""; p.el("cx-city").onchange();
    assert.equal(p.link(), base);
    const odd = page(file, "?c=" + encodeURIComponent('"><x&d=1'));
    await tick();
    assert.equal(odd.link(), base);
  });
}

test("jet-lag.js: no ?d= on the default route, ?d= for a named or submitted destination", () => {
  const base = "/go/app/result/jet-lag";
  assert.equal(page("jet-lag.js", "").link(), base);
  assert.equal(page("jet-lag.js", "?to=%22%3E%26d%3Dx").link(), base);
  assert.equal(page("jet-lag.js", "?to=constructor").link(), base);
  assert.equal(page("jet-lag.js", "?to=marrakech").link(), base + "?d=marrakesh");
  assert.equal(page("jet-lag.js", "?to=valencia").link(), base);
  const p = page("jet-lag.js", "");
  assert.doesNotMatch(p.address(), /to=/); // a reload must not turn the default into a pick (B227547)
  assert.equal(page("jet-lag.js", p.address()).link(), base);
  p.el("jl-form").on.submit({ preventDefault() {} });
  assert.equal(p.link(), base + "?d=lisbon");
  assert.equal(page("jet-lag.js", p.address()).link(), base + "?d=lisbon");
});

test("every jet lag, converter and result page city is known or deliberately left out, and the pages load dest.js first", () => {
  const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
  const jet = [...read("jet-lag.js").matchAll(/'?([a-z-]+)'?: \['([^']+)', '[A-Z]/g)].map((m) => m[2]);
  const es = [...read("es/convertidor-de-moneda.js").matchAll(/\['([^']+)', '[A-Z]{3}'\]/g)].map((m) => m[1]);
  assert.ok(jet.length > 30 && es.length === 21);
  assert.deepEqual([...jet, ...es].filter((c) => !D.slug(c)), ["Valencia", "Miami"]);
  for (const [html, src] of [["currency.html", "currency.js"], ["embed/currency.html", "currency.js"], ["es/convertidor-de-moneda.html", "convertidor-de-moneda.js"], ["jet-lag.html", "jet-lag.js"]]) {
    const h = read(html), a = h.indexOf('src="/static/ns/dest.js"');
    assert.ok(a > 0 && a < h.indexOf(src + '" defer'), html);
  }
  assert.ok(read("index.html").includes('destSel: "#play"') && read("index.html").includes('src="/static/ns/dest.js"'));
});
