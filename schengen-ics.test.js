const assert = require("assert");
const { nextExit, ahead, ics } = require("./schengen-ics.js");
const trips = [{ entry: "2027-01-01", exit: "2027-02-20" }, { entry: "2027-05-01", exit: "2027-05-10" }];
const day = (iso) => Math.round(Date.parse(iso + "T00:00:00Z") / 86400000);
assert.strictEqual(nextExit(trips, "2027-01-15"), day("2027-02-20"));
assert.strictEqual(nextExit(trips, "2027-03-01"), day("2027-05-10"));
assert.strictEqual(nextExit(trips, "2027-02-20"), day("2027-05-10")); // leaving today: the next trip counts
assert.strictEqual(nextExit(trips, "2027-06-01"), null);
const cal = ics(day("2027-02-20"), "2027-01-15", "20270115T000000Z");
assert.strictEqual((cal.match(/BEGIN:VEVENT/g) || []).length, 3);
assert.ok(cal.includes("DTSTART;VALUE=DATE:20270121") && cal.includes("DTSTART;VALUE=DATE:20270213") && cal.includes("DTSTART;VALUE=DATE:20270219"));
assert.ok(cal.replace(/\r\n /g, "").includes("https://nomadswipe.com/go/app/ics/schengen-ics") && !cal.includes("play.google") && cal.endsWith("END:VCALENDAR\r\n"));
// reminders already past are left out: 10 days before exit keeps only the 7- and 1-day ones
assert.strictEqual((ics(day("2027-02-20"), "2027-02-10", "x").match(/BEGIN:VEVENT/g) || []).length, 2);
assert.deepStrictEqual(ahead(day("2027-02-20"), "2027-02-19"), [1]);
assert.deepStrictEqual(ahead(day("2027-02-20"), "2027-02-20"), []);
assert.ok(cal.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));

// The button: counts from today whatever "Check as of" says, names the reminders left, and is not offered over the limit.
let onResult; const added = [];
const el = () => ({}), out = { appendChild: (b) => added.push(b) };
global.document = { addEventListener: (_, f) => { onResult = f; }, getElementById: () => out, createElement: el };
delete require.cache[require.resolve("./schengen-ics.js")]; require("./schengen-ics.js");
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const show = (exit, asOf, violation) => { added.length = 0; onResult({ detail: { trips: [{ entry: inDays(0), exit: exit }], asOf: asOf, result: { violation: violation } } }); return added.map((b) => b.textContent); };
assert.deepStrictEqual(show(inDays(60), inDays(55), null), ["Add exit reminders to my calendar (30, 7 and 1 days before)"]);
assert.deepStrictEqual(show(inDays(3), inDays(0), null), ["Add exit reminders to my calendar (1 day before)"]);
assert.deepStrictEqual(show(inDays(60), inDays(0), inDays(50)), []);
console.log("schengen-ics ok");
