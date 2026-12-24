// Run: node --test tests/go-city.test.js
// The install link of a city page names the city as the app knows it, so the first deck opens there (B7e2334).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ANDROID = { headers: { "user-agent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120.0.0.0 Mobile Safari/537.36" } };
const go = import(pathToFileURL(path.join(__dirname, "..", "netlify/edge-functions/go.js"))).then((m) => m.default);
const city = async (p) => {
  const r = await (await go)(new Request("https://nomadswipe.com" + p, ANDROID), {});
  return /utm_content=city-([a-z0-9-]+)/.exec(new URL(r.headers.get("location")).searchParams.get("referrer"))?.[1];
};

for (const [slug, want] of [
  ["best-time-lisbon", "lisbon"], ["best-time-new-york-city", "new-york-city"], ["how-much-is-a-week-in-chicago", "chicago"],
  ["5-days-in-nyc-itinerary", "new-york-city"], ["best-travel-app-for-nyc", "new-york-city"], ["what-is-closed-on-monday-in-budapest", "budapest"],
  ["rome-2-day-itinerary", "rome"], ["athens-two-day-itinerary", "athens"], ["how-to-plan-a-trip-to-mexico-city", "mexico-city"],
  ["best-time", undefined], ["1-day-tour-itinerary-example", undefined], ["how-to-plan-a-group-trip", undefined],
]) test(`${slug} -> ${want || "no city"}`, async () => { for (const kind of ["app/qr", "play/inline"]) assert.equal(await city(`/go/${kind}/${slug}`), want); });
