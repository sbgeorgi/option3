/* Itinerary to map: pasted text -> place lines -> Open-Meteo geocoding -> Leaflet map, KML and CSV. Plain JS, no deps besides Leaflet. */
(function () {
  var MAX_LINES = 40;
  var GEO = "https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=";
  // Verbs and meal words that start an itinerary line but are not part of the place name.
  var LEAD = /^(?:(?:morning|afternoon|evening|lunch|dinner|breakfast|brunch)\s*[:\-–—]\s*|(?:visit|explore|see|walk to|walk through|stop at|check out|check in at|lunch at|dinner at|breakfast at|drinks at|head to|go to|arrive in|arrive at|tour|stroll through|stroll along)\s+)/i;

  // Candidate place names, one per useful line, in order, de-duplicated, at most `max`. Free text is a guess: the user can edit the box and rerun.
  function splitLines(text, max) {
    var seen = {}, out = [];
    String(text || "").split(/\r?\n/).forEach(function (raw) {
      if (out.length >= (max || MAX_LINES)) return;
      if (/^\W*(?:day|week)\s*\d+/i.test(raw)) return; // "Day 2: ..." lines are headings, not places
      var s = raw
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")      // markdown links keep their text
        .replace(/[*_`#>~]+/g, " ")
        .replace(/^\s*(?:[-•·+]|\d+[.)])\s+/, "")
        .replace(/^\s*\d{1,2}(?::\d{2}\s*(?:am|pm)?|\s*(?:am|pm))(?:\s*(?:-|–|—|to)\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?\s*[:\-–—]?\s*/i, "")
        .trim();
      s = s.replace(LEAD, "").replace(LEAD, "").replace(/^the\s+/i, "");
      s = s.split(/\s[-–—]\s|:|\(|\.\s/)[0].replace(/[\s,;]+$/, "").trim();
      if (s.length < 2 || s.length > 80 || !/[A-Za-zÀ-￿]/.test(s)) return;
      var key = s.toLowerCase();
      if (seen[key]) return;
      seen[key] = 1;
      out.push(s);
    });
    return out;
  }

  // Wanderlog (web compact view, one place per line under day titles): drop day titles and travel-time rows, then the generic rules.
  // shortcut: Wanderlog's copied text format is not documented; this relies on the compact view's list shape, upgrade if a real paste differs.
  function parseWanderlog(text, max) {
    var keep = String(text || "").split(/\r?\n/).filter(function (raw) {
      var s = raw.replace(/[*_`#>~|]+/g, " ").trim();
      if (/^\W*(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+[a-z]*\.?\s*\d{1,2}\b/i.test(s)) return false;   // "Mon, Jan 5"
      if (/^\W*\d+(?:\.\d+)?\s*(?:min|mins|minutes|hr|hrs|hour|hours|km|mi|miles)\b[\w\s.]*$/i.test(s)) return false; // "15 min drive"
      return true;
    });
    return splitLines(keep.join("\n"), max);
  }

  // TripIt: the .ics file from "Export trip to calendar" (RFC 5545). Place = LOCATION, else SUMMARY without its "Hotel:" style prefix.
  function parseTripIt(text, max) {
    var unfolded = String(text || "").replace(/\r?\n[ \t]/g, ""), seen = {}, out = [];
    unfolded.split(/BEGIN:VEVENT/i).slice(1).forEach(function (ev) {
      if (out.length >= (max || MAX_LINES)) return;
      var get = function (prop) {
        var m = ev.match(new RegExp("^" + prop + "(?:;[^:\\r\\n]*)?:(.*)$", "im"));
        return m ? m[1].replace(/\\([,;\\])/g, "$1").replace(/\\n/gi, " ").trim() : "";
      };
      var s = get("LOCATION") || get("SUMMARY").replace(/^[^:]{1,40}:\s*/, "");
      if (s.length < 2 || s.length > 200 || seen[s.toLowerCase()]) return;
      seen[s.toLowerCase()] = 1;
      out.push(s);
    });
    return out;
  }

  // Open-Meteo knows towns and big sights, not every venue: if the full line finds nothing, retry the last comma part (usually the city).
  function queriesFor(line) {
    var parts = line.split(",").map(function (p) { return p.trim(); }).filter(Boolean);
    return parts.length > 1 ? [line, parts[parts.length - 1]] : [line];
  }

  function xml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }

  // places: [{name, lat, lon, note}]. KML coordinates are lon,lat.
  function buildKml(places, title) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + xml(title || "Itinerary") + "</name>" +
      places.map(function (p) {
        return "<Placemark><name>" + xml(p.name) + "</name>" + (p.note ? "<description>" + xml(p.note) + "</description>" : "") +
          "<Point><coordinates>" + p.lon + "," + p.lat + ",0</coordinates></Point></Placemark>";
      }).join("") + "</Document></kml>\n";
  }

  // Leading = + - @ would run as a formula in Excel; prefix an apostrophe.
  function csvCell(v) {
    var s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function buildCsv(places) {
    return ["name,latitude,longitude,note"].concat(places.map(function (p) {
      return [p.name, p.lat, p.lon, p.note].map(csvCell).join(",");
    })).join("\r\n") + "\r\n";
  }

  var api = { splitLines: splitLines, parseWanderlog: parseWanderlog, parseTripIt: parseTripIt, queriesFor: queriesFor, buildKml: buildKml, buildCsv: buildCsv, MAX_LINES: MAX_LINES };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  var $ = function (id) { return document.getElementById(id); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var found = [], map, layer;

  function lookup(q) {
    return fetch(GEO + encodeURIComponent(q)).then(function (r) {
      if (!r.ok) throw new Error("The geocoding service answered " + r.status + ". Try again in a minute.");
      return r.json();
    }).then(function (j) { return j.results && j.results[0]; });
  }

  function download(name, mime, body) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: mime }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function draw() {
    if (!window.L) return;
    if (!map) {
      map = L.map("map");
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
      layer = L.featureGroup().addTo(map);
    }
    layer.clearLayers();
    found.forEach(function (p) { L.marker([p.lat, p.lon], { title: p.name, alt: p.name }).bindPopup(xml(p.name)).addTo(layer); });
    if (found.length) map.fitBounds(layer.getBounds().pad(0.2), { maxZoom: 12 });
    else map.setView([20, 0], 2);
    map.invalidateSize();
  }

  async function run() {
    var status = $("status"), list = $("results"), go = $("go");
    var mode = $("preset") ? $("preset").value : "list", text = $("text").value;
    var lines = mode === "tripit" ? parseTripIt(text) : mode === "wanderlog" ? parseWanderlog(text) : splitLines(text);
    list.innerHTML = ""; found = [];
    $("exports").hidden = true;
    if (!lines.length) { status.textContent = "Paste some text with place names first."; return; }
    go.disabled = true;
    try {
      for (var i = 0; i < lines.length; i++) {
        status.textContent = "Looking up " + (i + 1) + " of " + lines.length + ": " + lines[i];
        var qs = queriesFor(lines[i]), hit = null, approx = false;
        for (var k = 0; k < qs.length && !hit; k++) {
          if (k || i) await sleep(300); // stay well under the free API's rate limit
          hit = await lookup(qs[k]); approx = k > 0;
        }
        var li = document.createElement("li");
        if (hit) {
          var where = [hit.admin1, hit.country].filter(Boolean).join(", ");
          var note = approx ? "Approximate: placed at " + hit.name + (where ? ", " + where : "") : where;
          found.push({ name: lines[i], lat: hit.latitude, lon: hit.longitude, note: note });
          li.textContent = lines[i] + " → " + hit.name + (where ? ", " + where : "") + (approx ? " (approximate)" : "");
        } else li.textContent = lines[i] + " → not found";
        list.appendChild(li);
      }
      status.textContent = found.length + " of " + lines.length + " lines placed on the map." + (lines.length >= MAX_LINES ? " Only the first " + MAX_LINES + " lines are used." : "");
      $("exports").hidden = !found.length;
      draw();
    } catch (e) {
      status.textContent = e.message || "Lookup failed. Check your connection and try again.";
    }
    go.disabled = false;
  }

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      $("go").onclick = run;
      var fmt = new URLSearchParams(location.search).get("format");
      if ($("preset") && fmt) $("preset").value = fmt; // landing pages link here as ?format=wanderlog
      draw();
      $("kml").onclick = function () { download("itinerary.kml", "application/vnd.google-earth.kml+xml", buildKml(found)); };
      $("csv").onclick = function () { download("itinerary.csv", "text/csv", buildCsv(found)); };
    });
  }
})();
