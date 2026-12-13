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
  function snippet(link, label) {
    return '<a href="' + link + '" rel="nofollow" style="display:inline-block;padding:12px 18px;border-radius:6px;background:#00456B;color:#fff;font:600 16px/1.2 system-ui,sans-serif;text-decoration:none">' + String(label).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }) + "</a>";
  }
  if (typeof module !== "undefined") { module.exports = { slugify: slugify, kitSlug: kitSlug, snippet: snippet, BASE: BASE }; return; }

  var $ = function (id) { return document.getElementById(id); };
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
    var link = BASE + slug;
    $("ck-link").value = link;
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
})();
