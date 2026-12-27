// Run: node --test tests/result-qr.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const QR = "https%3A%2F%2Fnomadswipe.com%2Fgo%2Fapp%2Fqr%2Fday-count";
const COPY = "https://nomadswipe.com/go/app/copy/day-count";
const MAIL = "mailto:?subject=x&body=Open%3A%20" + QR;
const WA = "https://wa.me/?text=x%3A%20" + QR;

function page({ computer = true, lang = "en", late = false } = {}) {
  const inputs = [], scripts = [], waiting = [];
  let there = !late;
  const desk = (after) => {
    const attrs = { src: "/static/ns/qr/x.svg", alt: "opens /get" }, span = { textContent: "Scan with your phone" };
    const img = { getAttribute: (k) => attrs[k], setAttribute: (k, v) => { attrs[k] = v; } };
    const link = (a) => ({ attrs: a, getAttribute: (k) => a[k], setAttribute: (k, v) => { a[k] = v; } });
    const links = [link({ href: "#", "data-copy": COPY }), link({ href: MAIL, "data-handoff": "email" }), link({ href: WA, "data-handoff": "whatsapp" })];
    return { after, attrs, span, links, querySelector: (s) => (s === "img" ? img : span), querySelectorAll: () => links };
  };
  const above = desk(false), below = desk(true);
  const window = { matchMedia: () => ({ matches: computer }) };
  const document = {
    documentElement: { lang },
    getElementById: () => ({ compareDocumentPosition: (p) => (p.after ? 4 : 2) }),
    querySelectorAll: () => (there ? [above, below] : []),
    addEventListener: (e, f) => waiting.push(f),
    createElement: () => ({}),
    head: { appendChild: (s) => scripts.push(s) },
  };
  const ctx = vm.createContext({ window, document, URL });
  vm.runInContext(read("static/ns/result-qr.js"), ctx);
  const loadLib = () => { // the real vendored generator, with its input recorded
    const make = vm.runInContext(read("static/vendor/qrcode-generator-2.0.4.js") + ";qrcode", vm.createContext({}));
    window.qrcode = (t, l) => { const q = make(t, l), add = q.addData; q.addData = (d) => { inputs.push(d); add(d); }; return q; };
    scripts[0].onload();
  };
  const ready = () => { there = true; waiting.forEach((f) => f()); };
  return { show: window.NSResultQR, above, below, scripts, inputs, loadLib, ready };
}

const URL1 = "https://nomadswipe.com/day-count.html?s=2026-01-06_2026-03-28&w=year&y=2026";

test("the QR below the result opens the result, the one above keeps /get", () => {
  const p = page();
  p.show(null);
  assert.equal(p.scripts.length, 0, "no result: the generator is not loaded");
  p.show(URL1);
  p.show(URL1);
  assert.equal(p.scripts.length, 1);
  p.loadLib();
  assert.deepEqual(p.inputs, [URL1]);
  assert.match(p.below.attrs.src, /^data:image\/gif;base64,/);
  assert.equal(p.below.span.textContent, "Scan to keep this on your phone");
  assert.equal(p.above.attrs.src, "/static/ns/qr/x.svg");

  for (const none of [null, "https://nomadswipe.com/schengen-calculator.html#trips=" + "2027-01-01.2027-01-02_".repeat(12)]) {
    p.show(URL1);
    p.show(none);
    assert.deepEqual([p.below.attrs.src, p.below.attrs.alt, p.below.span.textContent], ["/static/ns/qr/x.svg", "opens /get", "Scan with your phone"]);
  }
});

test("ad and campaign parameters are left out of the code, so a visit from an ad still gets the result QR", () => {
  const p = page();
  p.show("https://nomadswipe.com/layover.html?utm_source=facebook&utm_medium=social&utm_campaign=layover_guide&fbclid=" + "a".repeat(92) + "&gclid=x&hours=9");
  p.loadLib();
  assert.deepEqual(p.inputs, ["https://nomadswipe.com/layover.html?hours=9"]);
  assert.match(p.below.attrs.src, /^data:image/);
});

