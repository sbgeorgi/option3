const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const M = require("../static/itinerary-map.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const prompts = [...read("chatgpt-trip-prompts.html").matchAll(/<pre id="p-[a-z]+">([^<]*)<\/pre>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
const FORM = "https://nomadswipe.com/itinerary-to-map.html?utm_source=ai-prompts#text=PLACES&city=CITY";

test("each of the six prompts asks for the closing map link", () => {
  assert.equal(prompts.length, 6);
  for (const p of prompts) assert.ok(p.includes(FORM) && p.includes("%0A"), p.slice(0, 40));
});

test("a reply that follows the form is read back by the map page's own parser", () => {
  const list = ["Sagrada Família | landmark | Eixample, Barcelona", "Fish & Chips Bar | restaurant | Gràcia, Barcelona"];
  const places = ["Sagrada Família, Eixample, Barcelona", "Fish & Chips Bar, Gràcia, Barcelona"];
  const link = FORM.replace("PLACES", places.map(encodeURIComponent).join("%0A")).replace("=CITY", "=" + encodeURIComponent("Barcelona"));
  const hash = new URL(link).hash;
  // The page's head script must still take this hash out of the address.
  const head = /if\(\/(.+?)\/\.test\(location\.hash\)\)/.exec(read("itinerary-to-map.html"))[1];
  assert.ok(new RegExp(head).test(hash));
  assert.deepEqual(M.splitLines(M.textFromHash(hash)), places);
  assert.equal(M.hashParam(hash, "city"), "Barcelona");
  // Fallback: pasting the whole reply, link line included (plain or as a markdown link), gives the places only.
  for (const last of [link, "[Open the map](" + link + ")"]) assert.deepEqual(M.splitLines(list.concat("", last).join("\n")), places);
});
