// Run: node --test tests/gcal-buttons.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { gcalUrl, gcalButton } = require("../schengen-ics.js");

const ua = (value) => Object.defineProperty(globalThis, "navigator", { value: { userAgent: value }, configurable: true });

test("Google Calendar button: Android only, opens the template page, sends no dates to Analytics", () => {
  const url = gcalUrl("Exit in 7 days & go", "20270101", "20270102", "a\nb");
  const q = new URL(url).searchParams;
  assert.ok(url.startsWith("https://calendar.google.com/calendar/render?action=TEMPLATE&"));
  assert.deepEqual([q.get("text"), q.get("dates"), q.get("details")], ["Exit in 7 days & go", "20270101/20270102", "a\nb"]);

  ua("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
  assert.equal(gcalButton("Add", url, "x_gcal_open"), null);

  const opened = [], events = [];
  globalThis.document = { createElement: (tag) => ({ tag }) };
  globalThis.window = { open: (u) => opened.push(u), gtag: (...a) => events.push(a) };
  ua("Mozilla/5.0 (Linux; Android 15; Pixel 9)");
  const b = gcalButton("Add", url, "x_gcal_open");
  assert.equal(b.tag, "button");
  b.onclick();
  assert.deepEqual(opened, [url]);
  assert.deepEqual(events, [["event", "x_gcal_open"]]);
  delete globalThis.document;
  delete globalThis.window;
});
