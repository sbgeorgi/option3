// Run: node --test tests/packing-ticks.test.js
const test = require("node:test");
const assert = require("node:assert/strict");

const fake = () => { const m = {}; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } }; };

for (const file of ["packing-list.js", "packing-list-pt.js"]) {
const P = require("../" + file);

test(file + ": ticks come back for the same list only, and unticking everything clears them", () => {
  const s = fake(), store = () => s;
  P.writeTicks(store, "ns_pack:lisbon:5:7", ["Earphones"]);
  assert.deepEqual(P.readTicks(store, "ns_pack:lisbon:5:7"), ["Earphones"]);
  assert.deepEqual(P.readTicks(store, "ns_pack:lisbon:6:7"), []);
  P.writeTicks(store, "ns_pack:lisbon:5:7", []);
  assert.deepEqual(s.m, {});
});

test(file + ": a list without weather items keeps the weather ticks", () => {
  assert.deepEqual(P.mergeTicks(["Umbrella", "Passport"], ["Passport", "Earphones"], ["Earphones"]), ["Umbrella", "Earphones"]);
});

test(file + ": blocked or damaged storage never breaks the list", () => {
  const blocked = () => { throw new Error("SecurityError"); };
  assert.deepEqual(P.readTicks(blocked, "k"), []);
  assert.doesNotThrow(() => P.writeTicks(blocked, "k", ["a"]));
  const s = fake(); s.m.k = "{not json"; assert.deepEqual(P.readTicks(() => s, "k"), []);
  s.m.k = "{}"; assert.deepEqual(P.readTicks(() => s, "k"), []);
});
}
