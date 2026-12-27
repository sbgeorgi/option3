// B2983a5: the itinerary-to-map converter framed inline on the 5 top Wanderlog, TripIt and My Maps how-tos.
const fs = require("fs"), path = require("path"), assert = require("assert");
const r = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const e = r("embed/itinerary-to-map.html"), full = r("itinerary-to-map.html");
assert(/<script src="\/static\/itinerary-map\.js"/.test(e), "embed loads the converter script");
assert(/<script src="\/static\/list-dest\.js" defer><\/script>\r?\n<script src="\/static\/itinerary-map\.js"/.test(e), "embed tags its app links with the list's city");
for (const id of ["text", "go", "status", "map", "results", "deck-cards", "fix", "exports", "kml", "csv", "start-day", "send-map", "send-note", "send-qr", "send-copy"])
  assert(e.includes('id="' + id + '"') && full.includes('id="' + id + '"'), "same DOM id as the full page: " + id);
// B0d9338: the framed tool has the same QR / copy-link block, and the QR generator it needs
assert(e.includes('<script src="/static/vendor/qrcode-generator-2.0.4.js" defer></script>') && e.includes("#send-qr img{"), "embed loads and sizes the QR");
// the QR keeps its own pixel size (4 px per module): squeezed to 280 px, long lists stopped decoding
for (const h of [e, full]) assert(h.includes("#send-qr img{display:block;max-width:100%;height:auto"), "QR shown at its natural size");
assert(/noindex/.test(e) && e.includes('rel="canonical" href="https://nomadswipe.com/itinerary-to-map.html"'));
assert(e.includes('<base target="_top">'), "links leave the frame");
assert(!/documentElement\.scrollHeight/.test(e), "height from body, not scrollHeight (scrollHeight >= frame height grows the frame forever)");
assert(!r("sitemap.xml").includes("/embed/"));
const pages = { "how-to-export-wanderlog-itinerary": "wanderlog", "how-to-use-wanderlog": "wanderlog", "how-to-add-places-on-wanderlog": "wanderlog",
  "google-my-maps-alternatives": "mymaps", "how-to-export-tripit-data": "tripit" };
for (const [p, preset] of Object.entries(pages)) {
  const h = r("alternatives/" + p + ".html");
  assert(h.includes('src="/embed/itinerary-to-map.html?preset=' + preset + '"'), p + " frames the converter with its preset");
  const lead = h.indexOf('<p class="lead">'), at = h.indexOf("embed/itinerary-to-map");
  // conversion_fix.py (pre-push gate) keeps the early ask directly after the lead; the frame follows it, before the first h2
  assert(lead > 0 && at > lead && at < h.indexOf("<h2", lead), p + ": frame sits between the lead and the first h2");
  assert(h.includes('href="/itinerary-to-map.html"'), p + " keeps the full-page link");
  assert(h.includes("Math.min(e.data.nsEmbedH,6000)"), p + ": the frame grows past a long list, so the send-to-phone block is not behind an inner scroll");
  assert(new RegExp("preset: *\\b" + preset).test(e) || e.includes(preset + ":"), "preset " + preset + " defined");
}
// B4f87d6: the TripIt frame takes the .ics file; the picker stays hidden for every other preset
assert(/<p id="ics-row" hidden>[^]*?<input type="file" id="ics"/.test(e) && e.includes('k === "tripit") document.getElementById("ics-row").hidden = false'), "embed: .ics picker for the tripit preset only");
// B7455a0: iPhone readers get the App Store beside every Play badge on the strip and fix cards
for (const [f, link] of [["embed/itinerary-to-map.html", "inline/itinerary-to-map"], ["itinerary-to-map.html", "inline/itinerary-to-map"], ["alternatives/google-my-maps-alternatives.html", "strip/google-my-maps-alternatives"], ["alternatives/is-sygic-better-than-google-maps.html", "strip/is-sygic-better-than-google-maps"], ["alternatives/wanderlog-alternatives.html", "strip/wanderlog-alternatives"]])
  assert(r(f).includes('href="/go/ios/' + link + '"'), f + " has the App Store badge");
// B8b046b: the same frame, no preset and lazy, lower down on 5 offline-map articles
for (const p of ["how-to-use-osmand-offline-maps", "organic-maps-not-working", "maps-me-alternatives", "save-places-for-a-trip", "mapstr-alternatives"]) {
  const h = r("alternatives/" + p + ".html");
  assert(h.split('src="/embed/itinerary-to-map.html"').length === 2, p + " frames the converter once, with no preset");
  assert(h.indexOf("embed/itinerary-to-map") > h.indexOf("<h2"), p + ": the frame does not push the article's start down");
  assert(/src="\/embed\/itinerary-to-map\.html" title="[^"]+" loading="lazy"/.test(h), p + ": titled and lazy");
  assert(h.includes('href="/itinerary-to-map.html"') && h.includes("Math.min(e.data.nsEmbedH,6000)"), p + ": full-page link and auto height");
}
// the Sheets add-on frames it with ?noapp=1: Google allows no ads in add-ons
assert(/has\("noapp"\)/.test(e) && /\.noapp #fix,\.noapp #deck-cards[^{]*\{display:none!important\}/.test(e), "no app ask in the add-on dialog");
console.log("itinerary embed OK");
