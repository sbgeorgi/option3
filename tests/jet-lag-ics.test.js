// Run: node --test tests/jet-lag-ics.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { fold } = require("../schengen-ics.js");

const root = path.join(__dirname, "..");

function run(search) {
  const els = {}, saved = [];
  const el = (id) => (els[id] ||= { value: "", add() {}, addEventListener() {} });
  const window = { NSIcs: { fold, save: (text, name) => saved.push({ text, name }) } };
  vm.runInNewContext(fs.readFileSync(path.join(root, "jet-lag.js"), "utf8"), {
    window, document: { getElementById: el }, location: { search }, history: { replaceState() {} },
    Option: function () {}, URLSearchParams, Intl, Date, console,
  });
  return { els, saved };
}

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
  assert.equal(whole.split("DESCRIPTION:Your jet lag plan: https://nomadswipe.com/jet-lag.html?from=new-york&to=lisbon&bed=23:00&wake=07:00&date=2027-03-16\r\n").length, 9);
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

test("the page loads the shared calendar code before the planner", () => {
  const html = fs.readFileSync(path.join(root, "jet-lag.html"), "utf8");
  assert.ok(html.indexOf('src="schengen-ics.js"') > 0 && html.indexOf('src="schengen-ics.js"') < html.indexOf('src="jet-lag.js"'));
});
