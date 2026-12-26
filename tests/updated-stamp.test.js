// The "Updated <date>." line a reader sees must match the dateModified search engines read (Ba04638).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// Every stamp that opens a sentence counts; quoted store listings ("Updated on Nov 2, 2026") do not match.
const mismatch = html => {
  const mods = [...html.matchAll(/"dateModified"\s*:\s*"(\d{4}-\d\d-\d\d)/g)].map(m => m[1]).sort();
  if (!mods.length) return null;
  const stamps = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "").matchAll(/(?:>|\. )\s*(?:Last updated|Updated) (\d{1,2}) ([A-Z][a-z]+) (20\d\d)[.:]/g);
  const wrong = [...stamps].map(s => `${s[3]}-${String(MONTHS.findIndex(m => m.startsWith(s[2])) + 1).padStart(2, "0")}-${s[1].padStart(2, "0")}`)
    .filter(shown => shown !== mods.at(-1));
  return wrong.length ? `page says ${wrong.join(", ")}, markup says ${mods.at(-1)}` : null;
};

test("the check sees a stale stamp", () => {
  const page = (mod, text) => `<script type="application/ld+json">{"dateModified": "${mod}"}</script><p>Checked. ${text}</p>`;
  assert.equal(mismatch(page("2026-12-05", "Updated 5 December 2026.")), null);
  assert.match(mismatch(page("2026-12-21", "Last updated 5 December 2026.")), /2026-12-05.*2026-12-21/);
  assert.match(mismatch(page("2026-12-25", "Updated 25 December 2026. Nine apps. Updated 20 November 2026: re-read.")), /2026-11-20/);
  assert.equal(mismatch(page("2026-12-21", 'Play says "Updated on Nov 2, 2026".')), null);
});

test("every page's Updated line matches its dateModified", () => {
  const files = execFileSync("git", ["ls-files", "*.html"], { encoding: "utf8", maxBuffer: 1 << 24 }).split("\n").filter(Boolean);
  const read = files.map(f => [f, fs.readFileSync(f, "utf8")]);
  assert.ok(read.filter(([, h]) => /(?:Last updated|Updated) \d{1,2} [A-Z][a-z]+ 20\d\d\./.test(h)).length > 50, "stamps not found: wording changed?");
  assert.deepEqual(read.map(([f, h]) => [f, mismatch(h)]).filter(([, m]) => m).map(([f, m]) => `${f}: ${m}`), []);
});
