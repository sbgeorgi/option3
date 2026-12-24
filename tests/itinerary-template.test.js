// Run: node --test tests/itinerary-template.test.js
// The sheet's real inline script on a stub DOM: fields survive a reload, Clear empties them, the copied text ends with the page link.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "itinerary-template.html"), "utf8");
const script = /<script>\s*(\(function \(\) \{\s*document\.documentElement[\s\S]*?)<\/script>/.exec(html)[1];

function open(storage) {
  const on = {}, made = {}, copied = [];
  const fields = [{ value: "" }, { value: "" }, { value: "" }];
  const el = (id) => made[id] || (made[id] = { value: "", addEventListener(e, f) { on[id + ":" + e] = f; } });
  vm.runInNewContext(script, {
    document: {
      documentElement: { classList: { add() {} } }, getElementById: el,
      querySelector: () => el("sheet"),
      querySelectorAll: (s) => (s === ".sheet input" ? fields : []),
    },
    window: { confirm: () => true, print() {} },
    navigator: { clipboard: { writeText: (t) => { copied.push(t); return Promise.resolve(); } } },
    localStorage: storage,
  });
  return { fields, on, copied };
}

const memory = () => {
  const m = {};
  return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } };
};

test("typed fields are restored after a reload and Clear removes them", () => {
  const s = memory(), a = open(s);
  a.fields[1].value = "Lisbon <b>";
  a.on["sheet:input"]();
  const b = open(s);
  assert.equal(b.fields[1].value, "Lisbon <b>");
  b.on["clear-btn:click"]();
  assert.equal(b.fields[1].value, "");
  assert.deepEqual(s.m, {});
  assert.match(html, /id="clear-btn">Clear</);
});

test("storage that throws leaves the page working, and the copied plan ends with the page link", () => {
  const boom = () => { throw new Error("private mode"); };
  const p = open({ getItem: boom, setItem: boom, removeItem: boom });
  p.on["sheet:input"]();
  p.on["clear-btn:click"]();
  p.on["copy-btn:click"]();
  assert.ok(p.copied[0].endsWith("\nMade with https://nomadswipe.com/itinerary-template.html?utm_source=copy_sheet"));
});

test("the page and llms-full.txt never claim typed text is unsaved while the sheet stores it", () => {
  const llms = fs.readFileSync(path.join(__dirname, "..", "llms-full.txt"), "utf8");
  assert.match(html, /localStorage\.setItem\(KEY/);
  for (const t of [html, llms]) assert.doesNotMatch(t, /nothing you type is saved|reloading the page clears/i);
});
