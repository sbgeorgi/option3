// Run: node --test tests/day-count-saved.test.js
// B764b13: the 183-day counter saves the visitor's stays on this device; a shared link wins and replaces them only after an edit.
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { dom, read } = require("./tool-dom.js");

const PAGE = "https://nomadswipe.com/day-count.html";
const MINE = "2026-02-01_2026-02-10";
const THEIRS = "2026-03-01_2026-03-05";

function storage(data = {}) {
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; }, removeItem: (k) => { delete data[k]; } };
}
const saved = (o) => storage({ ns_day_count: JSON.stringify(o) });
const stored = (s) => JSON.parse(s.data.ns_day_count);

function open(store, url = PAGE) {
  const p = dom({ url, files: [], globals: { localStorage: store } });
  const make = p.ctx.document.createElement;
  p.ctx.document.createElement = (tag) => {
    const n = make(tag);
    if (tag === "li") n.subs = { ".dc-a": make("input"), ".dc-b": make("input"), ".dc-x": make("button") };
    return n;
  };
  vm.runInContext(read("day-count.js"), p.ctx);
  p.rows = () => p.el("dc-rows").children.map((li) => li.subs[".dc-a"].value + "_" + li.subs[".dc-b"].value).join(",");
  p.change = (type) => p.el("dc-form").on.change.forEach((f) => f({ target: { type } }));
  p.type = (row, a, b) => { const s = p.el("dc-rows").children[row].subs; s[".dc-a"].value = a; s[".dc-b"].value = b; p.change("date"); };
  return p;
}

test("the example is not saved until a date changes", () => {
  const store = storage(), p = open(store);
  assert.equal(p.el("dc-kept").hidden, true);
  p.el("dc-form").fire("submit");
  p.change("select-one");
  assert.deepEqual(store.data, {});
});

test("entered stays, window, year and country come back on the next visit", () => {
  const store = storage(), p = open(store);
  p.type(0, "2026-02-01", "2026-02-10");
  p.el("dc-rows").children[1].subs[".dc-x"].onclick();
  p.el("dc-country").value = "Portugal";
  p.el("dc-mode").value = "rolling";
  p.el("dc-year").value = "2025";
  p.change("text");
  assert.deepEqual(stored(store), { s: MINE, w: "rolling", y: "2025", c: "Portugal" });
  assert.equal(p.el("dc-kept").hidden, false);

  const again = open(store);
  assert.equal(again.rows(), MINE);
  assert.equal(again.el("dc-mode").value, "rolling");
  assert.equal(again.el("dc-year").value, "2025");
  assert.equal(again.el("dc-country").value, "Portugal");
  assert.equal(again.el("dc-kept").hidden, false);
  assert.doesNotMatch(again.loc.href, /2026-0|[?&]s=/);
  assert.equal(open(store, PAGE + "?w=year&y=2026").rows(), MINE, "an address left by a count restores them too");
  again.type(0, "2026-02-01", "");
  assert.equal(stored(store).s, MINE, "a half-typed date keeps what is saved");
});

test("a shared link wins and replaces the saved stays only after a date edit", () => {
  const store = saved({ s: MINE, w: "rolling", y: "2025", c: "Portugal" }), before = store.data.ns_day_count;
  const p = open(store, PAGE + "?s=" + THEIRS);
  assert.equal(p.rows(), THEIRS);
  assert.equal(p.el("dc-country").value, "");
  assert.equal(p.el("dc-mode").value, "year");
  p.el("dc-form").fire("submit");
  p.change("select-one");
  assert.equal(store.data.ns_day_count, before);
  p.type(0, "2026-03-01", "2026-03-06");
  assert.equal(stored(store).s, "2026-03-01_2026-03-06");
});

test("Clear removes the saved stays and empties their rows, not a shared link's", () => {
  const store = saved({ s: MINE, c: "Portugal" }), p = open(store);
  p.el("dc-clear").onclick();
  assert.deepEqual(store.data, {});
  assert.equal(p.rows(), "_");
  assert.equal(p.el("dc-country").value, "");
  assert.equal(p.el("dc-kept").hidden, true);
  assert.match(p.el("result").innerHTML, /Saved stays cleared/);
  p.change("select-one");
  assert.deepEqual(store.data, {});

  const other = saved({ s: MINE }), q = open(other, PAGE + "?s=" + THEIRS);
  q.el("dc-clear").onclick();
  assert.deepEqual(other.data, {});
  assert.equal(q.rows(), THEIRS);
});

test("a saved stay that ends before it starts survives Count and a reload as the visitor's own", () => {
  const BAD = MINE + ",2026-05-10_2026-05-01", store = saved({ s: BAD });
  const again = open(store, PAGE + "?s=" + MINE);
  assert.equal(again.rows(), BAD);
  assert.equal(again.el("dc-kept").hidden, false);
  again.el("dc-country").value = "Spain";
  again.change("text");
  assert.equal(stored(store).c, "Spain");
});

test("the page and llms-full.txt never claim stays are unsaved while the counter stores them", () => {
  for (const f of ["day-count.html", "llms-full.txt"]) assert.doesNotMatch(read(f), /never sent to us or saved/, f);
});

test("unreadable or blocked storage leaves the page as before", () => {
  const no = () => { throw new Error("blocked"); };
  for (const store of [storage({ ns_day_count: "{oops" }), saved({ s: 5 }), saved({ s: "x_y" }), saved(null), { getItem: no, setItem: no, removeItem: no }]) {
    const p = open(store);
    assert.match(p.el("result").innerHTML, /<strong>127<\/strong> of 183/);
    assert.equal(p.el("dc-kept").hidden, true);
    p.type(0, "2026-02-01", "2026-02-10");
    p.el("dc-form").fire("submit");
    assert.match(p.el("result").innerHTML, /of 183/);
  }
});
