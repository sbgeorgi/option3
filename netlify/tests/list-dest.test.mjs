import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { destFor } = createRequire(import.meta.url)("../../static/list-dest.js");

test("most-named deck city wins, aliases and accents fold, none gives empty", () => {
  assert.equal(destFor("Day 1 Belém Tower, Lisbon\nTime Out Market, Lisbon\nSintra"), "lisbon");
  assert.equal(destFor("Katz's Deli, NYC\nCentral Park, New York\nTop of the Rock, New York City\nLisbon"), "new-york-city");
  assert.equal(destFor("Café, Mexico City"), "mexico-city");
  assert.equal(destFor("Eiffel Tower, Paris"), "paris");
  assert.equal(destFor("Sagrada Familia"), "");
  assert.equal(destFor("Kyoto and Munich"), ""); // not in the app-city list (static/ns/dest.js KNOWN)
});
