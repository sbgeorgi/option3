// Run: node --test tests/form-url.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

function load(search) {
  const window = { location: { search, pathname: "/x.html", hash: "" }, urls: [] };
  window.history = { replaceState: (a, b, u) => { window.urls.push(u); window.location.search = u.startsWith("?") ? u : ""; } };
  vm.runInNewContext(read("static/form-url.js"), { window, URLSearchParams });
  return window;
}
function field(props) {
  const on = {};
  return Object.assign({ tagName: "INPUT", value: "", addEventListener: (t, f) => { on[t] = f; }, fire: (t = "change") => on[t] && on[t]() }, props);
}
const select = (values, value) => field({ tagName: "SELECT", options: values.map((v) => ({ value: v })), value });
const number = (min, max, step, value = "") => field({ type: "number", min, max, step, value });

test("restore takes only what the field already allows", () => {
  const w = load("?city=paris&nights=4&guests=999&hours=8.3&t=25:00&price=<img>&junk=1");
  const f = { city: select(["paris", "rome"], "rome"), nights: number("1", "365", "1", "3"), guests: number("1", "50", "1", "2"),
    hours: number("1", "48", "0.5", "8"), t: field({ type: "time" }), price: number("0", "", "0.01", "200") };
  assert.equal(w.FormURL.restore(f), true);
  assert.deepEqual(Object.values(f).map((e) => e.value), ["paris", "4", "2", "8", "", "200"]);
  const bad = load("?city=%22%3E%3Cscript%3E");
  assert.equal(bad.FormURL.restore({ city: select(["paris"], "paris") }), false);
});

test("radios and checkboxes: known values only, an empty list means none", () => {
  const box = (type, value, checked) => field({ type, value, checked });
  const radios = [box("radio", "light", false), box("radio", "normal", true)];
  const boxes = [box("checkbox", "food", true), box("checkbox", "cafes", false)];
  assert.equal(load("?p=zzz&i=nope").FormURL.restore({ p: radios, i: boxes }), false);
  load("?p=light&i=cafes,nope").FormURL.restore({ p: radios, i: boxes });
  assert.deepEqual([...radios, ...boxes].map((b) => b.checked), [true, false, false, true]);
  load("?i=").FormURL.restore({ i: boxes });
  assert.deepEqual(boxes.map((b) => b.checked), [false, false]);
});

test("keep writes on change, keeps other parameters, drops hidden and invalid fields", () => {
  const w = load("?utm_source=share_sheet");
  const nights = number("1", "365", "1", "3"), rooms = number("1", "50", "1", "1");
  rooms.closest = () => true;
  w.FormURL.keep({ nights, rooms });
  assert.equal(w.urls.length, 0);
  nights.value = "5"; nights.fire();
  assert.equal(w.urls.at(-1), "?utm_source=share_sheet&nights=5");
  nights.value = ""; nights.fire();
  assert.equal(w.urls.at(-1), "?utm_source=share_sheet");
});

test("typing three characters gives one address update", () => {
  const w = load("");
  const price = number("0", "", "0.01");
  w.FormURL.keep({ price });
  for (const v of ["1", "12", "125"]) { price.value = v; price.fire("input"); }
  price.fire("change");
  assert.deepEqual([...w.urls], ["?price=125"]);
});

test("every page of the six tools loads the helper before its script and has one share button", () => {
  const pages = { "layover.html": "layover", "tourist-tax.html": "tourist-tax", "how-many-days.html": "how-many-days",
    "esim-data-calculator.html": "esim-data-calculator", "pt/calculadora-esim.html": "esim-data-calculator", "id/calculadora-esim.html": "esim-data-calculator",
    "power-bank-check.html": "power-bank-check", "pt/power-bank-aviao.html": "power-bank-check", "distance-between-cities.html": "distance-between-cities" };
  for (const [page, script] of Object.entries(pages)) {
    const html = read(page);
    const at = (s) => html.search(new RegExp(`<script src="/?${s}\\.js" defer>`));
    assert.ok(at("static/form-url") > 0 && at("static/form-url") < at(script), page);
    assert.ok(at("static/share") > 0, page);
    assert.equal(html.split('id="share"').length, 2, page);
    assert.match(html, new RegExp('<link rel="canonical" href="https://nomadswipe\\.com/[a-z/-]+\\.html">'), page);
  }
});

test("tourist tax: a shared link restores the city's own lodging type before the total", () => {
  const w = load("?city=paris&band=s4&nights=3&guests=2");
  const els = {};
  const el = (id) => {
    if (els[id]) return els[id];
    const e = field({ options: [], value: "", children: [], appendChild(c) { this.children.push(c); }, closest: (s) => (s === "label" ? { firstChild: {} } : null) });
    if (["city", "band", "period"].includes(id)) {
      e.tagName = "SELECT";
      Object.defineProperty(e, "innerHTML", { set(h) { this.options = [...h.matchAll(/value="([^"]*)"/g)].map((m) => ({ value: m[1] })); this.value = this.options[0]?.value || ""; } });
    } else if (id === "result") {
      Object.defineProperty(e, "innerHTML", { set() { this.children = []; } });
    } else Object.assign(e, { type: "number", min: id === "price" ? "0" : "1", max: "", step: "1", value: { nights: "3", guests: "2", rooms: "1", price: "200" }[id] });
    return (els[id] = e);
  };
  let ready;
  const document = { getElementById: el, createElement: () => ({}), addEventListener: (_, f) => { ready = f; } };
  vm.runInNewContext(read("tourist-tax.js"), { window: w, FormURL: w.FormURL, document });
  ready();
  assert.equal(els.band.value, "s4");
  assert.match(els.result.children[0].textContent, /50\.70/);
});
