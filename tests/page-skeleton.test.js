const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const { execFileSync } = require("child_process");
const root = path.join(__dirname, "..");

// A lost style block or body tag still answers 200, so nothing else notices.
test("pages keep their style block, head end and body tag", () => {
  const bad = execFileSync("git", ["ls-files", "*.html"], { cwd: root, encoding: "utf8" }).trim().split("\n").filter((f) => {
    const h = fs.readFileSync(path.join(root, f), "utf8");
    return h.split("ns-skin:start").length !== h.split("ns-skin:end").length || !h.includes("</head>") || !h.includes("<body");
  });
  assert.deepEqual(bad, []);
});
