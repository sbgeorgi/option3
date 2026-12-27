// Creator link kit (B557a6d): city or trip + tag -> /go/app/creator/<slug> link, QR PNG, button snippet. Runs in the browser only.
(function () {
  "use strict";
  var BASE = "https://nomadswipe.com/go/app/creator/";
  // Matches go.js SLUG /^[a-z0-9-]{1,80}$/: anything else falls back to an uncounted Play link.
  function slugify(s) {
    return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function kitSlug(place, tag) {
    var a = slugify(place), b = slugify(tag);
    return [a, b].filter(Boolean).join("-").slice(0, 80).replace(/-+$/, "");
  }
  // ?d=<city slug>: go.js puts it in the Play referrer as nsdest=, so the app opens that city after an Android install (as in for-guides.js).
  // "" for a trip name or a town the app does not know: the link stays plain.
  var deck = typeof module !== "undefined" ? require("./static/ns/dest.js").slug : function (c) { return window.NSDest ? window.NSDest.slug(c) : ""; };
  function kitLink(place, tag) {
    var s = kitSlug(place, tag), d = deck(place);
    return s ? BASE + s + (d ? "?d=" + d : "") : "";
  }
  function snippet(link, label) {
    return '<a href="' + link + '" rel="nofollow" style="display:inline-block;padding:12px 18px;border-radius:6px;background:#00456B;color:#fff;font:600 16px/1.2 system-ui,sans-serif;text-decoration:none">' + String(label).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }) + "</a>";
  }
  if (typeof module !== "undefined") { module.exports = { slugify: slugify, kitSlug: kitSlug, kitLink: kitLink, snippet: snippet, BASE: BASE }; return; }

  var $ = function (id) { return document.getElementById(id); };
  // The last one made here comes back on the next visit (B212f85). With storage blocked or broken the form just starts empty.
  var KEY = "ns_partner_for-creators";
  function recall() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function remember(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function showOpens() { $("tc-form").dispatchEvent(new Event("submit", { cancelable: true })); }
  var form = $("ck-form"), out = $("ck-out");
  function copy(id, btn) {
    var t = $(id).value || $(id).textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(
      function () { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy"; }, 1500); },
      function () { $(id).select && $(id).select(); });
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var place = $("ck-place").value.trim();
    var slug = kitSlug(place, $("ck-tag").value);
    if (!slug) { $("ck-err").textContent = "Enter a city or trip name with at least one letter or digit."; out.hidden = true; return; }
    $("ck-err").textContent = "";
    var link = kitLink(place, $("ck-tag").value);
    $("ck-link").value = $("tc-link").value = link; $("tc-out").textContent = "";
    remember({ place: place, tag: $("ck-tag").value });
    $("ck-html").value = snippet(link, "Plan " + (place || "this trip") + " in NomadSwipe");
    var qr = qrcode(0, "M"); qr.addData(link); qr.make();
    // qrcode-generator draws a GIF; redraw it on a canvas so the download is a real PNG.
    var cell = 8, m = 4, n = qr.getModuleCount(), size = (n + 2 * m) * cell;
    var c = document.createElement("canvas"); c.width = c.height = size;
    var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, size, size); g.fillStyle = "#000";
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + m) * cell, (y + m) * cell, cell, cell);
    var png = c.toDataURL("image/png");
    var img = $("ck-qr"); img.src = png; img.alt = "QR code that opens " + link;
    var dl = $("ck-png"); dl.href = png; dl.download = "nomadswipe-" + slug + "-qr.png";
    out.hidden = false;
  });
  $("ck-copy-link").addEventListener("click", function () { copy("ck-link", this); });
  $("ck-copy-html").addEventListener("click", function () { copy("ck-html", this); });
  document.addEventListener("DOMContentLoaded", function () { // after the opens form below has its handler
    var last = recall();
    if (!last.place && !last.tag) return;
    $("ck-place").value = last.place || ""; $("ck-tag").value = last.tag || "";
    form.dispatchEvent(new Event("submit", { cancelable: true })); showOpens();
  });
})();

// "How is my link doing?" (B14a92b): the 28 day opens of one pasted link, from ns_slug_taps. One number, nothing else.
(function () {
  "use strict";
  // Only the last part of a /go/app/<kind>/ or /go/play/<kind>/ link is sent; anything else is refused.
  function linkSlug(s) {
    var m = /\/go\/(?:app|play)\/(?:host|guide|coliving|agent|venue|creator)\/([a-z0-9-]{1,80})(?![a-z0-9-])/.exec(String(s || "").trim().toLowerCase());
    return m ? m[1] : "";
  }
  if (typeof module !== "undefined") { module.exports.linkSlug = linkSlug; return; }
  var form = document.getElementById("tc-form"), out = document.getElementById("tc-out");
  if (!form) return;
  var key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU"; // anon key, public by design (netlify/lib/ns-count.js)
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var slug = linkSlug(document.getElementById("tc-link").value);
    if (!slug) { out.textContent = "Paste the whole link from your card. It has /go/app/ or /go/play/ in it."; return; }
    out.textContent = "Looking it up."; var note = out.firstChild; // a new card or lookup replaces this node, so a late reply never shows under another link
    return fetch("https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/ns_slug_taps", { method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ p_slug: slug }) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (n) {
        if (typeof n !== "number") throw 0;
        note.data = !n ? "Not opened yet in the last 28 days." : "Opened " + n + (n === 1 ? " time" : " times") + " in the last 28 days.";
      })
      .catch(function () { note.data = "The number did not load. Try again later."; });
  });
})();
