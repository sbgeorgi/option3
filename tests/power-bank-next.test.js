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
