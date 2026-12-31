// The static limits table in carry-on-size.html must match data/carry-on-limits.json.
// After changing the data: CARRY_ON_WRITE=1 node --test tests/carry-on-table.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const PAGE = path.join(__dirname, "..", "carry-on-size.html");
const data = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "carry-on-limits.json"), "utf8"));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const size = (l) => (l.d ? `${l.d.join(" x ")} ${l.u}` : `${l.sum} ${l.u} in total`) + (l.alt ? ` (${l.alt.join(" x ")} ${l.altu || "cm"})` : "");
const limit = (l) => (l ? size(l) + (l.w ? `, ${l.w} ${l.wu}` : "") + (l.note ? `<span class="co-l">${esc(l.note)}</span>` : "") : "No size published");
const rows = data.airlines.map((a) => `<tr><th scope="row">${esc(a.name)}</th><td>${limit(a.cabin)}</td><td>${limit(a.personal)}</td><td><a href="${esc(a.url)}" rel="noopener">Official page</a><span class="co-l">${a.verified}</span></td></tr>`).join("\n");

test("the limits table on the page matches the data file", () => {
  const html = fs.readFileSync(PAGE, "utf8").replace(/\r\n/g, "\n");
  const body = /(<tbody id="co-limits">\n)([\s\S]*?)(\n<\/tbody>)/;
  if (process.env.CARRY_ON_WRITE) fs.writeFileSync(PAGE, html.replace(body, (_, a, b, c) => a + rows + c));
  else assert.equal(html.match(body)[2], rows);
});

test("the CSV holds the same limits, and the counts in the text follow it", () => {
  const { csv, holdsEuItem } = require("../data/carry_on_csv.js");
  assert.equal(fs.readFileSync(path.join(__dirname, "..", "data", "carry-on-limits.csv"), "utf8").replace(/\r?\n/g, "\r\n"), csv(data)); // node data/carry_on_csv.js
  const got = data.airlines.map((a) => holdsEuItem(a.personal)), yes = got.filter((x) => x === "yes").length, sized = got.filter(Boolean).length;
  for (const f of ["carry-on-size.html", "press/ideas.html"]) {
    const text = fs.readFileSync(path.join(__dirname, "..", f), "utf8");
    assert.match(text, new RegExp(`Of the ${data.airlines.length} airlines [^.]*?, ${sized} publish `), f);
    assert.match(text, new RegExp(`or(?: of| for)? ${yes} of them it is already 40 x 30 x 15 cm or larger`), f);
  }
});
