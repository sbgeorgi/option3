// Run: node --test tests/slug-taps.test.js
// "How is my card doing?" (B14a92b): the box on the five generator pages.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const rd = (f) => fs.readFileSync(__dirname + "/../" + f, "utf8").replace(/\r\n/g, "\n");
const PAGES = ["for-hosts", "for-travel-agents", "for-guides", "for-colivings", "for-creators"];
const block = (page) => rd(page + ".js").slice(rd(page + ".js").indexOf('// "How is my link doing?"'));

test("all five pages carry the box and the same script", () => {
  for (const p of PAGES) {
    for (const id of ["tc-form", "tc-link", "tc-out"]) assert.ok(rd(p + ".html").includes('id="' + id + '"'), p + " " + id);
    assert.equal(block(p), block("for-hosts"), p);
  }
});

test("only the slug of a card link is used", () => {
  const { linkSlug, hostLink } = require("../for-hosts.js");
  assert.equal(linkSlug(hostLink("Lisbon", "Casa Azul")), "lisbon-casa-azul");
  assert.equal(linkSlug("  nomadswipe.com/go/app/coliving/porto "), "porto");
  assert.equal(linkSlug(require("../for-travel-agents.js").agentLink("Lisbon", "Smith")), "lisbon-smith");
  assert.equal(linkSlug("https://nomadswipe.com/go/play/venue/blue-cat-porto"), "blue-cat-porto");
  const { BASE, kitSlug } = require("../for-creators.js");
  assert.equal(linkSlug(BASE + kitSlug("Lisbon", "My Channel")), "lisbon-my-channel");
  for (const s of ["", "lisbon", "https://nomadswipe.com/for-hosts.html", "/go/app/share/x", "/go/play/get/x", "/go/app/host/" + "a".repeat(81), "/go/app/host/'--"])
    assert.equal(linkSlug(s), "", s);
});

async function submit(value, reply) {
  let handler, sent = null;
  const els = { "tc-form": { addEventListener: (_, f) => { handler = f; } }, "tc-out": { firstChild: null, get textContent() { return this.firstChild ? this.firstChild.data : ""; }, set textContent(v) { this.firstChild = { data: v }; } }, "tc-link": { value } };
  new Function("document", "fetch", block("for-hosts"))({ getElementById: (id) => els[id] },
    (url, o) => { sent = { url, body: JSON.parse(o.body) }; return reply(); });
  await handler({ preventDefault() {} });
  return { text: els["tc-out"].textContent, sent };
}
const json = (v, ok = true) => () => Promise.resolve({ ok, json: () => Promise.resolve(v) });

test("shows the number, or a plain message when the link is wrong or the call fails", async () => {
  const link = "nomadswipe.com/go/app/host/lisbon-casa-azul";
  const r = await submit(link, json(7));
  assert.equal(r.text, "Opened 7 times in the last 28 days.");
  assert.ok(r.sent.url.endsWith("/rpc/ns_slug_taps"));
  assert.deepEqual(r.sent.body, { p_slug: "lisbon-casa-azul" });
  assert.equal((await submit(link, json(1))).text, "Opened 1 time in the last 28 days.");
  for (const reply of [json({ message: "no such function" }, false), json(null), () => Promise.reject(new Error("offline"))])
    assert.equal((await submit(link, reply)).text, "The number did not load. Try again later.");
  const bad = await submit("hello", json(7));
  assert.equal(bad.sent, null);
  assert.match(bad.text, /Paste the whole link/);
});
