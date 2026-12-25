// Run: node tests/share-lines.test.js
// Each tool's real script on a stub DOM: the Share button's line names the city or device and the verdict.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const tick = () => new Promise((r) => setTimeout(r, 10));

function open(file, { values = {}, search = "", json, globals = {} } = {}) {
  const els = {}, on = {};
  const node = (id) => ({ value: values[id] || "", innerHTML: "", attrs: {}, firstChild: { nodeValue: "" },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(e, f) { on[id + ":" + e] = f; }, closest() { return node(""); }, add() {}, appendChild: (c) => c, replaceChildren() {} });
  const el = (id) => els[id] || (els[id] = node(id));
  const document = { getElementById: el, createElement: () => node(""), createTextNode: () => node(""), addEventListener(e, f) { if (e === "DOMContentLoaded") on.ready = f; } };
  const fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(json) });
  const ctx = { document, window: globals, location: { search, href: "" }, history: { replaceState() {} }, navigator: { userAgent: "" }, fetch, URLSearchParams, Option: function () {} };
  vm.createContext(ctx);
  vm.runInContext(read(file), ctx);
  if (on.ready) on.ready();
  return { el, on };
}

const weather = { daily: { time: ["2025-05-01", "2025-05-02"], temperature_2m_max: [22, 22], temperature_2m_min: [14, 14], precipitation_sum: [0, 5] } };

for (const [file, want] of [
  ["packing-list.js", "Packing list: Lisbon, 7 nights in May (average highs 22 °C, lows 14 °C, rain on 50% of days)"],
  ["packing-list-pt.js", "Lista de mala: Lisboa, 7 noites em maio (médias: máximas de 22 °C, mínimas de 14 °C, chuva em 50% dos dias)"],
]) {
  test(file + ": the share line names the city and the weather", async () => {
    const p = open(file, { search: "?city=lisbon&month=5&nights=7", json: weather });
    await tick();
    assert.ok(p.el("result").innerHTML.includes('id="pk-share" data-share data-page-type="tool" data-share-line="' + want + '"'), p.el("result").innerHTML.match(/data-share-line="[^"]*"/));
  });
}

test("layover.js: the share line names the city and whether there is time", async () => {
  const data = JSON.parse(read("data/layover.json"));
  const p = open("layover.js", { values: { hours: "4", clear: "60" }, json: data });
  await tick();
  assert.equal(p.el("share").attrs["data-share-line"], "4 h layover in Lisbon (LIS): not enough time to leave the airport");
  p.el("hours").value = "12";
  p.on["hours:input"]();
  assert.match(p.el("share").attrs["data-share-line"], /^12 h layover in Lisbon \(LIS\): \d+ h \d\d min in the city$/);
  p.el("hours").value = "";
  p.on["hours:input"]();
  assert.equal(p.el("share").attrs["data-share-line"], "");
});

test("tourist-tax.js: the share line names the city and the total", () => {
  const p = open("tourist-tax.js", { values: { city: "paris", nights: "3", guests: "2", band: "s4" } });
  assert.equal(p.el("share").attrs["data-share-line"], "Tourist tax in Paris: €50.70 (2 guests x 3 nights x €8.45)");
  p.el("nights").value = "0";
  p.on["nights:input"]();
  assert.equal(p.el("share").attrs["data-share-line"], "");
});

const ptStrings = () => {
  const ctx = { window: {} };
  vm.runInNewContext(read("pt/power-bank-aviao.html").match(/<script>\s*(window\.POWERBANK_I18N[\s\S]*?)<\/script>/)[1], ctx);
  return ctx.window;
};

for (const [lang, globals, want] of [["en", {}, "Power bank 99 Wh: Carry-on OK"], ["pt", ptStrings(), "Power bank 99 Wh: Bagagem de mão liberada"]]) {
  test("power-bank-check.js (" + lang + "): the share line names the device size and the verdict", () => {
    const p = open("power-bank-check.js", { values: { wh: "99" }, globals });
    assert.equal(p.el("share").attrs["data-share-line"], want);
    p.el("wh").value = "";
    p.on["wh:input"]();
    assert.equal(p.el("share").attrs["data-share-line"], "");
  });
}
