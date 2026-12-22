/* Google Takeout Saved-list CSV (Title,Note,URL,Comment) -> places, in the browser only. Port of the app's lib/takeoutImport.ts, without the row cap. */
(function (root) {
  // RFC 4180 records: quoted fields, "" escapes, CRLF or LF, newlines inside quotes.
  function records(text) {
    var out = [], row = [], cell = "", quoted = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (quoted) {
        if (ch !== '"') cell += ch;
        else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else if (ch === '"') quoted = true;
      else if (ch === ",") { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); cell = ""; out.push(row); row = [];
      } else cell += ch;
    }
    if (cell || row.length) { row.push(cell); out.push(row); }
    return out;
  }

  // Rows with a title, or null when there is no Title column (not a Takeout saved list). A UTF-8 BOM is dropped.
  function parseTakeoutCsv(text) {
    var recs = records(String(text).replace(/^﻿/, "")), head = recs[0] || [], body = recs.slice(1);
    function col(name) { return head.findIndex(function (h) { return h.trim().toLowerCase() === name; }); }
    var t = col("title"), n = col("note"), u = col("url");
    if (t < 0) return null;
    return body.map(function (r) {
      return { title: (r[t] || "").trim(), note: n < 0 ? "" : (r[n] || "").trim(), url: u < 0 ? "" : (r[u] || "").trim() };
    }).filter(function (r) { return r.title; });
  }

  // Pins that already carry coordinates: {name, lat, lon, note}, or null when lon/lat are not numbers in range.
  function pin(name, lon, lat, note) {
    var x = String(lon).trim() === "" ? NaN : Number(lon), y = String(lat).trim() === "" ? NaN : Number(lat);
    return Math.abs(y) <= 90 && Math.abs(x) <= 180 ? { name: name || "Unnamed place", lat: y, lon: x, note: note || "" } : null;
  }
  var ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  function unxml(s) {
    return String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, function (m, e) {
      if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1));
      return ENT[e.toLowerCase()];
    });
  }

  // Google My Maps KML: each Placemark with a Point (lines and areas are skipped). Coordinates are lon,lat[,alt].
  function parseKml(text) {
    var out = [], re = /<Placemark[\s>][\s\S]*?<\/Placemark>/g, m;
    while ((m = re.exec(String(text)))) {
      var pt = /<Point(?:\s[^>]*)?>[\s\S]*?<coordinates>([^<]*)<\/coordinates>/.exec(m[0]), nm = /<name(?:\s[^>]*)?>([\s\S]*?)<\/name>/.exec(m[0]);
      var ds = /<description>([\s\S]*?)<\/description>/.exec(m[0]), c = pt && pt[1].trim().split(",");
      var p = c && pin(nm ? unxml(nm[1]).trim() : "", c[0], c[1], ds ? unxml(ds[1]).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() : "");
      if (p) out.push(p);
    }
    return out;
  }

  // Takeout "Saved Places.json" (GeoJSON FeatureCollection, geometry coordinates [lon,lat]); null when the JSON is not one.
  function parseSavedPlaces(text) {
    var j = JSON.parse(String(text).replace(/^﻿/, ""));
    if (!j || !Array.isArray(j.features)) return null;
    return j.features.map(function (f) {
      var g = f && f.geometry, pr = (f && f.properties) || {};
      if (!g || g.type !== "Point" || !Array.isArray(g.coordinates)) return null;
      return pin(pr.title || (pr.location && pr.location.name) || "", g.coordinates[0], g.coordinates[1], "");
    }).filter(Boolean);
  }

  // Entries of a zip from its central directory: [{name, method, data}], method 0 = stored, 8 = deflate. Zip64 is not read.
  function zipEntries(buf) {
    var b = new Uint8Array(buf), v = new DataView(buf), out = [], lo = Math.max(0, b.length - 65557), e = b.length - 22;
    while (e >= lo && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < lo) return out;
    var n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true);
    for (var i = 0; i < n; i++) {
      var method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nlen = v.getUint16(p + 28, true), xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true);
      var off = v.getUint32(p + 42, true), start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
      out.push({ name: new TextDecoder().decode(b.subarray(p + 46, p + 46 + nlen)), method: method, data: b.subarray(start, start + csize) });
      p += 46 + nlen + xlen + clen;
    }
    return out;
  }

  // The first .kml entry of a KMZ as text, or null when there is none. Deflate uses the browser's DecompressionStream.
  async function kmzKml(buf) {
    var e = zipEntries(buf).find(function (x) { return /\.kml$/i.test(x.name); });
    if (!e) return null;
    if (e.method === 0) return new TextDecoder().decode(e.data);
    if (e.method !== 8) throw new Error("This KMZ uses a zip compression the browser cannot read.");
    var s = new Blob([e.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new TextDecoder().decode(await new Response(s).arrayBuffer());
  }

  // A picked file -> pins with coordinates (.kml, .kmz, Saved Places .json); null for other files (the caller reads them as CSV).
  async function placesFromFile(f) {
    var n = f.name.toLowerCase();
    if (/\.kmz$/.test(n)) return parseKml((await kmzKml(await f.arrayBuffer())) || "");
    if (/\.kml$/.test(n)) return parseKml(await f.text());
    if (/\.json$/.test(n)) return parseSavedPlaces(await f.text());
    return null;
  }

  var api = { parseTakeoutCsv: parseTakeoutCsv, parseKml: parseKml, parseSavedPlaces: parseSavedPlaces, zipEntries: zipEntries, kmzKml: kmzKml, placesFromFile: placesFromFile };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== "undefined" ? window : this);
