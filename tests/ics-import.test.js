// Bf42a2b: parseIcs in static/itinerary-map.js. Run: node --test tests/ics-import.test.js
const test = require("node:test"), assert = require("assert"), { parseIcs, icsText, splitLines } = require("../static/itinerary-map.js");
const ics = [
  "BEGIN:VCALENDAR", "BEGIN:VEVENT", "SUMMARY:Sagrada Fam\\, Barcelona", "DTSTART;VALUE=DATE:20270314", "LOCATION:Carrer de Mallorca 401",
  "GEO:41.4036;2.1744", "END:VEVENT",
  "BEGIN:VEVENT", "SUMMARY:Lunch at the", "  market", "DTSTART:20270312T120000Z", "LOCATION:Mercat de la Boqueria\\, Barcelona", "END:VEVENT",
  "BEGIN:VEVENT", "SUMMARY:Flight to Barcelona (BA 478)", "DTSTART:20270311T080000Z", "LOCATION:LHR to BCN", "END:VEVENT",
  "BEGIN:VEVENT", "SUMMARY:Transfer", "DTSTART:20270313T080000Z", "LOCATION:JFK -> LAX", "END:VEVENT", "END:VCALENDAR",
].join("\r\n").replace("Lunch at the\r\n  market", "Lunch at the\r\n  market");
test("parseIcs", () => {
  const r = parseIcs(ics);
  assert.strictEqual(r.stops.length, 2, "both flights skipped");
  assert.deepStrictEqual(r.stops.map((s) => s.day), [1, 3], "day 1 = earliest kept event");
  assert.strictEqual(r.startWd, new Date(Date.UTC(2027, 2, 12)).getUTCDay());
  assert.strictEqual(r.stops[0].lat, undefined);
  assert.strictEqual(r.stops[0].line, "Mercat de la Boqueria, Barcelona", "no GEO: LOCATION goes to the geocoder, escapes undone");
  assert.deepStrictEqual([r.stops[1].line, r.stops[1].lat, r.stops[1].lon], ["Sagrada Fam, Barcelona", 41.4036, 2.1744], "GEO wins");
});
test("folded lines unfold", () => {
  const r = parseIcs("BEGIN:VEVENT\r\nSUMMARY:Park Gue\r\n ll\r\nDTSTART:20270101\r\nEND:VEVENT");
  assert.strictEqual(r.stops[0].line, "Park Guell");
});
const ev = (o) => "BEGIN:VEVENT\r\n" + Object.entries({ DTSTART: "20270312", ...o }).map(([k, v]) => k + ":" + v).join("\r\n") + "\r\nEND:VEVENT\r\n";
test("Australian postcodes in LOCATION are not flight numbers", () => {
  for (const l of ["45 King William St, Adelaide SA 5000", "1 Hay St, Perth WA 6000"])
    assert.strictEqual(parseIcs(ev({ SUMMARY: "Lunch", LOCATION: l })).stops.length, 1, l);
  assert.strictEqual(parseIcs(ev({ SUMMARY: "QF 12", LOCATION: "Sydney" })).stops.length, 0);
  assert.strictEqual(parseIcs(ev({ SUMMARY: "SYD to LAX" })).stops.length, 0);
  assert.strictEqual(parseIcs(ev({ SUMMARY: "Flight to Lisbon (TP 5)", LOCATION: "Newark EWR" })).stops.length, 0);
  assert.strictEqual(parseIcs(ev({ SUMMARY: "Flights to Rome" })).stops.length, 0);
  assert.strictEqual(parseIcs(ev({ SUMMARY: "Dinner", LOCATION: "\\nRamiro\\nLisboa" })).stops[0].line, "Ramiro, Lisboa");
  assert.strictEqual(parseIcs(ev({ SUMMARY: "Museum of Flight", LOCATION: "Seattle" })).stops.length, 1);
});
test("GEO coordinates are found again under the name the page reads from the box", () => {
  for (const [s, want] of [["Check-in: Hotel Lisboa", "Hotel Lisboa"], ["Dinner at Time Out Market", "Time Out Market"], ["Louvre - guided tour", "Louvre"], ["Louvre (tickets)", "Louvre"], ["Visit: St. George Castle", "St George Castle"], ["Reservation: Ramiro", "Ramiro"], ["The Tour d'Argent", "Tour d'Argent"]]) {
    const r = icsText(parseIcs(ev({ SUMMARY: s, GEO: "38.7;-9.1" })).stops), read = splitLines(r.text);
    assert.deepStrictEqual(read, [want]);
    assert.deepStrictEqual(r.preset[read[0]], { latitude: 38.7, longitude: -9.1 }, s);
  }
});
test("addresses over several lines keep the name and the town", () => {
  const read = (l) => splitLines(icsText(parseIcs(ev({ SUMMARY: "Lunch", LOCATION: l })).stops).text);
  assert.deepStrictEqual(read("Time Out Market\\nAv. 24 de Julho 49\\n1200-479 Lisboa\\nPortugal"), ["Time Out Market, Av 24 de Julho 49, 1200-479 Lisboa, Portugal"]);
  assert.deepStrictEqual(read("Museum Hotel (Old Town)\\, 5 Main St\\, Austin"), ["Museum Hotel, 5 Main St, Austin"]);
  assert.deepStrictEqual(read("Pl. de Catalunya\\, Barcelona"), ["Pl de Catalunya, Barcelona"]);
  assert.deepStrictEqual(read("C. de Alcalá 42\\, Madrid"), ["C de Alcalá 42, Madrid"]);
  assert.deepStrictEqual(splitLines("See Wall St. Lunch after\nVisit St. Mark's Square. Then coffee"), ["Wall St", "St Mark's Square"], "typed text still ends at a sentence");
  assert.deepStrictEqual(read("Museu Nacional do Azulejo\\nRua da Madre de Deus numero 4\\n1900-312 Lisboa\\nLisboa\\nPortugal"), ["Museu Nacional do Azulejo, 1900-312 Lisboa, Lisboa, Portugal"]);
});
test("run() looks places up in the linked city, also after a line is added, and not once the list is replaced", async () => {
  const fs = require("fs"), path = require("path"), vm = require("vm"), els = {}, asked = [];
  let init;
  const el = () => ({ style: {}, value: "", appendChild() {}, children: [{}, {}, {}], firstChild: {}, insertAdjacentElement() {} });
  const layer = { addTo: () => layer, clearLayers() {}, bindPopup: () => layer, getBounds: () => ({}) }, map = { setView: () => map, invalidateSize() {}, fitBounds() {}, removeLayer() {} };
  const ctx = { document: { addEventListener: (n, f) => { if (n === "DOMContentLoaded") init = f; }, createElement: el, getElementById: (id) => /^(deck-cards|file|ics)$/.test(id) ? null : (els[id] = els[id] || el()) },
    location: { hash: "#text=Central%20Market&city=Phnom%20Penh" }, URLSearchParams, AbortSignal, setTimeout: (f) => setTimeout(f, 0),
    fetch: async (u) => { asked.push(decodeURIComponent(String(u))); return { ok: true, status: 200, json: async () => ({ features: [], results: [], places: [] }) }; },
    L: { map: () => map, tileLayer: () => layer, layerGroup: () => layer, featureGroup: () => layer, marker: () => layer } };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../static/itinerary-map.js"), "utf8"), ctx);
  const settle = () => new Promise((r) => setTimeout(r, 150));
  init(); await settle();
  assert.ok(asked.some((u) => u.includes("Central Market, Phnom Penh")), asked.join("\n"));
  asked.length = 0; els.text.value = "Central Market\nNational Museum"; await els.go.onclick(); await settle();
  assert.ok(asked.some((u) => u.includes("National Museum, Phnom Penh")), asked.join("\n"));
  asked.length = 0; els.text.value = "Louvre"; await els.go.onclick(); await settle();
  assert.ok(asked.some((u) => u.includes("Louvre")) && !asked.some((u) => u.includes("Phnom")), asked.join("\n"));
});
test("the script starts on the embed page, which has no #ics", () => {
  const fs = require("fs"), path = require("path"), vm = require("vm"), root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "embed/itinerary-to-map.html"), "utf8"), els = {};
  let init;
  const document = { addEventListener: (n, f) => { if (n === "DOMContentLoaded") init = f; }, createElement: () => ({ style: {}, appendChild() {} }),
    getElementById: (id) => html.includes('id="' + id + '"') ? (els[id] = els[id] || { style: {}, appendChild() {}, value: "" }) : null };
  const layer = { addTo: () => layer, clearLayers() {}, bindPopup: () => layer }, map = { setView: () => map, invalidateSize() {}, fitBounds() {} };
  const ctx = { document, location: { hash: "" }, URLSearchParams, setTimeout, L: { map: () => map, tileLayer: () => layer, layerGroup: () => layer, featureGroup: () => layer } };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(root, "static/itinerary-map.js"), "utf8"), ctx);
  init();
  assert.strictEqual(typeof els.kml.onclick, "function"); assert.strictEqual(typeof els.csv.onclick, "function");
});
test("every placed stop gets Google Maps and Apple Maps links, in the list and the pin popup, device order, names as text", async () => {
  const fs = require("fs"), path = require("path"), vm = require("vm"), root = path.join(__dirname, "..");
  for (const [userAgent, order] of [["Mozilla/5.0 (Linux; Android 14)", ["Google Maps", "Apple Maps"]], ["Mozilla/5.0 (iPhone)", ["Apple Maps", "Google Maps"]]]) {
    const els = {}, popups = [], name = "<img src=x onerror=alert> Market";
    let init;
    const el = () => { const e = { style: {}, value: "", kids: [], appendChild(c) { e.kids.push(c); }, insertAdjacentElement() {} }; return e; };
    const layer = { addTo: () => layer, clearLayers() {}, bindPopup: (x) => { popups.push(x); return layer; }, getBounds: () => ({ pad: () => ({}) }) }, map = { setView: () => map, invalidateSize() {}, fitBounds() {}, removeLayer() {} };
    const ctx = { document: { addEventListener: (n, f) => { if (n === "DOMContentLoaded") init = f; }, createElement: el, getElementById: (id) => /^(deck-cards|file|ics)$/.test(id) ? null : (els[id] = els[id] || el()) },
      navigator: { userAgent }, location: { hash: "#text=" + encodeURIComponent(name) }, URLSearchParams, AbortSignal, setTimeout: (f) => setTimeout(f, 0),
      fetch: async () => ({ ok: true, status: 200, json: async () => ({ features: [{ geometry: { coordinates: [104.9, 11.5] }, properties: { name: "Market" } }], results: [{ name: "Market", latitude: 11.5, longitude: 104.9 }], places: [] }) }),
      L: { map: () => map, tileLayer: () => layer, layerGroup: () => layer, featureGroup: () => layer, marker: () => layer } };
    ctx.window = ctx;
    for (const f of ["static/ns/stop-maps.js", "static/itinerary-map.js"]) vm.runInNewContext(fs.readFileSync(path.join(root, f), "utf8"), ctx);
    init(); await new Promise((r) => setTimeout(r, 150));
    const row = els.results.kids[0].kids.find((k) => k.className === "maps"), pin = popups[0].kids;
    for (const box of [row, pin[1]]) {
      assert.deepStrictEqual(box.kids.map((a) => a.textContent), order);
      for (const a of box.kids) assert.ok(a.href.includes("11.5,104.9"), a.href);
    }
    assert.ok(pin[0].textContent.startsWith("<img"), pin[0].textContent);
  }
  for (const page of ["itinerary-to-map.html", "embed/itinerary-to-map.html"])
    assert.match(fs.readFileSync(path.join(root, page), "utf8"), /stop-maps\.js" defer>[\s\S]*itinerary-map\.js/);
});
test("empty", () => assert.deepStrictEqual(parseIcs(""), { stops: [], startWd: null }));
