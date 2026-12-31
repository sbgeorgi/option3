// Run: node --test tests/mcp-v2.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import handler from "../netlify/edge-functions/mcp.js";
import fs from "node:fs";

const snap = fs.readFileSync(new URL("../data/city-places-2026-12.json", import.meta.url), "utf8");
globalThis.fetch = async (u) => String(u).includes("/rpc/mcp_search_city_places")
  ? new Response(JSON.stringify([{ id: "p1", name: "A", city: "Lisbon", category: "bar", description: "d" }, { id: "p2", name: "B", city: "Nowhereville", category: "bar", description: "d" }]))
  : new Response(snap);
const rpc = async (method, params) => (await handler(new Request("https://nomadswipe.com/mcp", { method: "POST", headers: { "x-nf-client-connection-ip": "9.9." + Math.random() }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }), {})).json();

test("tools/list has get_city_summary", async () => {
  assert.ok((await rpc("tools/list")).result.tools.some((t) => t.name === "get_city_summary"));
});
test("cards carry page_url only where a deck page exists", async () => {
  const r = await rpc("tools/call", { name: "search_city_places", arguments: { city: "Lisbon" } });
  const [a, b] = JSON.parse(r.result.content[0].text).places;
  assert.equal(a.page_url, "https://nomadswipe.com/cities/lisbon.md");
  assert.equal("page_url" in b, false);
});
test("get_city_summary returns place_count", async () => {
  const r = await rpc("tools/call", { name: "get_city_summary", arguments: { city: "lisbon" } });
  const o = JSON.parse(r.result.content[0].text);
  assert.equal(typeof o.place_count, "number");
  assert.equal(o.page_url, "https://nomadswipe.com/cities/lisbon.md");
  assert.match(o.app_store_link, /nomadswipe\.com\/go\/ios\/result\/mcp/);
});
test("get_city_summary answers every deck city, common spellings and unknown cities", async () => {
  const ask = async (city) => { const { result } = await rpc("tools/call", { name: "get_city_summary", arguments: { city } }); assert.ok(!result.isError, city); return JSON.parse(result.content[0].text); };
  const rome = await ask("Rome");
  assert.equal(rome.place_count, null);
  assert.equal(rome.page_url, "https://nomadswipe.com/cities/rome.md");
  assert.match(rome.app_store_link, /nomadswipe\.com\/go\/ios\/result\/mcp/);
  assert.match(rome.note, /search_city_places/);
  assert.equal(typeof (await ask("New York")).place_count, "number");
  assert.equal((await ask("Rio")).page_url, "https://nomadswipe.com/cities/rio-de-janeiro.md");
  assert.equal("page_url" in (await ask("Constructor")), false);
});

test("map_places adds one pin slot per place for our own cards, and none when the lookup fails or returns junk", async () => {
  const before = globalThis.fetch;
  const url = async (rows) => {
    globalThis.fetch = async () => new Response(JSON.stringify(rows), { status: rows ? 200 : 404 });
    const { result } = await rpc("tools/call", { name: "map_places", arguments: { city: "Barcelona", places: ["Cafe Uno - Gothic", "Nowhere"] } });
    return new URL(JSON.parse(result.content[0].text).map_url).hash;
  };
  try {
    assert.equal(new URLSearchParams((await url([{ name: "Cafe Uno - Gothic", lat: 41.38, lon: 2.17 }])).slice(1)).get("pins"), "41.38000,2.17000;");
    for (const rows of [null, [], [{ name: "Nowhere", lat: "1", lon: 2 }]]) assert.ok(!(await url(rows)).includes("pins"));
  } finally { globalThis.fetch = before; }
});

test("get_city_summary counts a city outside the snapshot (Tokyo) live, dated today, and keeps the old answer when the count fails", async () => {
  const before = globalThis.fetch;
  const ask = async (city, rows, status = 200) => {
    globalThis.fetch = async (u) => String(u).includes("/rpc/mcp_city_place_count") ? new Response(JSON.stringify(rows), { status }) : new Response(snap);
    return JSON.parse((await rpc("tools/call", { name: "get_city_summary", arguments: { city } })).result.content[0].text);
  };
  try {
    const tokyo = await ask("Tokyo", [{ city: "Tokyo", places: 123 }]);
    assert.deepEqual([tokyo.place_count, tokyo.radius_km, tokyo.as_of], [123, 10, new Date().toISOString().slice(0, 10)]);
    assert.equal(tokyo.page_url, "https://nomadswipe.com/cities/tokyo.md");
    assert.equal((await ask("Florianopolis", [{ city: "Florian\u00f3polis", places: 45 }])).page_url, "https://nomadswipe.com/cities/florianopolis.md");
    assert.equal((await ask("Tokyo", [], 404)).place_count, null);
    assert.equal((await ask("Tokyo", [])).place_count, null);
    assert.equal((await ask("Lisbon", {}, 500)).as_of, JSON.parse(snap).as_of);
    // the count reads only the name before a comma: "Athens, GA" must not get the figure for Greece
    assert.equal((await ask("Athens, GA", [{ city: "Athens", places: 900 }])).place_count, null);
    assert.equal((await ask("Washington, D.C.", [{ city: "Washington, D.C.", places: 90 }])).place_count, 90);
  } finally { globalThis.fetch = before; }
});
