// Run: node --test tests/pto-stretcher.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { plan, cities, offDays, iso } = require("../pto-stretcher.js");
const data = require("../data/pto-stretcher-2027.json");

// Independent exhaustive search: any off-to-off window, any split, memoised on (day, leave left).
function brute(holidays, L) {
  const { off } = offDays(holidays), N = off.length, memo = new Map();
  const go = (i, l) => {
    if (i >= N) return 0;
    const key = i * 100 + l;
    if (memo.has(key)) return memo.get(key);
    let best = go(i + 1, l);
    if (off[i]) for (let b = i, c = 0; b < N && c <= l; b++) {
      if (!off[b]) { c++; continue; }
      if (c >= 1 && c <= l) best = Math.max(best, b - i + 1 + go(b + 1, l - c));
    }
    memo.set(key, best);
    return best;
  };
  return go(0, L);
}

test("plan matches exhaustive search for every country and 1-12 leave days", () => {
  for (const [cc, c] of Object.entries(data.countries)) for (let L = 1; L <= 12; L++) {
    const p = plan(c.holidays, L);
    const best = brute(c.holidays, L); // 0 = no off-to-off break fits: plan() then extends one, tested below
    if (best) assert.equal(p.reduce((s, w) => s + w.days, 0), best, `${cc} L=${L}`);
    else assert.ok(cc === "GB" && L <= 2 && p.length, `${cc} L=${L}`);
  }
});

test("breaks stay between 1 January 2027 and 3 January 2028, do not overlap, and never use more leave than given", () => {
  for (const c of Object.values(data.countries)) for (const L of [1, 5, 10, 25]) {
    const p = plan(c.holidays, L);
    assert.ok(p.reduce((s, w) => s + w.cost, 0) <= L);
    p.forEach((w, i) => {
      assert.ok(w.start >= "2027-01-01" && w.end <= "2028-01-03");
      assert.equal(w.leave.length, w.cost);
      if (i) assert.ok(w.start > p[i - 1].end);
    });
  }
});

test("one leave day around a Tuesday holiday gives a 4-day break (Portugal, Carnival Tue 9 Feb 2027)", () => {
  const p = plan([["2027-02-09", "Carnival"]], 1); // only that holiday: Mon 8 Feb is the bridge day
  assert.ok(p.some((w) => w.start === "2027-02-06" && w.end === "2027-02-09" && w.days === 4 && w.leave[0] === "2027-02-08"));
});

test("US: Friday 31 December 2027 is off, so a break can run to Sunday 2 January 2028", () => {
  const last = plan(data.countries.US.holidays, 10).at(-1);
  assert.equal(last.end, "2028-01-02");
  assert.ok(last.holidays.some((h) => h[0] === "2027-12-31") && !last.leave.includes("2027-12-31"));
});

test("UK: 3 leave days give 10 days off, up to the substitute bank holiday on Monday 3 January 2028", () => {
  const p = plan(data.countries.GB.holidays, 3);
  assert.deepEqual(p.map((w) => [w.start, w.end, w.days]), [["2027-12-25", "2028-01-03", 10]]);
});

test("UK: 1 or 2 leave days, too few to bridge, are added beside the Easter and Christmas bank holidays", () => {
  const got = (L) => plan(data.countries.GB.holidays, L).map((w) => [w.start, w.end, w.days, w.leave.join()]);
  assert.deepEqual(got(1), [["2027-03-25", "2027-03-29", 5, "2027-03-25"]]);
  assert.deepEqual(got(2), [["2027-03-25", "2027-03-29", 5, "2027-03-25"], ["2027-12-24", "2027-12-28", 5, "2027-12-24"]]);
});

test("input outside 1-40 days is rejected", () => {
  assert.throws(() => plan([], 0), /between 1 and 40/);
  assert.throws(() => plan([], 41), /between 1 and 40/);
});

test("cities: in-season only, short breaks stay in the visitor's region, used cities go last", () => {
  const list = [{ city: "A", region: "eu", best: [7] }, { city: "B", region: "am", best: [7] }, { city: "C", region: "eu", best: [7] }, { city: "D", region: "eu", best: [1] }];
  const short = { start: "2027-07-10", end: "2027-07-13", days: 4 }, long = { start: "2027-07-10", end: "2027-07-20", days: 11 };
  assert.deepEqual(cities(short, list, "eu", {}, 5).map((c) => c.city), ["A", "C"]);
  assert.deepEqual(cities(long, list, "eu", { A: 1 }, 5).map((c) => c.city), ["B", "C", "A"]);
  assert.equal(iso(0), "2027-01-01");
});

const { fromQuery, calendar } = require("../pto-stretcher.js");
const { fold } = require("../schengen-ics.js");

test("result link state is checked when read back", () => {
  const c = data.countries;
  assert.deepEqual(fromQuery("?c=PT&days=12", c), { c: "PT", days: 12 });
  for (const bad of ["?c=ZZ&days=0", "?c=toString&days=41", "?c=%3Cimg%3E&days=2.5", "?days=1e1", "?c=&days=-3", ""]) assert.deepEqual(fromQuery(bad, c), { c: null, days: null }, bad);
});

test("calendar has one all-day event per break, exclusive end, stable UID, CRLF, escaped and folded text", () => {
  const win = { start: "2027-12-25", end: "2027-12-31", days: 7, cost: 1, leave: ["2027-12-31"], holidays: [["2027-12-25", "Güemes; Day, a \\ b ".repeat(4)]] };
  const wins = [...plan(data.countries.AR.holidays, 10), win];
  const text = calendar(wins, "AR", "https://nomadswipe.com/pto-stretcher.html?c=AR&days=10", "20261223T000000Z", fold);
  assert.ok(text.startsWith("BEGIN:VCALENDAR\r\n") && text.endsWith("END:VCALENDAR\r\n"));
  assert.doesNotMatch(text.replace(/\r\n/g, ""), /[\r\n]/);
  assert.ok(text.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
  const whole = text.replace(/\r\n /g, "");
  assert.equal(whole.match(/BEGIN:VEVENT/g).length, wins.length);
  assert.ok(whole.includes("DTSTART;VALUE=DATE:20271225\r\nDTEND;VALUE=DATE:20280101\r\n"));
  assert.ok(whole.includes("UID:pto-AR-20271225-20271231@nomadswipe.com\r\n"));
  assert.ok(whole.includes("Güemes\\; Day\\, a \\\\ b"));
  assert.equal(whole.split("\\nYour result: https://nomadswipe.com/pto-stretcher.html?c=AR&days=10\\nPlan it in NomadSwipe: https://nomadswipe.com/go/app/ics/pto-stretcher\r\n").length, wins.length + 1);
});
