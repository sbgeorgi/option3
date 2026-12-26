// The home card photos: every width named in the srcset exists, and a phone gets one between 600 and 1200 (B10628f).
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
for (const page of ["index.html", "pt/index.html"]) test(page + ": 600, 828 and 1200 wide card photos", () => {
  const html = fs.readFileSync(path.join(root, page), "utf8");
  if (page === "index.html") assert.match(html, /imagesrcset="[^"]*-600\.webp 600w, [^"]*-828\.webp 828w, [^"]*-1200\.webp 1200w"/);
  assert.match(html, /p\.photo600\.replace\("-600\.", "-828\."\) \+ ' 828w, '/);
  const small = [...html.matchAll(/"photo600":"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(small.length > 5);
  for (const f of small) for (const w of ["-600.", "-828.", "-1200."]) assert.ok(fs.existsSync(path.join(root, f.replace("-600.", w))), f + " " + w);
});
