// Run: node --test tests/hop-loss-pill.test.js
// B140eb8: Android phones see "Get it on Google Play" on the sticky header pill (English pages); iPhone, desktop and returning installers do not.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");
const js = fs.readFileSync(path.join(__dirname, "..", "static/ns/cta.js"), "utf8");
function run(ua, lang, played) {
  const pill = { textContent: "Get the app" }, cl = new Set(played ? ["ns-played"] : []);
  const el = { classList: { add: (c) => cl.add(c), contains: (c) => cl.has(c) }, lang };
  const noop = () => {};
  const doc = { documentElement: el, currentScript: { getAttribute: () => "x-slug" }, querySelector: () => null, addEventListener: noop,
    querySelectorAll: (s) => (/header\.top a\.get/.test(s) ? [pill] : []), createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop, addEventListener: noop }),
    head: { appendChild: noop }, body: { appendChild: noop, style: {} }, readyState: "loading" };
  const win = { addEventListener: noop, NS: null, location: { search: "", pathname: "/" } };
  const ctx = { document: doc, navigator: { userAgent: ua, platform: "Linux", maxTouchPoints: 5 }, window: win, localStorage: { getItem: () => null, setItem: noop }, sessionStorage: { getItem: () => null, setItem: noop }, addEventListener: noop, setTimeout: noop, console, Date, Object, URLSearchParams, innerHeight: 800, scrollY: 0 };
  try { vm.runInNewContext(js, ctx); } catch (e) { /* later page-specific code may need more DOM; the pill line runs first */ }
  return pill.textContent;
}
const AND = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";
test("Android phone, English: pill names Google Play", () => assert.equal(run(AND, "en", false), "Get it on Google Play"));
test("iPhone keeps the generic label", () => assert.equal(run("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile Safari/604.1", "en", false), "Get the app"));
test("Portuguese page keeps its label", () => assert.equal(run(AND, "pt", false), "Get the app"));
