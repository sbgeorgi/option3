// Run: node --test tests/holidays-share.test.js
// The real form-url.js, share.js and holidays.js on a stub DOM: the shared link opened fresh draws the same list.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const tick = () => new Promise((r) => setTimeout(r, 10));

async function open(search) {
  const els = {}, copied = [], on = {}, qr = [];
  const el = (id) => els[id] || (els[id] = { tagName: "INPUT", type: "date", value: "", innerHTML: "", attrs: {}, hidden: id === "share-row",
    addEventListener(e, f) { on[id + ":" + e] = f; }, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] || null; }, querySelector: () => null });
  const sel = el("hl-country");
  sel.tagName = "SELECT";
  Object.defineProperty(sel, "innerHTML", { set(h) { this.options = [...h.matchAll(/value="([^"]*)">([^<]*)/g)].map((m) => ({ value: m[1], text: m[2] })); } });
  Object.defineProperty(sel, "selectedIndex", { get() { return this.options.findIndex((o) => o.value === this.value); } });
  const document = { getElementById: el, querySelectorAll: () => [], addEventListener(e, f) { on["doc:" + e] = f; }, documentElement: { lang: "en" } };
  const window = { location: { search, pathname: "/holidays.html", hash: "", origin: "https://nomadswipe.com", href: "https://nomadswipe.com/holidays.html" + search },
    document: { getElementById: () => null, addEventListener: document.addEventListener }, navigator: { clipboard: { writeText: (t) => { copied.push(t); } } },
    NSResultQR: (url, dated) => qr.push([url, dated]), setTimeout() {}, history: { replaceState() {} }, localStorage: { getItem: () => null, setItem() {} } };
  const fetch = (u) => Promise.resolve({ ok: true, json: () => Promise.resolve(u.startsWith("/data/") ? [] : u.endsWith("AvailableCountries")
    ? [{ countryCode: "PT", name: "Portugal" }]
    : [{ date: "2027-03-26", name: "Good Friday" }, { date: "2027-03-28", name: "Easter Sunday" }, { date: "2027-06-10", name: "Portugal Day" }]) });
  const ctx = { window, document, fetch, URL, URLSearchParams };
  vm.createContext(ctx);
  vm.runInContext(read("static/form-url.js"), ctx);
  ctx.FormURL = window.FormURL;
  vm.runInContext(read("static/share.js"), ctx);
  vm.runInContext(read("holidays.js"), ctx);
  await tick();
  return { el, on, copied, qr };
}

test("the shared link opened fresh redraws the same holidays", async () => {
  const a = await open("");
  assert.equal(a.el("share-row").hidden, true);
  Object.assign(a.el("hl-country"), { value: "PT" });
  a.el("hl-from").value = "2027-03-20";
  a.el("hl-to").value = "2027-04-05";
  a.on["hl-form:submit"]({ preventDefault() {} });
  await tick();
  assert.equal(a.el("share-row").hidden, false);
  assert.equal(a.el("share").attrs["data-share-line"], "2 public holidays in Portugal, 20 March 2027 to 5 April 2027");
  a.on["doc:click"]({ target: { closest: () => a.el("share") } });
  const link = new URL(a.copied[0]);
  const [url, dated] = a.qr.at(-1); // the desktop QR opens the same list, marked as holding trip dates
  assert.equal(new URL(url).search, "?country=PT&first=2027-03-20&last=2027-04-05");
  assert.equal(dated, true);
  assert.ok(!Object.keys(a.on).some((k) => /^hl-(country|from|to):change$/.test(k)), "typing writes no dates into the address");
  const b = await open(link.search);
  assert.equal(b.el("result").innerHTML, a.el("result").innerHTML);
  assert.match(b.el("result").innerHTML, /Good Friday[\s\S]*Easter Sunday/);
});

test("junk in the link draws nothing; the page loads the helpers before its script", async () => {
  const c = await open("?country=%3Cimg%3E&first=2027-99-99&last=%3Cb%3E");
  assert.equal(c.el("result").innerHTML, "");
  const html = read("holidays.html");
  const at = (s) => html.indexOf(`<script src="${s}" defer>`);
  assert.ok(at("/static/form-url.js") > 0 && at("/static/form-url.js") < at("/static/share.js") && at("/static/share.js") < at("holidays.js"));
  assert.ok(at("/static/ns/result-qr.js") > 0 && at("/static/ns/result-qr.js") < at("holidays.js"));
  assert.equal(html.split('id="share"').length, 2);
});
