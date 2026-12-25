// Run: node --test tests/itin-export.test.js
// Bfd2023: day-plan pages carry plan JSON, and the .ics builder emits valid timed and all-day events.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildIcs, buildNotes, sendPlan, nextWeekday } = require("../static/ns/itin-export.js");
const root = path.join(__dirname, "..");
const PAGES = ["5-days-in-nyc-itinerary", "chicago-2-day-itinerary", "las-vegas-2-day-itinerary", "buenos-aires-2-day-itinerary", "abu-dhabi-2-day-itinerary"];
// B6c584f: plans with no set times, copied from each page's own text.
const UNTIMED = ["lisbon-2-day-itinerary", "rome-2-day-itinerary", "barcelona-2-day-itinerary", "athens-two-day-itinerary", "budapest-3-day-itinerary", "how-to-plan-a-trip-to-mexico-city"];
PAGES.push(...UNTIMED);
const words = (html) => html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, "")
  .replace(/&([a-z])(acute|grave|uml|circ|tilde|cedil);/gi, (_, c, m) => (c + { acute: "\u0301", grave: "\u0300", uml: "\u0308", circ: "\u0302", tilde: "\u0303", cedil: "\u0327" }[m]).normalize("NFC"))
  .replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/\s+/g, " ");

function planOf(slug) {
  const s = fs.readFileSync(path.join(root, "alternatives", slug + ".html"), "utf8");
  const m = /<script type="application\/json" data-plan-json>([\s\S]*?)<\/script>/.exec(s);
  assert.ok(m, slug + " has plan JSON");
  assert.ok(s.includes('src="/static/ns/itin-export.js"'), slug + " loads the script");
  return JSON.parse(m[1]);
}

test("each day-plan page has a plan whose .ics parses", () => {
  for (const slug of PAGES) {
    const plan = planOf(slug);
    assert.equal(plan.slug, slug);
    assert.ok(plan.days.length >= 2, slug);
    const ics = buildIcs(plan, new Date(2027, 0, 9), new Date(Date.UTC(2026, 11, 19)));
    assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"), slug);
    const begins = (ics.match(/BEGIN:VEVENT/g) || []).length;
    assert.equal(begins, (ics.match(/END:VEVENT/g) || []).length, slug);
    const expected = plan.days.reduce((n, d) => n + (d.stops.filter((x) => x.time).length || 1), 0) /* untimed stops share one all-day entry */;
    assert.equal(begins, expected, slug);
    for (const line of ics.split("\r\n")) assert.ok(line.length <= 75, slug + " folded: " + line);
  }
});

test("timed stops get start, end and escaped text; day 2 is the next date", () => {
  const plan = { slug: "x", title: "T", days: [{ label: "Day 1", stops: [{ time: "9:00", place: "A, B; C", addr: "1 St" }, { time: "10:30", place: "D", addr: "" }] }, { label: "Day 2", stops: [{ time: "23:30", place: "E", addr: "" }] }] };
  const ics = buildIcs(plan, new Date(2026, 11, 31), new Date(Date.UTC(2026, 11, 19)));
  assert.ok(ics.includes("DTSTART:20261231T090000\r\nDTEND:20261231T103000"));
  assert.ok(ics.includes("SUMMARY:A\\, B\\; C"));
  assert.ok(ics.includes("DTSTART:20270101T233000\r\nDTEND:20270102T003000"), "rolls past midnight and year end");
  assert.ok(buildNotes(plan, null).includes("- 9:00 A, B; C, 1 St"));
});

test("all-day days use DATE values", () => {
  const ics = buildIcs({ slug: "y", title: "T", days: [{ label: "Day 1: Harbor", stops: [], note: "Morning: a" }] }, new Date(2027, 1, 28), new Date(0));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20270228\r\nDTEND;VALUE=DATE:20270301"));
});

test("calendar and notes link the app; only the sent text tags the page link", () => {
  const plan = { slug: "x-2-day-itinerary", title: "T", days: [{ label: "Day 1", stops: [{ time: "9:00", place: "A" }] }, { label: "Day 2", stops: [], note: "n" }] };
  const app = "https://nomadswipe.com/go/app/ics/x-2-day-itinerary", page = "https://nomadswipe.com/alternatives/x-2-day-itinerary.html";
  const ics = buildIcs(plan, new Date(2027, 0, 1), new Date(0)).replace(/\r\n /g, "");
  assert.equal(ics.split("From " + page + "\\nPlan it in NomadSwipe: " + app + "\r\n").length - 1, 2, "timed and all-day events");
  assert.ok(buildNotes(plan, null).endsWith(page + "\nPlan it in NomadSwipe: " + app));
  assert.ok(buildNotes(plan, null, true).endsWith(page + "?utm_source=share_sheet\nPlan it in NomadSwipe: " + app));
});

test("send uses the share sheet, copies without one, and a cancelled share does neither", async () => {
  async function send(share) {
    const copied = [], events = [];
    await sendPlan(share ? { share } : {}, "T", "the plan", (t) => copied.push(t), (m) => events.push(m));
    return { copied, events };
  }
  let got;
  assert.deepEqual(await send((d) => { got = d; return Promise.resolve(); }), { copied: [], events: ["native"] });
  assert.deepEqual(got, { title: "T", text: "the plan" });
  assert.deepEqual(await send(() => Promise.reject(Object.assign(new Error(), { name: "AbortError" }))), { copied: [], events: ["native"] });
  assert.deepEqual(await send(() => Promise.reject(new Error("no"))), { copied: ["the plan"], events: ["native", "copy"] });
  assert.deepEqual(await send(null), { copied: ["the plan"], events: ["copy"] });
});

test("each day-plan page has the send button", () => {
  for (const slug of PAGES) assert.match(fs.readFileSync(path.join(root, "alternatives", slug + ".html"), "utf8"), /data-plan-send>Send this plan</, slug);
});

test("untimed plans: every stop and address is on the page, in order, and listed in that day's calendar entry", () => {
  for (const slug of UNTIMED) {
    const plan = planOf(slug), page = words(fs.readFileSync(path.join(root, "alternatives", slug + ".html"), "utf8"));
    const events = buildIcs(plan, new Date(2027, 0, 4), new Date(0)).replace(/\r\n /g, "").split("BEGIN:VEVENT").slice(1);
    assert.equal(events.length, plan.days.length, slug + " one all-day entry a day");
    plan.days.forEach((day, i) => {
      let at = -1;
      const listed = day.stops.map((s) => {
        for (const v of [s.place, s.addr].filter(Boolean)) assert.ok(page.includes(v), slug + " page has " + v);
        const found = events[i].indexOf("- " + s.place.replace(/[;,]/g, "\\$&"));
        assert.ok(found > at, slug + " day " + (i + 1) + " lists " + s.place + " in order");
        at = found;
      });
      assert.ok(listed.length, slug);
    });
  }
});

test("the first day offered is a weekday the plan works on", () => {
  const friday = new Date(2026, 11, 25);
  assert.equal(nextWeekday(planOf("how-to-plan-a-trip-to-mexico-city").weekday, friday).getDay(), 1);
  assert.equal(nextWeekday(planOf("budapest-3-day-itinerary").weekday, friday).toDateString(), "Fri Jan 01 2027");
  assert.equal(planOf("rome-2-day-itinerary").weekday, undefined);
  // Saturday would put the Fed Money Museum (Chicago) and the Met (New York, day 5) on a closed day.
  for (const slug of ["chicago-2-day-itinerary", "5-days-in-nyc-itinerary"]) assert.equal(planOf(slug).weekday, 5, slug);
});
