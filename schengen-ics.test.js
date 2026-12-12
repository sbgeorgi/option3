const assert = require("assert");
const { nextExit, ics } = require("./schengen-ics.js");
const trips = [{ entry: "2027-01-01", exit: "2027-02-20" }, { entry: "2027-05-01", exit: "2027-05-10" }];
const day = (iso) => Math.round(Date.parse(iso + "T00:00:00Z") / 86400000);
assert.strictEqual(nextExit(trips, "2027-01-15"), day("2027-02-20"));
assert.strictEqual(nextExit(trips, "2027-03-01"), day("2027-05-10"));
assert.strictEqual(nextExit(trips, "2027-06-01"), null);
const cal = ics(day("2027-02-20"), "2027-01-15", "20270115T000000Z");
assert.strictEqual((cal.match(/BEGIN:VEVENT/g) || []).length, 3);
assert.ok(cal.includes("DTSTART;VALUE=DATE:20270121") && cal.includes("DTSTART;VALUE=DATE:20270213") && cal.includes("DTSTART;VALUE=DATE:20270219"));
assert.ok(cal.includes("utm_content=schengen-ics") && cal.endsWith("END:VCALENDAR\r\n"));
// reminders already past are left out: 10 days before exit keeps only the 7- and 1-day ones
assert.strictEqual((ics(day("2027-02-20"), "2027-02-10", "x").match(/BEGIN:VEVENT/g) || []).length, 2);
console.log("schengen-ics ok");
