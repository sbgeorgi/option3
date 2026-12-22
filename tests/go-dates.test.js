// Run: node --test tests/go-dates.test.js
// /go/play?nsdates=... puts the trip dates into the Play install referrer only (B6ec232).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const go = () => import(pathToFileURL(path.join(__dirname, "..", "netlify/edge-functions/go.js")).href).then((m) => m.default);
const hit = async (url) => {
  const res = await (await go())(new Request("https://nomadswipe.com" + url, { headers: { "user-agent": "curl/8" } }), {});
  return res.headers.get("location");
};
const referrer = (loc) => decodeURIComponent(new URL(loc).searchParams.get("referrer"));

test("dates ride in the referrer, not in the utm params", async () => {
  const loc = await hit("/go/play/inline/holidays?nsdates=2027-02-12..2027-02-20");
  assert.equal(referrer(loc), "utm_source=nomadswipe.com&utm_medium=inline&utm_campaign=holidays&nsdates=2027-02-12..2027-02-20");
  assert.equal(new URL(loc).searchParams.get("utm_campaign"), "holidays");
});

test("malformed or missing dates leave the referrer as before", async () => {
  for (const q of ["", "?nsdates=", "?nsdates=2027-2-1", "?nsdates=2027-02-12%26nsshare%3Dx", "?nsdates=2027-02-12..x"]) {
    assert.equal(referrer(await hit("/go/play/inline/holidays" + q)), "utm_source=nomadswipe.com&utm_medium=inline&utm_campaign=holidays");
  }
});
