import test from "node:test";
import assert from "node:assert/strict";
import handler, { embedHost, config } from "../edge-functions/embed-host.js";

const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";

async function run(path, headers) {
  const real = globalThis.fetch, sent = [], pending = [];
  globalThis.fetch = async (url, opts) => { sent.push(JSON.parse(opts.body)); return { ok: true }; };
  try {
    const req = new Request("https://nomadswipe.com" + path, { headers: { "user-agent": ANDROID, ...headers } });
    const res = await handler(req, { waitUntil: (p) => pending.push(p), next: () => new Response("page") });
    await Promise.all(pending);
    return { res, sent };
  } finally { globalThis.fetch = real; }
}

test("host only, dots folded to the slug alphabet", () => {
  assert.equal(embedHost("https://www.Travel-Blog.example.com/post/1?x=y"), "travel-blog--example--com");
  assert.equal(embedHost("https://nomadswipe.com/data/"), "");
  assert.equal(embedHost("https://es.nomadswipe.com/"), "");
  assert.equal(embedHost("http://127.0.0.1:8080/"), "");
  assert.equal(embedHost("not a url"), "");
  assert.match(embedHost("https://a.b.c/"), /^[a-z0-9-]{1,80}$/);
});

test("external framing page counts once, page unchanged", async () => {
  const { res, sent } = await run("/embed/schengen.html", { referer: "https://blog.example.org/" });
  assert.equal(await res.text(), "page");
  assert.deepEqual(sent, [{ p_slug: "blog--example--org", p_what: "embed-load", p_device: "android" }]);
});

test("no referer, own site, opt-out and bots count nothing", async () => {
  for (const h of [{}, { referer: "https://nomadswipe.com/x" }, { referer: "https://a.org/", "sec-gpc": "1" }]) {
    assert.equal((await run("/trip-card/abc", h)).sent.length, 0);
  }
  const real = globalThis.fetch; let n = 0; globalThis.fetch = async () => { n++; return { ok: true }; };
  try { await handler(new Request("https://nomadswipe.com/embed/x", { headers: { "user-agent": "Googlebot/2.1", referer: "https://a.org/" } }), { next: () => new Response("") }); }
  finally { globalThis.fetch = real; }
  assert.equal(n, 0);
  assert.deepEqual(config.path, ["/embed/*", "/trip-card/*"]);
});
