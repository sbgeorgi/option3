const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const { twins, walk } = require("./add-twin-links.js");

test("every EN page with a pt/es hreflang alternate has a visible, lang-tagged link to it", () => {
  let n = 0;
  for (const f of walk(".")) {
    const html = fs.readFileSync(f, "utf8");
    const body = html.split("</head>")[1] || "";
    for (const t of twins(html)) {
      n++;
      const re = new RegExp(`<a href="${t.href}" hreflang="${t.lang}" lang="${t.lang}">[^<]+</a>`);
      assert.ok(re.test(body), `${f} lacks link to ${t.href}`);
    }
  }
  assert.ok(n >= 5, "expected the known twin alternates to be found");
});
