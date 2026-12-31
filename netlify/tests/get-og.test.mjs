import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import handler, { config } from "../edge-functions/get-og.js";
import go from "../edge-functions/go.js";

const read = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const PAGE = (lang) => read((lang === "en" ? "" : lang + "/") + "get.html");
const WHATSAPP = "WhatsApp/2.23.20.0 A";
const jpeg = async () => new Response(null, { status: 200, headers: { "content-type": "image/jpeg" } });
const missing = async () => new Response(null, { status: 404 });

// Runs the handler on the static page. out is undefined when the function stays out of the way.
async function run(query, { ua = WHATSAPP, lang = "en", photo = missing, method = "GET" } = {}) {
  const real = globalThis.fetch;
  globalThis.fetch = photo;
  let fetched = 0;
  const page = new Response(PAGE(lang), { headers: { "content-type": "text/html; charset=utf-8", etag: '"x"' } });
  try {
    const out = await handler(new Request("https://nomadswipe.com/get" + query, { method, headers: { "user-agent": ua } }), { next: async () => { fetched++; return page; } });
    return { out, page, fetched, html: out && (await out.clone().text()) };
  } finally { globalThis.fetch = real; }
}
const metas = (html, key) => [...html.matchAll(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)">`, "g"))].map((m) => m[1]);
const Q = "?s=lisbon-casa-azul&d=lisbon";

test("runs on /get only and bypasses on error", () => assert.deepEqual(config, { path: "/get", onError: "bypass" }));

test("a partner link previews the city, with its photo", async () => {
  const { html, out } = await run(Q, { photo: jpeg });
  assert.deepEqual(metas(html, "og:title"), ["Lisbon: places to swipe for your stay"]);
  assert.match(metas(html, "og:description")[0], /places in Lisbon/);
  assert.deepEqual(metas(html, "og:image"), ["https://nomadswipe.com/static/ns/hero/lisbon-1600.jpg"]);
  assert.deepEqual(metas(html, "twitter:card"), ["summary_large_image"]);
  assert.deepEqual(metas(html, "og:image:width"), []);
  assert.match(html, /<title>Lisbon: places to swipe for your stay · NomadSwipe<\/title>/);
  assert.equal(out.headers.get("etag"), null);
});

test("no city photo keeps the page's own image; names are spelled, each page language has its words", async () => {
  for (const [lang, re] of [["en", /places to swipe/], ["es", /lugares para deslizar/], ["pt", /sua estadia/], ["de", /Orte zum Swipen/], ["it", /soggiorno/], ["fr", /séjour/]]) {
    const { html } = await run("?s=x&d=sao-paulo", { lang });
    assert.equal(metas(html, "og:title").length, 1, lang);
    assert.match(metas(html, "og:title")[0], /^São Paulo/);
    assert.match(metas(html, "og:title")[0], re);
    assert.equal(metas(html, "og:description").length, 1, lang);
    assert.deepEqual(metas(html, "og:image"), [`https://nomadswipe.com/static/${lang === "pt" || lang === "es" ? `og/og-${lang}` : "og-nomadswipe"}.jpg`]);
  }
  assert.match((await run("?s=x&d=rio-de-janeiro")).html, /Rio de Janeiro: places/);
});

test("a photo check that fails still names the city", async () => {
  const { html } = await run(Q, { photo: async () => { throw new Error("timeout"); } });
  assert.match(metas(html, "og:title")[0], /^Lisbon/);
});

test("people, other methods, unknown cities and hostile input leave the request alone", async () => {
  const people = ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 [FBAN/FBIOS]", "Mozilla/5.0 (Linux; Android 14) LinkedInApp", ""];
  for (const ua of people) assert.deepEqual(await run(Q, { ua }).then((r) => [r.out, r.fetched]), [undefined, 0], ua);
  assert.equal((await run(Q, { method: "HEAD" })).out, undefined);
  for (const q of ["", "?d=lisbon", "?s=x", "?s=x&d=springfield", "?s=x&d=%22%3E%3Cscript%3E", "?s=%22%3E%3Cscript%3E&d=lisbon", "?s=x&d=constructor"])
    assert.deepEqual(await run(q).then((r) => [r.out, r.fetched]), [undefined, 0], q);
});

test("a page that is not a 200 HTML page is returned as it was", async () => {
  const page = new Response("no", { status: 404 });
  assert.equal(await handler(new Request("https://nomadswipe.com/get" + Q, { headers: { "user-agent": WHATSAPP } }), { next: async () => page }), page);
});

// The shape go.js really redirects a preview fetcher to is one this function answers.
test("go.js partner redirect for a preview fetcher leads to a city preview", async () => {
  const r = await go(new Request("https://nomadswipe.com/go/app/host/lisbon-casa-azul?d=lisbon", { headers: { "user-agent": WHATSAPP } }), {});
  const loc = r.headers.get("location");
  assert.equal(loc, "/get?s=lisbon-casa-azul&d=lisbon");
  assert.match((await run(loc.slice(4))).html, /og:title" content="Lisbon: places/);
});

// Netlify (Deno) loads dest.js as an ES module with no `module`: it must still parse that way and publish on window.
test("dest.js publishes its list when loaded as an ES module", async () => {
  globalThis.window = {};
  try {
    await import("data:text/javascript," + encodeURIComponent(read("static/ns/dest.js")));
    assert.equal(globalThis.window.NSDest.slug("lisbon"), "lisbon");
  } finally { delete globalThis.window; }
});
