// No page points a reader or a search engine at cities/*.md (raw text with no store button); those files are for llms.txt and MCP.
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");

test("no page links a raw city file", () => {
  const pages = execFileSync("git", ["ls-files", "*.html"], { cwd: root, encoding: "utf8" }).split("\n").filter((f) => f && fs.existsSync(path.join(root, f)));
  assert.ok(pages.length > 100);
  const bad = pages.filter((f) => /["'][^"'\s]*\/cities\/[a-z-]+\.md["']/i.test(fs.readFileSync(path.join(root, f), "utf8")));
  assert.deepEqual(bad, []);
});
