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

  if (typeof module !== "undefined" && module.exports) module.exports = { parseTakeoutCsv: parseTakeoutCsv };
  else root.parseTakeoutCsv = parseTakeoutCsv;
})(typeof window !== "undefined" ? window : this);
