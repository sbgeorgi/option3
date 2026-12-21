// Run: node tests/takeout-import.test.js
const assert = require("node:assert/strict");
const { parseTakeoutCsv, parseKml, parseSavedPlaces, zipEntries, kmzKml } = require("../static/takeout-import.js");
const zlib = require("node:zlib");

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
// My Maps KML: entities, CDATA description, lines skipped, spaced coordinates, out-of-range dropped.
const kml = '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Trip</name>' +
  '<Placemark><name>Bar &amp; &lt;Grill&gt;</name><description><![CDATA[<b>Open</b> late]]></description><Point><coordinates>2.17,41.4,0</coordinates></Point></Placemark>' +
  '<Placemark><name>Route</name><LineString><coordinates>1,1 2,2</coordinates></LineString></Placemark>' +
  '<Placemark><name>Lisbon Tower</name><Point><coordinates> -9.1365 , 38.7072 </coordinates></Point></Placemark>' +
  '<Placemark><name>Bad</name><Point><coordinates>200,10</coordinates></Point></Placemark></Document></kml>';
// self-closing <Point/> must not borrow a LineString's coordinates; <name> may carry attributes
assert.deepEqual(parseKml('<kml><Placemark><name xml:space="preserve">A</name><Point/><LineString><coordinates>5,6,0 7,8,0</coordinates></LineString></Placemark><Placemark><name xml:space="preserve">B</name><Point><coordinates> 1,2,0 </coordinates></Point></Placemark></kml>').map(p => [p.name, p.lat, p.lon]), [["B", 2, 1]]);
assert.deepEqual(parseKml(kml), [
  { name: "Bar & <Grill>", lat: 41.4, lon: 2.17, note: "Open late" },
  { name: "Lisbon Tower", lat: 38.7072, lon: -9.1365, note: "" },
]);

// Takeout Saved Places.json: title, else location name; a non-Point feature is skipped.
const saved = JSON.stringify({ type: "FeatureCollection", features: [
  { type: "Feature", geometry: { type: "Point", coordinates: [2.1744, 41.4036] }, properties: { title: "Sagrada Família", location: { name: "Sagrada Família" } } },
  { type: "Feature", geometry: { type: "Point", coordinates: [-9.14, 38.71] }, properties: { location: { name: "Alfama Bar" } } },
  { type: "Feature", geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] }, properties: { title: "Route" } },
] });
assert.deepEqual(parseSavedPlaces(saved), [
  { name: "Sagrada Família", lat: 41.4036, lon: 2.1744, note: "" },
  { name: "Alfama Bar", lat: 38.71, lon: -9.14, note: "" },
]);
assert.equal(parseSavedPlaces('{"features":"x"}'), null);

// KMZ: a hand-written zip (local header + central directory + end record), one deflated and one stored entry.
function zip(entries) {
  const locals = [], centrals = [];
  let off = 0;
  for (const [name, text, method] of entries) {
    const nm = Buffer.from(name), raw = Buffer.from(text), body = method === 8 ? zlib.deflateRawSync(raw) : raw;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(method, 8); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(method, 10); cd.writeUInt32LE(body.length, 20); cd.writeUInt32LE(raw.length, 24); cd.writeUInt16LE(nm.length, 28); cd.writeUInt32LE(off, 42);
    locals.push(lh, nm, body);
    centrals.push(cd, nm);
    off += 30 + nm.length + body.length;
  }
  const cdBuf = Buffer.concat(centrals), eo = Buffer.alloc(22);
  eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(entries.length, 8); eo.writeUInt16LE(entries.length, 10); eo.writeUInt32LE(cdBuf.length, 12); eo.writeUInt32LE(off, 16);
  const all = Buffer.concat([...locals, cdBuf, eo]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}
(async () => {
  const deflated = zip([["doc.kml", kml, 8]]), stored = zip([["files/icon.png", "x", 0], ["doc.kml", kml, 0]]);
  assert.deepEqual(zipEntries(stored).map(e => e.name), ["files/icon.png", "doc.kml"]);
  assert.equal(await kmzKml(deflated), kml);
  assert.equal(await kmzKml(stored), kml);
  assert.equal(await kmzKml(zip([["readme.txt", "hi", 0]])), null);
  assert.equal(parseKml(await kmzKml(deflated)).length, 2);
  console.log("takeout-import: ok (" + rows.length + " CSV places, 2 KML pins, 2 Saved Places pins, KMZ deflate + stored)");
})();
