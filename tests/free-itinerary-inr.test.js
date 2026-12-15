// Run: node --test tests/free-itinerary-inr.test.js
// Ba4ee7a: the rupee column on free-itinerary-planner-apps must match the stated ECB rate and keep the India Play link.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "..", "alternatives", "free-itinerary-planner-apps.html"), "utf8");
const sec = html.slice(html.indexOf('<h2 id="rupees">'), html.indexOf('<h2 id="nomadswipe">'));
const inr = (n) => Math.round(n).toLocaleString("en-US");

test("rupee section exists and is dated", () => {
  assert.ok(sec.length > 500);
  assert.match(sec, /14 December 2026/);
  assert.equal((html.match(/₹/g) || []).length >= 6, true);
});

test("rate and rupee prices agree with the ECB figures quoted", () => {
  const rate = 99.145 / 1.0754;
  assert.match(sec, new RegExp("₹" + rate.toFixed(2).replace(".", "\\.")));
  for (const usd of [39.99, 49]) assert.ok(sec.includes("about ₹" + inr(usd * rate)), `missing INR for $${usd}`);
});

test("India Play link goes through the counted /go/play route", () => {
  assert.ok(sec.includes('href="/go/play/in/free-itinerary-planner-apps"'));
});
