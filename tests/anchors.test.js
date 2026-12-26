// Run: node --test tests/anchors.test.js
// Every in-page jump link must have a target on its own page (B9017bc: three went nowhere on two guides).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const root = path.join(__dirname, "..");
const SKIP = new Set(["node_modules", "_expo", "build", "tests", ".git"]);
function* pages(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP.has(e.name)) yield* pages(path.join(dir, e.name)); }
    else if (e.name.endsWith(".html")) yield path.join(dir, e.name);
  }
}
const dead = (html) => {
  const s = html.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, "");
  const ids = new Set([...s.matchAll(/\s(?:id|name)="([^"]+)"/g)].map((m) => m[1]));
  return [...s.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]).filter((a) => !ids.has(a));
};
test("every #link has a target", () => {
  assert.deepEqual(dead('<a href="#a">x</a><p id="b">'), ["a"]);
  const bad = [];
  for (const f of pages(root)) for (const a of dead(fs.readFileSync(f, "utf8"))) bad.push(path.relative(root, f) + " #" + a);
  assert.deepEqual(bad, []);
});
