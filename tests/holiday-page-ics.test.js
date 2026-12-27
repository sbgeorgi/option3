// Run: node --test tests/holiday-page-ics.test.js
// B9a0b53: four holiday pages link a calendar whose events match the dates the page prints and lead back to the page.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const WANT = {
  "pt/carnaval-2027": ["20270204-20270205", "20270205-20270207", "20270206-20270210", "20270207-20270210", "20270210-20270211"],
  "es/semana-santa-2027": ["20270321-20270322", "20270325-20270326", "20270326-20270327", "20270328-20270329"],
  "es/data/dia-de-muertos-2027": ["20271101-20271102", "20271102-20271103"],
  "id/libur-panjang-2027": null, // compared with the page's own two tables
};
const ymd = (d, plus) => new Date(Date.parse(d) + plus * 864e5).toISOString().slice(0, 10).replace(/-/g, "");
const listed = (html) => [...html.split("Daftar resmi libur nasional 2027 (18 hari)</h2>")[1].matchAll(/<time datetime="(2027-\d\d-\d\d)">[^<]*<\/time><\/th><td>/g)]
  .map((m) => ymd(m[1], 0) + "-" + ymd(m[1], 1)).sort();

for (const page of Object.keys(WANT)) {
  test(page + ": the calendar matches the page", () => {
    const html = read(page + ".html"), raw = read(page + ".ics"), file = "nomadswipe.com/" + page + ".ics";
    assert.ok(!/[^\r]\n/.test(raw), "CRLF line ends");
    assert.ok(raw.split("\r\n").every((l) => Buffer.byteLength(l) <= 75), "75 octets a line");
    const ics = raw.replace(/\r\n /g, "");
    const got = ics.split("BEGIN:VEVENT").slice(1).map((e) => /DTSTART;VALUE=DATE:(\d+)/.exec(e)[1] + "-" + /DTEND;VALUE=DATE:(\d+)/.exec(e)[1]);
    assert.deepEqual(got, WANT[page] || listed(html));
    if (!WANT[page]) assert.equal(got.length, 26);
    assert.equal(ics.split("\r\nURL:https://nomadswipe.com/" + page + ".html\r\n").length - 1, got.length);
    assert.equal(new Set(ics.match(/UID:.*/g)).size, got.length);
    assert.equal(html.split('class="add-ics"').length, 2);
    for (const href of ["webcal://" + file, "cid=webcal%3A%2F%2F" + file.replace(/\//g, "%2F"), `href="/${page}.ics"`]) assert.ok(html.includes(href), href);
  });
}
