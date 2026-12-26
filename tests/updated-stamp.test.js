// The "Updated <date>." line a reader sees must match the dateModified search engines read (Ba04638).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// The page's own stamp opens a sentence and ends with a full stop; quoted store listings ("Updated on Nov 2, 2026") do not match.
const mismatch = html => {
  const mods = [...html.matchAll(/"dateModified"\s*:\s*"(\d{4}-\d\d-\d\d)/g)].map(m => m[1]).sort();
  const stamp = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "").match(/(?:>|\. )\s*(?:Last updated|Updated) (\d{1,2}) ([A-Z][a-z]+) (20\d\d)\./);
  if (!mods.length || !stamp) return null;
  const shown = `${stamp[3]}-${String(MONTHS.findIndex(m => m.startsWith(stamp[2])) + 1).padStart(2, "0")}-${stamp[1].padStart(2, "0")}`;
  return shown === mods.at(-1) ? null : `page says ${shown}, markup says ${mods.at(-1)}`;
};

test("the check sees a stale stamp", () => {
  const page = (mod, text) => `<script type="application/ld+json">{"dateModified": "${mod}"}</script><p>Checked. ${text}</p>`;
  assert.equal(mismatch(page("2026-12-05", "Updated 5 December 2026.")), null);
  assert.match(mismatch(page("2026-12-21", "Last updated 5 December 2026.")), /2026-12-05.*2026-12-21/);
  assert.equal(mismatch(page("2026-12-21", 'Play says "Updated on Nov 2, 2026".')), null);
});

test("every page's Updated line matches its dateModified", () => {
  const files = execFileSync("git", ["ls-files", "*.html"], { encoding: "utf8", maxBuffer: 1 << 24 }).split("\n").filter(Boolean);
  const read = files.map(f => [f, fs.readFileSync(f, "utf8")]);
  assert.ok(read.filter(([, h]) => /(?:Last updated|Updated) \d{1,2} [A-Z][a-z]+ 20\d\d\./.test(h)).length > 50, "stamps not found: wording changed?");
  assert.deepEqual(read.map(([f, h]) => [f, mismatch(h)]).filter(([, m]) => m).map(([f, m]) => `${f}: ${m}`), []);
});
