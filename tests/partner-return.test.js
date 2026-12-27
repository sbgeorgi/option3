// B212f85: what a return visit to a partner page may and may not bring back. Runs the real page and script.
// Run: NODE_PATH=<a checkout with jsdom>/node_modules node --test tests/partner-return.test.js
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const { JSDOM } = require("jsdom");
const root = path.join(__dirname, ".."), rd = (f) => fs.readFileSync(path.join(root, f), "utf8"), tick = () => new Promise((r) => setTimeout(r, 20));
const KEY = "ns_partner_for-hosts", ROSA = { city: "Lisbon", name: "Casa Rosa", lang: "", wifi: false };

async function open(search, before) {
  const dom = new JSDOM(rd("for-hosts.html").replace(/<script[\s\S]*?<\/script>/g, ""), { url: "https://nomadswipe.com/for-hosts.html" + search, runScripts: "outside-only" });
  const w = dom.window, replies = [];
  w.Element.prototype.scrollIntoView = () => {};
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.localStorage.setItem(KEY, JSON.stringify(ROSA));
  w.fetch = (u) => String(u).includes("host-card-places") ? Promise.resolve({ ok: true, json: async () => JSON.parse(rd("data/host-card-places.json")) })
    : new Promise((r) => replies.push((n) => r({ ok: true, json: async () => n })));
  const lib = /<script[^>]+src="([^"]*qrcode[^"]*)"/.exec(rd("for-hosts.html"))[1].split("?")[0].replace(/^\//, "");
  w.eval(rd(lib)); w.eval(rd("for-hosts.js"));
  const $ = (id) => w.document.getElementById(id);
  if (before) before($);
  await tick();
  return { $, replies, saved: () => JSON.parse(w.localStorage.getItem(KEY)) };
}

test("a card opened from a city page's link leaves the host's saved card alone", async () => {
  const p = await open("?city=athens");
  assert.match(p.$("hc-link").textContent, /athens/);
  assert.deepEqual(p.saved(), ROSA);
});
test("the count of the restored card never shows under a card made while it was loading", async () => {
  const p = await open("");
  assert.match(p.$("tc-link").value, /casa-rosa/); assert.equal(p.replies.length, 1);
  p.$("hc-name").value = "Casa Azul"; p.$("hc-go").click();
  p.replies[0](7); await tick();
  assert.match(p.$("tc-link").value, /casa-azul/); assert.equal(p.$("tc-out").textContent, "");
});
test("the count of the restored card shows when nothing else happened", async () => {
  const p = await open(""); p.replies[0](7); await tick();
  assert.equal(p.$("tc-out").textContent, "Opened 7 times in the last 28 days.");
});
test("a name typed before the city list loads is kept", async () => {
  const p = await open("", ($) => { $("hc-name").value = "Villa Nova"; });
  assert.equal(p.$("hc-name").value, "Villa Nova");
});
