// B101139: every power bank verdict tier links the packing list, in the page's language.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

function verdict(wh, i18n) {
  const made = {}, on = {};
  const el = (id) => made[id] || (made[id] = { value: id === "wh" ? wh : "", innerHTML: "", addEventListener() {} });
  const ctx = vm.createContext({ window: {}, document: { getElementById: el, addEventListener: (e, f) => { on[e] = f; } } });
  if (i18n) vm.runInContext(i18n, ctx);
  vm.runInContext(read("power-bank-check.js"), ctx);
  on.DOMContentLoaded();
  return el("result").innerHTML;
}
const pt = /window\.POWERBANK_I18N = \{[\s\S]*?\n\};/.exec(read("pt/power-bank-aviao.html").replace(/\r/g, ""))[0];

test("each tier renders the packing list link under the verdict", () => {
  for (const [i18n, href] of [[null, "/packing-list.html"], [pt, "/pt/lista-de-mala.html"]]) {
    assert.ok(fs.existsSync(path.join(__dirname, "..", href.slice(1))), href);
    for (const [wh, tier] of [["50", "verdict ok"], ["130", 'verdict"'], ["200", "verdict err"]]) {
      const html = verdict(wh, i18n);
      assert.ok(html.includes(tier) && html.indexOf('<a href="' + href + '">') > html.indexOf("verdict"), wh + " " + html);
    }
    assert.ok(!verdict("", i18n).includes(href), "no verdict, no link");
  }
});

test("20000 mAh alone reads 74 Wh: both pages start the volts box at 3.7, and an untouched page shows no error", () => {
  for (const p of ["power-bank-check.html", "pt/power-bank-aviao.html"]) assert.match(read(p), /id="volt"[^>]*value="3\.7"/, p);
  const run = (mah) => {
    const els = {}, on = {}, el = (i) => els[i] || (els[i] = { value: { mah, volt: "3.7", wh: "" }[i], innerHTML: "", addEventListener() {} });
    const ctx = vm.createContext({ window: {}, document: { getElementById: el, addEventListener: (e, f) => { on[e] = f; } } });
    vm.runInContext(read("power-bank-check.js"), ctx); on.DOMContentLoaded();
    return el("result").innerHTML;
  };
  assert.match(run("20000"), /(?<!\d)74 Wh/);
  assert.doesNotMatch(run(""), /Enter both|err/);
});
