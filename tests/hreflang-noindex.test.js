const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const noindex = (html) => /<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html);

function walk(d, acc = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".")) continue;
    const p = path.join(d, e.name);
    e.isDirectory() ? walk(p, acc) : e.name.endsWith(".html") && acc.push(p);
  }
  return acc;
}

test("no indexable page names a noindex alternate", () => {
  let n = 0;
  const bad = [];
  for (const f of walk(".")) {
    const html = fs.readFileSync(f, "utf8");
    if (noindex(html)) continue;
    // <link rel=alternate> in the head and visible <a hreflang> twin links both name an alternate
    for (const [tag] of html.matchAll(/<(?:link|a)\b[^>]*\bhreflang=[^>]*>/g)) {
      const href = /href="(?:https:\/\/nomadswipe\.com)?\/([^"?#]*)/.exec(tag);
      if (!href) continue;
      const target = href[1] === "" || href[1].endsWith("/") ? href[1] + "index.html" : href[1];
      if (!fs.existsSync(target)) continue;
      n++;
      if (noindex(fs.readFileSync(target, "utf8"))) bad.push(`${f} -> ${target}`);
    }
  }
  assert.ok(n > 20, "expected to find hreflang alternates");
  assert.deepStrictEqual(bad, []);
});
