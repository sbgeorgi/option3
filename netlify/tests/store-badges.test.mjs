// The big Play badges go through /go/ so an Android tap is counted (B4b12f1), and an app button leaves the clipboard alone (B81e005).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import go from "../edge-functions/go.js";

const read = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const FB = PHONE.replace("Chrome/120", "Version/4.0 Chrome/120") + " [FBAN/EMA;FBAV/440.0]";
async function tap(href, ua = PHONE) {
  const counted = [], real = globalThis.fetch;
  globalThis.fetch = async (u, o) => (counted.push(JSON.parse(o.body)), new Response("{}"));
  try {
    const r = await go(new Request("https://nomadswipe.com" + href.replaceAll("&amp;", "&"), { headers: { "user-agent": ua, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-user": "?1" } }), {});
    const loc = r.headers.get("location"), to = new URL(loc);
    return { loc, to, ref: new URLSearchParams(to.searchParams.get("referrer")), counted };
  } finally { globalThis.fetch = real; }
}
const badges = (p) => [...read(p).matchAll(/<a [^>]*href="([^"]*)"[^>]*>(?:<img [^>]*play-badge|Descargar NomadSwipe en Google Play)/g)].map((m) => m[1]);

for (const [page, n, place, slug, medium, campaign, content] of [
  ["index.html", 1, "hero", "home", "landing", "hero", null],
  ["pt/index.html", 1, "hero", "home", "landing", "hero", "pt"],
  ["get.html", 3, "get", "direct", "get", "direct", null],
  ["es/semana-santa-2027.html", 1, "inline", "es-semana-santa-2027", "landing", "semana-santa-2027", "es-semana-santa"],
]) test(page + ": the Play badge is counted and keeps its install source", async () => {
  const hrefs = badges(page);
  assert.equal(hrefs.length, n);
  for (const h of hrefs) {
    const { to, ref, counted } = await tap(h);
    assert.equal(to.host + to.pathname, "play.google.com/store/apps/details");
    assert.deepEqual([ref.get("utm_source"), ref.get("utm_medium"), ref.get("utm_campaign"), ref.get("utm_content")], ["nomadswipe.com", medium, campaign, content]);
    assert.deepEqual(counted, [{ p_slug: slug, p_what: place, p_device: "android" }]);
    assert.match((await tap(h, FB)).loc, /^intent:\/\/details\?id=com\.gchertkov/); // in-app browsers still open the Play app
  }
});

test("the script-built home link keeps the article a visitor came from", async () => {
  for (const [p, from, want] of [["index.html", "best-time-bali", "best-time-bali"], ["index.html", "", null], ["pt/index.html", "x", "pt"]]) {
    const src = /function playUrl\(campaign\) \{[\s\S]*?\n  \}/.exec(read(p))[0];
    const { ref, counted } = await tap(new Function("fromSlug", src + "; return playUrl('hero-art')")(from));
    assert.deepEqual([ref.get("utm_medium"), ref.get("utm_campaign"), ref.get("utm_content"), counted.length], ["landing", "hero-art", want, 1]);
  }
});

test("/get keeps the city for the app's first deck", async () => {
  const { ref } = await tap("/go/play/get/best-time-lisbon?d=lisbon");
  assert.deepEqual([ref.get("utm_medium"), ref.get("utm_campaign"), ref.get("nsdest")], ["get", "best-time-lisbon", "lisbon"]);
  assert.match(read("get.html"), /a\.href="\/go\/play\/get\/"\+g\.s\+\(g\.city\?"\?d="\+g\.city:""\)/);
});

test("the app button never writes to the clipboard", () => {
  assert.doesNotMatch(read("static/ns/cta.js"), /copyCity|cityToken|nomadswipe:city/);
});

test("the WordPress card renames the same cities as go.js", () => {
  const map = (p) => /APP_CITY = (\{[^}]*\})/.exec(read(p))[1];
  assert.equal(map("embed/trip-card/index.html"), map("netlify/edge-functions/go.js"));
});
