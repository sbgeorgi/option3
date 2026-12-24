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
    assert.equal(ref.get("nsdest"), slugify(c), c);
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
