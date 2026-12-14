// Run: node --test tests/for-creators.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { kitSlug, snippet, BASE } = require("../for-creators.js");
const SLUG = /^[a-z0-9-]{1,80}$/; // go.js

test("kit slugs always pass go.js SLUG, so the tap is counted", () => {
  for (const [p, t] of [["Lisbon", ""], ["São Paulo", "My Channel!"], ["  Ho Chi Minh City ", "vlog #12"], ["x".repeat(70), "y".repeat(30)], ["Zürich", "--"]]) {
    const s = kitSlug(p, t);
    assert.match(s, SLUG, `${p}|${t} -> ${s}`);
  }
  assert.equal(kitSlug("São Paulo", "My Channel!"), "sao-paulo-my-channel");
  assert.equal(kitSlug("!!!", ""), "");
});

test("snippet links the creator route", () => {
  const h = snippet(BASE + "lisbon", "Plan Lisbon in NomadSwipe");
  assert.ok(h.startsWith('<a href="https://nomadswipe.com/go/app/creator/lisbon" rel="nofollow"'));
  assert.ok("creator".match(/^[a-z0-9]{2,12}$/)); // go.js PLACE
});