test("phones load nothing, and the pt page is captioned in Portuguese", () => {
  const phone = page({ computer: false });
  phone.show(URL1);
  assert.equal(phone.scripts.length, 0);
  assert.equal(phone.below.attrs.src, "/static/ns/qr/x.svg");
  const pt = page({ lang: "pt-BR" });
  pt.show(URL1);
  pt.loadLib();
  assert.equal(pt.below.span.textContent, "Escaneie para guardar no celular");
});

test("each calculator page loads the helper before its script and the script calls it", () => {
  for (const [html, js] of [["day-count.html", "day-count.js"], ["packing-list.html", "packing-list.js"], ["pt/lista-de-mala.html", "packing-list-pt.js"],
    ["jet-lag.html", "jet-lag.js"], ["schengen-calculator.html", "schengen-calculator.js"],
    ["layover.html", "layover.js"], ["tourist-tax.html", "tourist-tax.js"], ["how-many-days.html", "how-many-days.js"],
    ["distance-between-cities.html", "distance-between-cities.js"], ["esim-data-calculator.html", "esim-data-calculator.js"],
    ["pt/calculadora-esim.html", "esim-data-calculator.js"], ["power-bank-check.html", "power-bank-check.js"],
    ["pt/power-bank-aviao.html", "power-bank-check.js"], ["currency.html", "currency.js"], ["country-card.html", "country-card.js"], ["daylight.html", "daylight.js"],
    ["pto-stretcher.html", "pto-stretcher.js"]]) {
    const h = read(html);
    assert.ok(h.indexOf("static/ns/result-qr.js") > 0 && h.indexOf("static/ns/result-qr.js") < h.indexOf(js + '"'), html);
    assert.match(read(js), /NSResultQR\(/, js);
  }
});

// Each tool's real script: the QR gets the address of the result on screen, or null without one.
const { dom } = require("./tool-dom.js");

function run(files, fields, setup, found) {
  const urls = [];
  const p = dom({
    url: "https://nomadswipe.com/t.html", files: ["static/form-url.js", ...files], globals: { NSResultQR: (u) => urls.push(u) }, found,
    setup: (el, node) => {
      for (const [id, v] of Object.entries(fields)) Object.assign(el(id), v);
      if (setup) setup(el, node);
    },
  });
  return { p, last: () => urls[urls.length - 1] };
}
const input = (value) => ({ tagName: "INPUT", type: "number", value, min: "", max: "", step: "" });
const select = (value, ...more) => ({ tagName: "SELECT", value, options: [value, ...more].map((v) => ({ value: v })) });
const AT = "https://nomadswipe.com/t.html";

test("power bank: the address before change has written it, /get for no result", () => {
  const { p, last } = run(["power-bank-check.js"], { wh: input(""), mah: input(""), volt: input("") });
  assert.equal(last(), null);
  p.el("wh").value = "99";
  p.el("wh").fire("input");
  assert.equal(last(), AT + "?wh=99");
});

test("eSIM", () => {
  const radio = [{ value: "light", checked: true, addEventListener() {} }];
  const { p, last } = run(["esim-data-calculator.js"], { days: input("") }, (el) => {
    el("esim-form").querySelector = () => radio[0];
    el("esim-form").querySelectorAll = () => radio;
  });
  p.el("days").value = "7";
  p.el("esim-form").fire("input");
  assert.equal(last(), AT + "?days=7&profile=light");
  p.el("days").value = "";
  p.el("esim-form").fire("input");
  assert.equal(last(), null);
});

test("distance", () => {
  const { p, last } = run(["distance-between-cities.js"], { from: select("Lisbon", "Porto"), to: select("Porto", "Lisbon") });
  p.el("from").value = "Lisbon";
  p.el("to").value = "Porto";
  p.el("to").fire("change");
  assert.equal(last(), AT + "?from=Lisbon&to=Porto");
  p.el("to").value = "Lisbon";
  p.el("to").fire("change");
  assert.equal(last(), null);
});

test("tourist tax", () => {
  const ids = ["guests", "half", "rooms", "price", "nights"];
  const fields = Object.fromEntries(ids.map((id) => [id, input("2")]));
  fields.city = select("amsterdam");
  const { p, last } = run(["tourist-tax.js"], fields, (el) => {
    for (const id of [...ids, "city", "band", "period"]) el(id).label = { firstChild: {}, hidden: false };
  });
  assert.match(last(), /\?nights=2/);
  assert.doesNotMatch(last(), /city=/);
  p.el("nights").value = "";
  p.el("nights").fire("input");
  assert.equal(last(), null);
});

test("how many days", () => {
  const data = read("how-many-days.html").match(/id="hmd-data"[^>]*>([\s\S]*?)<\/script>/)[1];
  const boxes = [{ value: "food", checked: true, addEventListener() {} }];
  const { last } = run(["how-many-days.js"], { "hmd-pace": select("normal") }, (el, node) => {
    el("hmd-data").textContent = data;
    }, { "#hmd-form input[type=checkbox]": boxes });
  assert.equal(last(), AT + "?pace=normal&i=food");
});

test("layover", async () => {
  const data = JSON.parse(read("data/layover.json")), basics = read("data/country-basics.json");
  const urls = [];
  const fetch = (u) => Promise.resolve({ ok: true, json: () => Promise.resolve(u.includes("layover") ? data : JSON.parse(basics)) });
  const p = dom({
    url: "https://nomadswipe.com/t.html", files: ["static/form-url.js", "static/ns/dest.js", "layover.js"],
    globals: { NSResultQR: (u) => urls.push(u), fetch },
    setup: (el) => {
      Object.assign(el("hours"), input("8")); Object.assign(el("clear"), select("45")); Object.assign(el("landing"), { tagName: "INPUT", type: "time" });
      const city = Object.assign(el("city"), { tagName: "SELECT" });
      city.appendChild = (o) => city.options.push(o);
    },
  });
  await p.settle();
  assert.match(urls[urls.length - 1], /\?city=Lisbon&hours=8&clear=45/);
  p.el("hours").value = "99";
  p.el("hours").fire("input");
  assert.equal(urls[urls.length - 1], null);
});

test("currency", async () => {
  const cache = JSON.stringify({ at: Date.now(), date: "2026-12-23", rates: { EUR: 1, USD: 1.1 } });
  const urls = [];
  const p = dom({
    url: "https://nomadswipe.com/currency.html?a=10&f=USD&t=EUR", files: ["currency.js"],
    globals: { NSResultQR: (u) => urls.push(u), localStorage: { getItem: () => cache, setItem() {} } },
  });
  await p.settle();
  assert.equal(urls[urls.length - 1], p.loc.href);
});

test("how many days: a reload with no interests keeps the QR on /get", () => {
  const data = read("how-many-days.html").match(/id="hmd-data"[^>]*>([\s\S]*?)<\/script>/)[1];
  const boxes = [{ value: "food", checked: true, addEventListener() {} }];
  const urls = [];
  dom({
    url: "https://nomadswipe.com/t.html?pace=normal&i=", files: ["static/form-url.js", "how-many-days.js"], globals: { NSResultQR: (u) => urls.push(u) },
    found: { "#hmd-form input[type=checkbox]": boxes },
    setup: (el, node) => {
      el("hmd-data").textContent = data;
      Object.assign(el("hmd-pace"), select("normal"));
      for (const c of JSON.parse(data).cities) { const s = el("city-" + c.slug); s.subs = { ".hmd-answer": node("p"), ".hmd-split": node("ol") }; }
    },
  });
  assert.equal(boxes[0].checked, false);
  assert.equal(urls[urls.length - 1], null);
});

test("the Spanish converter gives the QR its address, with a Spanish caption, also when cta.js adds the code later", async () => {
  const h = read("es/convertidor-de-moneda.html");
  assert.ok(h.indexOf("ns/result-qr.js") > 0 && h.indexOf("ns/result-qr.js") < h.indexOf('convertidor-de-moneda.js"'));
  const cache = JSON.stringify({ at: Date.now(), date: 1798000000, rates: { USD: 1, EUR: 0.9 } });
  const urls = [];
  const p = dom({
    url: "https://nomadswipe.com/es/convertidor-de-moneda.html?a=10&f=USD&t=EUR", files: ["es/convertidor-de-moneda.js"],
    globals: { NSResultQR: (u) => urls.push(u), localStorage: { getItem: () => cache, setItem() {} } },
  });
  await p.settle();
  assert.equal(urls[urls.length - 1], p.loc.href);
  const es = page({ lang: "es-419" });
  es.show(URL1);
  es.loadLib();
  assert.equal(es.below.span.textContent, "Escanea para guardarlo en tu celular");
  const late = page({ late: true });
  late.show(URL1);
  late.loadLib();
  late.ready();
  assert.match(late.below.attrs.src, /^data:image/);
});

test("copy, email and WhatsApp follow the result link under the code, keep their /go/app count and go back without a result", () => {
  const p = page();
  const links = () => p.below.links.map((l) => (l.attrs["data-handoff"] ? l.attrs.href : l.attrs["data-copy"]));
  p.show(URL1);
  p.loadLib();
  const to = "?to=" + encodeURIComponent("/day-count.html?s=2026-01-06_2026-03-28&w=year&y=2026");
  assert.deepEqual(links(), [COPY + to, MAIL + encodeURIComponent(to), WA + encodeURIComponent(to)]);
  assert.deepEqual(p.above.links[0].attrs["data-copy"], COPY);
  p.show("https://nomadswipe.com/schengen-calculator.html#trips=1_today_2027-01-01.2027-01-02");
  assert.equal(links()[0], COPY + "?to=%2Fschengen-calculator.html#trips=1_today_2027-01-01.2027-01-02", "dates stay in the hash");
  p.show(null);
  assert.deepEqual(links(), [COPY, MAIL, WA]);
});

test("go.js ?to= opens only this site's pages, for copy and qr links", async () => {
  const go = (await import("../netlify/edge-functions/go.js")).default;
  const at = async (path) => (await go(new Request("https://nomadswipe.com" + path, { headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0)" } }), {})).headers.get("location");
  assert.equal(await at("/go/app/copy/day-count?to=%2Fpt%2Flista-de-mala.html%3Fmonth%3D5"), "/pt/lista-de-mala.html?month=5");
  assert.equal(await at("/go/app/qr/day-count?to=%2Fday-count.html"), "/day-count.html");
  for (const bad of ["%2F%2Fevil.com%2Fa.html", "https%3A%2F%2Fevil.com", "%2F%5Cevil.com"]) assert.equal(await at("/go/app/copy/day-count?to=" + bad), "/get?s=day-count");
});

test("country card: the asked or picked country, not the first in the list", async () => {
  const j = JSON.parse(read("data/country-basics.json"));
  for (const [search, want] of [["?c=DZ", "https://nomadswipe.com/country-card.html?c=DZ"], ["", null], ["?c=XX", null]]) {
    const urls = [];
    const p = dom({
      url: "https://nomadswipe.com/country-card.html" + search, files: ["country-card.js"],
      globals: { NSResultQR: (u) => urls.push(u), fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve(j) }) },
      setup: (el) => { el("country").appendChild = (o) => el("country").add(o); },
    });
    await p.settle();
    assert.equal(urls.length, 1, search);
    assert.equal(urls[0], want, search);
  }
});

test("daylight: null until a city is picked, and its dates count as stay dates", () => {
  for (const [search, want] of [["", null], ["?city=lisbon&from=2027-01-02&to=2027-01-05", "?city=lisbon&from=2027-01-02&to=2027-01-05"]]) {
    const urls = [];
    dom({
      url: "https://nomadswipe.com/daylight.html" + search, files: ["daylight.js"], globals: { NSResultQR: (u, d) => urls.push([u, d]) },
      setup: (el) => { el("dl-city").appendChild = (o) => el("dl-city").add(o); },
    });
    assert.deepEqual(urls, [[want && "https://nomadswipe.com/daylight.html" + want, true]], search);
  }
});

test("PTO stretcher: the plan on screen, /get without one", async () => {
  const j = JSON.parse(read("data/pto-stretcher-2027.json")), code = Object.keys(j.countries)[0];
  const urls = [];
  const p = dom({
    url: "https://nomadswipe.com/pto-stretcher.html?c=" + code + "&days=10", files: ["pto-stretcher.js"],
    globals: { NSResultQR: (u) => urls.push(u), fetch: () => Promise.resolve({ json: () => Promise.resolve(j) }) },
    setup: (el) => { el("result").insertAdjacentHTML = () => {}; },
  });
  await p.settle();
  assert.equal(urls[urls.length - 1], "https://nomadswipe.com/pto-stretcher.html?c=" + code + "&days=10");
  p.el("pto-country").value = "";
  p.el("pto-country").fire("input");
  assert.equal(urls[urls.length - 1], null);
});
