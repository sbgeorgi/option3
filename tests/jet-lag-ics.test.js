// Run: node --test tests/jet-lag-ics.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { fold, gcalUrl } = require("../schengen-ics.js");

const root = path.join(__dirname, "..");

function run(search, now) {
  const els = {}, saved = [], links = [];
  const el = (id) => (els[id] ||= { value: "", add() {}, addEventListener() {}, after() {} });
  const Clock = class extends Date { constructor(...a) { a.length ? super(...a) : super(Clock.now()); } static now() { return now ? Date.parse(now) : Date.now(); } };
  const window = { NSDest: { slug: require("../static/ns/dest.js").slug, apply() {} }, NSIcs: { fold, save: (text, name) => saved.push({ text, name }), gcalUrl,
    gcalButton: (label, url) => (links.push({ label, dates: new URL(url).searchParams.get("dates") }), {}) } };
  vm.runInNewContext(fs.readFileSync(path.join(root, "jet-lag.js"), "utf8"), {
    window, document: { getElementById: el }, location: { search }, history: { replaceState() {} },
    Option: function () {}, URLSearchParams, Intl, Date: Clock, console,
  });
  return { els, saved, links };
}

test("the Google Calendar button offers the next bedtime of the .ics, never one that has passed", () => {
  const q = "?from=new-york&to=lisbon&bed=23:00&wake=07:00&date=2027-03-16";
  for (const [now, want] of [["2027-03-01T00:00:00Z", "20270314T030000Z"], ["2027-03-14T12:00:00Z", "20270315T010000Z"], ["2027-03-16T12:00:00Z", "20270316T230000Z"]]) {
    const { els, saved, links } = run(q, now);
    assert.deepEqual(links.map((l) => l.dates.split("/")[0]), [want], now);
    els["jl-ics"].onclick();
    assert.ok(saved[0].text.includes("DTSTART:" + want), now);
  }
  assert.equal(run(q, "2027-04-01T00:00:00Z").links.length, 0, "plan over: no button");
});

test("one bed and one wake event per plan day, in the zone of that day, across a clock change", () => {
  const { els, saved } = run("?from=new-york&to=lisbon&bed=23:00&wake=07:00&date=2027-03-16");
  assert.match(els.result.innerHTML, /id="jl-ics"/);
  els["jl-ics"].onclick();
  const { text, name } = saved[0];
  assert.equal(name, "jet-lag-plan.ics");
  assert.ok(text.startsWith("BEGIN:VCALENDAR\r\n") && text.endsWith("END:VCALENDAR\r\n"));
  assert.ok(text.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
  const whole = text.replace(/\r\n /g, "");
  // New York is UTC-5 on 13 March 2027 and UTC-4 from the 14th; the arrival day is Lisbon time (UTC+0).
  assert.deepEqual([...whole.matchAll(/DTSTART:(\S+)/g)].map((m) => m[1]), [
    "20270314T030000Z", "20270314T100000Z", "20270315T010000Z", "20270315T090000Z",
    "20270316T000000Z", "20270316T080000Z", "20270316T230000Z", "20270317T070000Z"]);
  assert.equal(whole.split("DESCRIPTION:Your jet lag plan: https://nomadswipe.com/jet-lag.html?from=new-york&to=lisbon&bed=23:00&wake=07:00&date=2027-03-16&arrive=2027-03-16\\nPlan what to see on NomadSwipe: https://nomadswipe.com/go/app/ics/jet-lag?d=lisbon\r\n").length, 9);
  const unpicked = run("?from=new-york&date=2027-03-16");
  unpicked.els["jl-ics"].onclick();
  assert.ok(unpicked.saved[0].text.replace(/\r\n /g, "").includes("https://nomadswipe.com/go/app/ics/jet-lag\r\n"), "default city: no ?d=");
});

test("a bedtime after midnight falls on the next calendar day", () => {
  const { els, saved } = run("?from=lisbon&to=london&bed=01:00&wake=09:00&date=2027-01-10");
  assert.doesNotMatch(els.result.innerHTML, /jl-ics/, "same clock: no plan, no calendar");
  assert.equal(typeof els["jl-print"].onclick, "function");
  const far = run("?from=lisbon&to=tokyo&bed=01:00&wake=09:00&date=2027-01-10");
  far.els["jl-ics"].onclick();
  assert.match(far.saved[0].text, /DTSTART:20270108T000000Z/, "bed 00:00 on the night of 7 January");
  assert.equal(saved.length, 0);
});

// [bedtime or wake, local hour] of each event as the traveller reads it in the zone of that day.
function events(search, homeTz, awayTz) {
  const { els, saved } = run(search);
  els["jl-ics"].onclick();
  return [...saved[0].text.replace(/\r\n /g, "").matchAll(/DTSTART:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/g)].map((m, i) => {
    const t = new Date(Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5]));
    return { t: +t, local: t.toLocaleString("sv-SE", { timeZone: i < 6 ? homeTz : awayTz }).slice(0, 16) };
  });
}

