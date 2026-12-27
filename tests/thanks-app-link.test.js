// Run: node --test tests/thanks-app-link.test.js
// Thank-you pages offer the link that routes by device, so an iPhone gets the App Store (B4fa5ce).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const root = path.join(__dirname, "..");

for (const dir of ["", "es", "pt"]) for (const f of fs.readdirSync(path.join(root, dir)).filter((n) => /^thanks.*\.html$/.test(n))) {
  test(path.posix.join(dir, f) + ": a Play link never stands alone", () => {
    const h = fs.readFileSync(path.join(root, dir, f), "utf8");
    if (h.includes('href="/go/play/')) assert.match(h, /href="\/go\/(app|ios)\//);
  });
}
