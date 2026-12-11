// Run: node tests/takeout-import.test.js
const assert = require("node:assert/strict");
const { parseTakeoutCsv } = require("../static/takeout-import.js");

const csv = '﻿Title,Note,URL,Comment\r\n' +
  'Café de Flore,"Best, hot chocolate",https://www.google.com/maps/place/Caf%C3%A9+de+Flore/data=!4m2,\r\n' +
  '"Shop ""Un""\nCoin",,https://www.google.com/maps/place/Un+Coin,\n' +
  ',no title,https://www.google.com/maps/place/x,\n' +
  'Eiffel Tower,,https://www.google.com/maps/place/Eiffel+Tower,';

const rows = parseTakeoutCsv(csv);
assert.deepEqual(rows, [
  { title: "Café de Flore", note: "Best, hot chocolate", url: "https://www.google.com/maps/place/Caf%C3%A9+de+Flore/data=!4m2" },
  { title: 'Shop "Un"\nCoin', note: "", url: "https://www.google.com/maps/place/Un+Coin" },
  { title: "Eiffel Tower", note: "", url: "https://www.google.com/maps/place/Eiffel+Tower" },
]);
assert.equal(parseTakeoutCsv("Name,Address\nA,B"), null);
assert.deepEqual(parseTakeoutCsv("Title,Note,URL,Comment\n"), []);
console.log("takeout-import: ok (" + rows.length + " places, BOM + quoted commas + CRLF)");
