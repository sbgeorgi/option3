// B503b2d, B5d3d32, B776bc3: partner forms accept example.com, their pages have link previews, install buttons speak the page language.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const FORMS = ["add-place", "es/add-place", "pt/add-place", "for-cafes", "for-coworking", "for-hostels", "for-tourism-offices"];

test("url-fix adds https:// to a bare address and leaves everything else alone", () => {
  let change;
  vm.runInNewContext(read("static/ns/url-fix.js"), { document: { addEventListener: (k, f) => { change = f; } } });
  const typed = (value, type = "url") => { const target = { type, value }; change({ target }); return target.value; };
  assert.equal(typed(" example.com "), "https://example.com");
  assert.equal(typed("google.com/maps/@38.7,-9.1,15z"), "https://google.com/maps/@38.7,-9.1,15z");
  assert.equal(typed("example.com?e=a@b.c"), "https://example.com?e=a@b.c");
  for (const v of ["", "https://example.com", "http://a.b/c", "cafe", "my cafe.com", "me@example.com", "a.b@example.com", "mailto:a@b.co"]) assert.equal(typed(v), v);
  assert.equal(typed("example.com", "text"), "example.com");
});

test("every partner form page loads url-fix", () => {
  for (const p of FORMS) assert.match(read(p + ".html"), /<script defer src="\/static\/ns\/url-fix\.js"><\/script>/, p);
});

test("es and pt: ?place= and ?city= fill both the claim form and the add form", () => {
  for (const l of ["es", "pt"]) {
    const script = [...read(l + "/add-place.html").matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes("Bfb324b"));
    const form = (max) => ({ elements: { place_name: { value: "", maxLength: max }, city: { value: "", maxLength: max } } });
    const forms = { "claim-place": form(120), "add-place-photo": form(-1) };
    vm.runInNewContext(script, { URLSearchParams, location: { search: "?place=Zzyzx+Hostel&city=Lisbon" }, document: { forms } });
    for (const n in forms) assert.deepEqual([forms[n].elements.place_name.value, forms[n].elements.city.value], ["Zzyzx Hostel", "Lisbon"], l + " " + n);
  }
});

test("partner and claim pages have a preview with their own title and address", () => {
  for (const p of FORMS.concat("venue-codes", "find-us-here")) {
    const h = read(p + ".html"), head = h.slice(0, h.indexOf("</head>"));
    const meta = (k) => (head.match(new RegExp(`(?:property|name)="${k}" content="([^"]*)"`)) || [])[1];
    assert.equal(meta("og:title"), head.match(/<title>(.*?)<\/title>/)[1], p);
    assert.equal(meta("og:description"), meta("description"), p);
    assert.equal(meta("og:url"), `https://nomadswipe.com/${p}.html`);
    assert.ok(fs.existsSync(path.join(__dirname, "..", meta("og:image").replace("https://nomadswipe.com/", ""))), p);
  }
});

test("cta.js: every line it shows has a text in each page language", () => {
  const s = read("static/ns/cta.js"), at = s.indexOf("var TR = {") + 9;
  const TR = vm.runInNewContext("(" + s.slice(at, s.indexOf("}[(de.lang", at) + 1) + ")");
  const used = new Set([...s.matchAll(/T\((?:ok \? )?"([^"]+)"(?: : "([^"]+)")?\)/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean));
  assert.ok(used.size >= 19, String(used.size));
  assert.deepEqual(Object.keys(TR), ["pt", "es", "id", "de", "fr", "it"]);
  for (const l of Object.keys(TR)) for (const k of used) assert.ok(TR[l][k], `${l}: ${k}`);
});
