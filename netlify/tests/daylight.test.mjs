import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { sunTimes, rows } = createRequire(import.meta.url)("../../daylight.js");
const hm = (ms, tz) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(ms));
const mins = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
const near = (got, want) => assert.ok(Math.abs(mins(got) - mins(want)) <= 3, `${got} vs ${want}`);

test("sunrise and sunset match published times within 3 minutes", () => {
  for (const [y, m, d, lat, lon, tz, rise, set] of [
    [2026, 12, 21, 38.7223, -9.1393, "Europe/Lisbon", "07:51", "17:18"],
    [2026, 6, 21, 32.2226, -110.9747, "America/Phoenix", "05:19", "19:33"],
    [2026, 12, 21, -34.6037, -58.3816, "America/Argentina/Buenos_Aires", "05:36", "20:06"],
  ]) {
    const s = sunTimes(y, m, d, lat, lon);
    near(hm(s.rise, tz), rise);
    near(hm(s.set, tz), set);
  }
});

test("polar cases and range limits", () => {
  assert.equal(sunTimes(2026, 6, 21, 78, 15).polar, "day");
  assert.equal(sunTimes(2026, 12, 21, 78, 15).polar, "night");
  assert.equal(rows("lisbon", new Date(Date.UTC(2026, 11, 1)), new Date(Date.UTC(2027, 2, 1))).days.length, 31);
  assert.equal(rows("lisbon", new Date(Date.UTC(2026, 11, 5)), new Date(Date.UTC(2026, 11, 1))), null);
  assert.equal(rows("nowhere", new Date(Date.UTC(2026, 11, 1)), new Date(Date.UTC(2026, 11, 2))), null);
});
