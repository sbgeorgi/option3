// Netlify answers /folder and /folder/ with the same folder/index.html, so a relative link there breaks on the slashless URL (B80d46a).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

test("folder index pages have no relative links", () => {
  const files = execFileSync("git", ["ls-files", "*/index.html"], { encoding: "utf8" }).split("\n").filter(Boolean);
  assert.ok(files.includes("alternatives/index.html"));
  for (const f of files) {
    const html = fs.readFileSync(f, "utf8").replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, "$1");
    const bad = [...html.matchAll(/<(?:a|link|img|script|source)\b[^>]*?\s(?:href|src)="(?![/#]|[a-z][a-z0-9+.-]*:)([^"]+)"/gi)].map(m => m[1]);
    assert.deepEqual(bad, [], f);
  }
});
