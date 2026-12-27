// Run: node --test tests/for-travel-agents.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { slugify, agentSlug, agentLink, cityLink, BASE } = require("../for-travel-agents.js");
const SLUG = /^[a-z0-9-]{1,80}$/; // go.js

test("agent slugs always pass go.js SLUG, so the tap is counted", () => {
  for (const [c, t] of [["Lisbon", ""], ["São Paulo", "Acme Travel!"], ["New York City", "client #4"], ["x".repeat(70), "y".repeat(30)], ["Zürich", "--"]]) {
    const s = agentSlug(c, t);
    assert.match(s, SLUG, `${c}|${t} -> ${s}`);
  }
  assert.equal(agentSlug("São Paulo", "Acme Travel!"), "sao-paulo-acme-travel");
  assert.equal(agentLink("!!!", ""), "");
  assert.ok("agent".match(/^[a-z0-9]{2,12}$/) && BASE === "https://nomadswipe.com/go/app/agent/"); // go.js PLACE
});

test("every link carries src and utm_source travel-agent", () => {
  const u = new URL(agentLink("Lisbon", ""));
  assert.equal(u.pathname, "/go/app/agent/lisbon");
  assert.equal(u.searchParams.get("src"), "travel-agent");
  assert.equal(u.searchParams.get("utm_source"), "travel-agent");
});

async function referrer(link) {
  const go = (await import(require("node:url").pathToFileURL(__dirname + "/../netlify/edge-functions/go.js"))).default;
  const ua = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
  const r = await go(new Request(link, { headers: { "user-agent": ua } }), {});
  return new URLSearchParams(new URL(r.headers.get("location")).searchParams.get("referrer"));
}

test("the form link opens its city after install and keeps path and utm values", async () => {
  const d = JSON.parse(fs.readFileSync(__dirname + "/../data/host-card-places.json", "utf8"));
  for (const c of [...Object.keys(d.cities), "São Paulo"]) {
    const link = cityLink(c, "Acme Travel"), ref = await referrer(link);
    assert.ok(link.startsWith(agentLink(c, "Acme Travel") + "&d="), c);
    assert.equal(ref.get("nsdest"), c === "Bali" ? "denpasar" : slugify(c), c); // the app's only "Bali" is in Cameroon (go.js APP_CITY)
    assert.equal(ref.get("utm_source"), "travel-agent", c);
    assert.equal(ref.get("utm_medium"), "referral", c);
    assert.equal(ref.get("utm_campaign"), agentSlug(c, "Acme Travel"), c);
  }
  assert.equal(cityLink("!!!", ""), "");
});

test("the page lists a link for every host-card city and has no em dash", () => {
  const html = fs.readFileSync(__dirname + "/../for-travel-agents.html", "utf8");
  const d = JSON.parse(fs.readFileSync(__dirname + "/../data/host-card-places.json", "utf8"));
  for (const c of Object.keys(d.cities)) {
    const link = agentLink(c, ""), slug = link.split("utm_campaign=")[1];
    assert.ok(html.includes(`${link}&d=${slug}"`.replace(/&/g, "&amp;")), c);
  }
  assert.ok(!/—/.test(html + fs.readFileSync(__dirname + "/../for-travel-agents.js", "utf8")));
});

// One DOM run per link page (B57c638): the drawn QR is the code of the link just made, offered as a PNG.
const qrcode = require("../static/vendor/qrcode-generator-2.0.4.js");
for (const page of ["for-travel-agents", "for-guides", "for-colivings"]) {
  test(page + ": the QR under a made link encodes that link and downloads as PNG", async () => {
    const els = {}, dark = [];
    const mk = () => ({ options: [{}], value: "", textContent: "", hidden: true, on: {}, addEventListener(k, f) { this.on[k] = f; }, kids: [], appendChild(k) { this.kids.push(k); } });
    const canvas = { getContext: () => ({ fillRect(x, y) { if (this.fillStyle === "#000") dark.push(x + "," + y); } }), toDataURL: () => "data:image/png;base64,QR" };
    const document = { getElementById: (id) => els[id] || (els[id] = mk()), createElement: (t) => (t === "canvas" ? canvas : mk()) };
    const cls = new Set(), win = { NSDest: { slug: require("../static/ns/dest.js").slug }, on: {}, printed: 0, matchMedia: () => ({ matches: page === "for-guides" }), addEventListener(k, f) { this.on[k] = f; }, print() { this.printed++; } };
    document.body = { classList: { add: (...c) => c.forEach((x) => cls.add(x)), remove: (...c) => c.forEach((x) => cls.delete(x)), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) } };
    new Function("document", "window", "navigator", "fetch", "qrcode", fs.readFileSync(__dirname + "/../" + page + ".js", "utf8"))(
      document, win, {}, () => Promise.resolve({ ok: true, json: () => ({ cities: {} }) }), qrcode);
    await new Promise(setImmediate);
    document.getElementById("ta-other-city").value = "Lisboa";
    document.getElementById("ta-tag").value = "Old Town";
    els["ta-form"].on.submit({ preventDefault() {} });
    const link = els["ta-link"].value, want = qrcode(0, "M"), modules = [];
    assert.equal(link, require("../" + page + ".js").cityLink("Lisboa", "Old Town"));
    want.addData(link); want.make();
    for (let y = 0; y < want.getModuleCount(); y++) for (let x = 0; x < want.getModuleCount(); x++) if (want.isDark(y, x)) modules.push((x + 4) * 8 + "," + (y + 4) * 8);
    assert.deepEqual(dark, modules);
    assert.equal(els["ta-qr"].src, "data:image/png;base64,QR");
    assert.equal(els["ta-png"].href, els["ta-qr"].src);
    assert.equal(els["ta-png"].download, "nomadswipe-lisboa-old-town-qr.png");
    // The printed card (B1bbc09): four copies, the city, the tag, the caption, the link without its tracking part.
    const cards = els["ta-sheet"].kids, texts = cards[0].kids.map((k) => k.textContent);
    assert.equal(cards.length, 4);
    assert.deepEqual([texts[0], texts[1], texts[2]], ["Old Town", "Lisboa", "Scan to swipe the Lisboa deck"]);
    assert.equal(texts[texts.length - 1], link.replace("https://", "").split("?")[0]);
    assert.ok(cards[0].kids.some((k) => /<svg/.test(k.innerHTML || "")));
    els["ta-print4"].on.click();
    assert.deepEqual([win.printed, [...cls], els["ta-page"].textContent], [1, ["ta-p", "ta-4"], "@page{size:A4;margin:0}"]);
    win.on[page === "for-guides" ? "pointerdown" : "afterprint"](); // the next Ctrl+P prints the page again
    assert.deepEqual([[...cls], els["ta-page"].textContent], [[], ""]);
    const html = fs.readFileSync(__dirname + "/../" + page + ".html", "utf8");
    for (const id of ["ta-print", "ta-print4", "ta-sheet", "ta-page"]) assert.ok(html.includes('id="' + id + '"'), id);
    for (const id of ["ta-qr", "ta-png"]) assert.ok(html.includes('id="' + id + '"'), id);
    assert.ok(html.indexOf("qrcode-generator") < html.indexOf(page + ".js"), "the drawing library loads first");
  });
}
