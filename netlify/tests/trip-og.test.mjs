import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import handler, { config } from "../edge-functions/trip-og.js";

const PAGE = (lang) => readFileSync(new URL(`../../${lang === "en" ? "" : lang + "/"}t/index.html`, import.meta.url), "utf8");
const TOKEN = "AbCdEf123456";
const PREVIEW = { trip_name: "Lisbon", sender_username: "maya", place_count: 12, destination_names: ["Alfama", "Belém", "Chiado", "Graça", "Mouraria"] };

// Runs the handler on the static page with a faked RPC; fetchImpl decides what the RPC does.
async function run(path, fetchImpl, lang = "en") {
  const real = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try {
    const res = await handler(new Request("https://nomadswipe.com" + path), { next: async () => new Response(PAGE(lang), { headers: { "content-type": "text/html; charset=utf-8" } }) });
    return { res, html: await res.text() };
  } finally { globalThis.fetch = real; }
}
const ok = (body) => async () => ({ ok: true, json: async () => body });
const head = (h) => h.split("\n").filter((l) => /og:title|og:description|twitter:title/.test(l)).join("\n");

test("runs on /t/* and bypasses on error", () => assert.deepEqual(config, { path: "/t/*", onError: "bypass" }));

test("known token gets its own title, description and twitter:title", async () => {
  const { html } = await run("/t/" + TOKEN, ok(PREVIEW));
  assert.match(html, /og:title" content="Lisbon · 12 places">/);
  assert.match(html, /twitter:title" content="Lisbon · 12 places">/);
  assert.match(html, /<title>Lisbon · 12 places · NomadSwipe<\/title>/);
  assert.match(html, /og:description" content="From maya · Alfama, Belém, Chiado, Graça\. Install NomadSwipe/);
  assert.equal(html.length > PAGE("en").length, true);
});

test("values are escaped and a single place is singular", async () => {
  const { html } = await run("/t/" + TOKEN, ok({ ...PREVIEW, trip_name: 'x"><script>alert(1)</script>', place_count: 1, sender_username: null }));
  assert.ok(!html.includes("<script>alert(1)"));
  assert.match(html, /og:title" content="x&quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt; · 1 place">/);
});

test("es page gets Spanish words", async () => {
  const { html } = await run("/t/" + TOKEN, ok(PREVIEW), "es");
  assert.match(html, /og:title" content="Lisbon · 12 lugares">/);
  assert.match(html, /content="De maya · /);
});

test("unknown token, RPC error, timeout, bad JSON and non-token paths return the static page untouched", async () => {
  const cases = [
    ["/t/" + TOKEN, ok(null)],
    ["/t/" + TOKEN, async () => ({ ok: false })],
    ["/t/" + TOKEN, async () => { throw new DOMException("timeout", "TimeoutError"); }],
    ["/t/" + TOKEN, async () => ({ ok: true, json: async () => { throw new Error("bad json"); } })],
    ["/t/" + TOKEN, ok({ trip_name: "  " })],
    ["/t/short", ok(PREVIEW)],
    ["/t/index.html", ok(PREVIEW)],
  ];
  for (const [path, f] of cases) assert.equal((await run(path, f)).html, PAGE("en"), path);
});

test("prints the rewritten head lines", async () => {
  if (!process.env.SHOW) return;
  console.log(head((await run("/t/" + TOKEN, ok(PREVIEW))).html));
});
