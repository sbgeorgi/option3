// Run: node --test tests/tool-send.test.js
// Daylight, PTO stretcher and country card: the Share button's link, opened fresh, shows the same result.
const test = require("node:test");
const assert = require("node:assert/strict");
const { dom, read } = require("./tool-dom.js");
const { share } = require("../static/share.js");

const BASE = "https://nomadswipe.com/";
const json = (f) => () => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(read(f))) });

// Taps the button with the real share.js (no native sheet in node, so the link is copied).
async function tap(p, btn) {
  const copied = [];
  p.ctx.navigator.clipboard = { writeText: (t) => { copied.push(t); return Promise.resolve(); } };
  await share({ ...p.ctx, navigator: p.ctx.navigator, location: p.loc, setTimeout() {} }, btn);
  const url = new URL(copied[0]);
  assert.equal(url.searchParams.get("utm_source"), "share_sheet");
  return url;
}

test("daylight: the link carries the shown city and dates, also before any submit", async () => {
  const load = (search) => dom({ url: BASE + "daylight.html" + search, files: ["daylight.js"] });
  const a = load("");
  assert.equal(a.el("share-row").hidden, false);
  assert.equal(a.el("share").attrs["data-share-line"], "Daylight hours in Lisbon");
  const url = await tap(a, a.el("share"));
  assert.equal(load(url.search).el("result").innerHTML, a.el("result").innerHTML);
  assert.equal(url.searchParams.get("from"), a.el("dl-from").value);
  assert.equal(load("?city=porto&from=2027-04-07&to=2027-04-01").el("share-row").hidden, true, "no result, no button");
});

test("pto stretcher: the button under the plan sends the country and leave days", async () => {
  const load = async (search) => {
    const p = dom({
      url: BASE + "pto-stretcher.html" + search, files: ["pto-stretcher.js"], globals: { fetch: json("data/pto-stretcher-2027.json") },
      setup: (el) => { el("pto-days").value = "10"; el("result").insertAdjacentHTML = function (_, h) { this.actions = h; }; },
    });
    await p.settle();
    return p;
  };
  const a = await load("?c=PT&days=12");
  const tag = a.el("result").actions.match(/<button[^>]*id="share"[^>]*>/)[0];
  const attrs = Object.fromEntries([...tag.matchAll(/([a-z-]+)="([^"]*)"/g)].map((m) => [m[1], m[2].replace(/&amp;/g, "&")]));
  const url = await tap(a, { getAttribute: (k) => attrs[k] || null, querySelector: () => null });
  assert.equal(url.searchParams.get("c"), "PT");
  assert.equal(url.searchParams.get("days"), "12");
  assert.equal((await load(url.search)).el("result").innerHTML, a.el("result").innerHTML);
});

const card = async (search) => {
  const p = dom({ url: BASE + "country-card.html" + search, files: ["country-card.js"], globals: { fetch: json("data/country-basics.json") },
    setup: (el) => { el("card").replaceChildren = function (...c) { this.children = c; }; }, // the helper only empties
  });
  await p.settle();
  return p;
};
const shown = (p) => p.el("card").children[0].textContent;

test("country card: ?c= is kept on change, restored on load, and sent by Share and Copy as text", async () => {
  const a = await card("");
  assert.equal(shown(a), "United States");
  assert.equal(a.loc.search, "", "opening the page leaves the address alone");
  a.el("country").value = "JP";
  a.el("country").fire("change");
  assert.equal(a.loc.search, "?c=JP");
  const url = await tap(a, a.el("share"));
  assert.equal(url.searchParams.get("c"), "JP");
  assert.equal(shown(await card(url.search)), "Japan");

  const texts = [];
  a.ctx.navigator.clipboard = { writeText: (t) => { texts.push(t); return Promise.resolve(); } };
  a.el("copy").fire("click");
  assert.ok(texts[0].startsWith("Japan\n"));
  assert.ok(texts[0].endsWith("\nSource: " + BASE + "country-card.html?c=JP&utm_source=share_sheet"), texts[0]);
});

test("country card: an unknown ?c= is ignored and never written into the page", async () => {
  for (const bad of ["ZZ", "jp", "constructor", "__proto__", "%3Cimg%20src%3Dx%3E"]) {
    const p = await card("?c=" + bad);
    assert.equal(shown(p), "United States", bad);
    assert.equal(p.el("card").innerHTML, "");
    assert.equal(p.el("share").attrs["data-share-url"], BASE + "country-card.html?c=US");
  }
});

test("each page has the button's script before the tool script, and no claim that the choice stays off servers", () => {
  for (const page of ["daylight", "pto-stretcher", "country-card"]) {
    const h = read(page + ".html");
    const at = (s) => h.indexOf(`<script src="${s}" defer>`);
    assert.ok(at("/static/share.js") > 0 && at("/static/share.js") < at(page + ".js"), page);
    assert.equal(h.split("static/share.js").length, 2, page);
  }
  for (const page of ["daylight", "country-card"]) assert.equal(read(page + ".html").split('id="share"').length, 2, page);
  assert.doesNotMatch(read("country-card.html"), /not sent to any server/);
});