test("arrival events fall on the day the traveller lands", () => {
  const la = "America/Los_Angeles", syd = "Australia/Sydney", ny = "America/New_York", lon = "Europe/London";
  const arrivalDay = (from, to, a, b) => events(`?from=${from}&to=${to}&bed=23:00&wake=07:00&date=2027-03-10`, a, b).slice(6).map((e) => e.local);
  assert.deepEqual(arrivalDay("los-angeles", "sydney", la, syd), ["2027-03-12 23:00", "2027-03-13 07:00"]);
  assert.deepEqual(arrivalDay("sydney", "los-angeles", syd, la), ["2027-03-10 23:00", "2027-03-11 07:00"]);
  assert.deepEqual(arrivalDay("new-york", "london", ny, lon), ["2027-03-11 23:00", "2027-03-12 07:00"]);
});

test("no arrival event before the last home event, over every pair from five home cities", () => {
  const cities = [...fs.readFileSync(path.join(root, "jet-lag.js"), "utf8").matchAll(/'?([a-z-]+)'?: \['[^']+', '[A-Z]/g)].map((m) => m[1]);
  assert.equal(cities.length, 38);
  let plans = 0;
  for (const from of ["los-angeles", "new-york", "london", "sydney", "tokyo"]) for (const to of cities) for (const extra of ["", "&arrive=2027-03-09"]) {
    const { els, saved } = run(`?from=${from}&to=${to}&bed=23:00&wake=07:00&date=2027-03-10${extra}`);
    if (!els["jl-ics"]?.onclick) continue;
    els["jl-ics"].onclick();
    const t = [...saved[0].text.matchAll(/DTSTART:(\d{8}T\d{4})/g)].map((m) => m[1]);
    assert.ok(t[6] > t[5], `${from} to ${to}${extra}`);
    plans++;
  }
  assert.ok(plans > 300);
});

test("the arrival date stays in the shared link, and one before departure is corrected out loud", () => {
  const q = "?from=new-york&to=london&bed=23:00&wake=07:00&date=2027-03-10";
  assert.equal(run(q + "&arrive=2027-03-10").els["jl-arrive"].value, "2027-03-10");
  assert.equal(run(q).els["jl-arrive"].value, "2027-03-11");
  const bad = run(q + "&arrive=2027-03-01");
  assert.equal(bad.els["jl-arrive"].value, "2027-03-11");
  assert.match(bad.els.result.innerHTML, /does not fit this flight/);
});

test("city names that are object keys do not crash the planner", () => {
  const { els } = run("?from=constructor&to=__proto__");
  assert.deepEqual([els["jl-from"].value, els["jl-to"].value], ["new-york", "lisbon"]);
  for (const f of ["packing-list.js", "packing-list-pt.js"]) assert.match(fs.readFileSync(path.join(root, f), "utf8"), /hasOwnProperty\.call\(CITIES, q\.get\('city'\)\)/);
});

test("the page loads the shared calendar code before the planner", () => {
  const html = fs.readFileSync(path.join(root, "jet-lag.html"), "utf8");
  assert.ok(html.indexOf('src="schengen-ics.js"') > 0 && html.indexOf('src="schengen-ics.js"') < html.indexOf('src="jet-lag.js"'));
});
