// Buyer city links (B1319cb, built by tools/build-for-buyers.js): city + optional tag -> counted /go/app/coliving/<slug> link carrying src=coliving. Runs in the browser only.
(function () {
  "use strict";
  var BASE = "https://nomadswipe.com/go/app/coliving/";
  // Matches go.js SLUG /^[a-z0-9-]{1,80}$/: anything else falls back to an uncounted Play link.
  function slugify(s) {
    return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function agentSlug(city, tag) {
    return [slugify(city), slugify(tag)].filter(Boolean).join("-").slice(0, 80).replace(/-+$/, "");
  }
  function agentLink(city, tag) {
    var s = agentSlug(city, tag);
    return s ? BASE + s + "?src=coliving&utm_source=coliving&utm_medium=referral&utm_campaign=" + s : "";
  }
  // The form's link. ?d=<city slug>: go.js puts it in the Play referrer as nsdest=, so the app opens that city after install.
  // shortcut: the static table in for-colivings.html still lists agentLink() without d=, fold this into agentLink when the table is updated.
  // The deck city as the app spells it (Lisboa -> lisbon); "" for a town it does not know or would mix up (Valencia), so the link stays plain.
  var deck = typeof module !== "undefined" ? require("./static/ns/dest.js").slug : function (c) { return window.NSDest ? window.NSDest.slug(c) : ""; };
  function cityLink(city, tag) {
    var link = agentLink(city, tag), d = deck(city);
    return link && d ? link + "&d=" + d : link;
  }
  if (typeof module !== "undefined") { module.exports = { slugify: slugify, agentSlug: agentSlug, agentLink: agentLink, cityLink: cityLink, BASE: BASE }; return; }

  var $ = function (id) { return document.getElementById(id); };
  // The last one made here comes back on the next visit (B212f85). With storage blocked or broken the form just starts empty.
  var KEY = "ns_partner_for-colivings";
  function recall() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function remember(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function showOpens() { $("tc-form").dispatchEvent(new Event("submit", { cancelable: true })); }
  var data = null;
  function load() {
    return fetch("/data/host-card-places.json").then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { data = d.cities; return data; });
  }
  load().then(function (cities) {
    var sel = $("ta-city");
    Object.keys(cities).forEach(function (c) { var o = document.createElement("option"); o.value = o.textContent = c; sel.appendChild(o); });
    var other = document.createElement("option"); other.value = ""; other.textContent = "My city is not listed"; sel.appendChild(other);
    sel.options[0].textContent = "Choose a city"; // B88bd5c: the hidden first option kept saying "Loading cities"
    sel.disabled = false; $("ta-go").disabled = false;
    var last = recall(), typed = $("ta-tag").value;
    if (!last.city || (typed && typed !== last.tag)) return; // a tag typed while the list loaded wins
    if (cities[last.city]) sel.value = last.city; else { sel.selectedIndex = sel.options.length - 1; $("ta-other-city").value = last.city; }
    sel.dispatchEvent(new Event("change"));
    $("ta-tag").value = last.tag || "";
    $("ta-go").click(); showOpens();
  }, function () { $("ta-city").options[0].textContent = "Cities did not load"; $("ta-err").textContent = "The city list did not load. Reload the page to try again."; });

  $("ta-city").addEventListener("change", function () { $("ta-other").hidden = this.value !== ""; });
  $("ta-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var city = $("ta-city").value || $("ta-other-city").value.trim();
    var link = cityLink(city, $("ta-tag").value);
    if (!slugify(city)) { $("ta-err").textContent = "Pick a city, or type it with at least one letter."; $("ta-out").hidden = true; return; }
    $("ta-err").textContent = "";
    $("ta-link").value = $("tc-link").value = link; $("tc-out").textContent = "";
    remember({ city: city, tag: $("ta-tag").value });
    // B8d54ea: no d= in the link, so the app does not open this city after install.
    $("ta-nocity").hidden = !!deck(city);
    $("ta-nocity").textContent = "This link opens the app's store page, not your city. If the app has " + city + ", tell them to pick it there.";
    // Same drawing as for-creators.js: qrcode-generator draws a GIF, so redraw on a canvas and the download is a real PNG.
    var qr = qrcode(0, "M"); qr.addData(link); qr.make();
    var cell = 8, m = 4, n = qr.getModuleCount(), size = (n + 2 * m) * cell;
    var c = document.createElement("canvas"); c.width = c.height = size;
    var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, size, size); g.fillStyle = "#000";
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + m) * cell, (y + m) * cell, cell, cell);
    var png = c.toDataURL("image/png");
    var img = $("ta-qr"); img.src = png; img.alt = "QR code that opens " + link;
    var dl = $("ta-png"); dl.href = png; dl.download = "nomadswipe-" + agentSlug(city, $("ta-tag").value) + "-qr.png";
    var places = (data && data[city]) || [], ol = $("ta-places"); ol.textContent = "";
    places.forEach(function (p) { var li = document.createElement("li"); li.textContent = p; ol.appendChild(li); });
    $("ta-places-h").hidden = ol.hidden = !places.length;
    // B1bbc09: four copies of one A6 card; "Print the card" prints the first, "Print 4 cards" all of them on A4.
    var sheet = $("ta-sheet"); sheet.textContent = "";
    for (var i = 0; i < 4; i++) sheet.appendChild(printCard(city, $("ta-tag").value.trim(), link, qr));
    $("ta-out").hidden = false;
  });
  function printCard(city, tag, link, qr) {
    var card = document.createElement("div"); card.className = city.length > 40 ? "ta-card ta-long" : "ta-card";
    function add(name, cls, text) { var e = document.createElement(name); e.className = cls; e.textContent = text; card.appendChild(e); return e; }
    if (tag) add("p", "ta-tag", tag);
    add("h3", "", city);
    add("p", "ta-scan", deck(city) ? "Scan to swipe the " + city + " deck" : "Scan to get the app, then pick " + city);
    add("div", "ta-code", "").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 16, alt: "QR code that opens " + link });
    add("p", "", "Free in the NomadSwipe app, on Android and iPhone");
    add("p", "ta-url", link.replace("https://", "").split("?")[0]);
    return card;
  }
  // The page size is set per button, as on for-hosts.html: @page has no per-element form in every browser. In mm because Chrome has no A6 keyword.
  function printer(button, four) {
    $(button).addEventListener("click", function () {
      document.body.classList.add("ta-p"); document.body.classList.toggle("ta-4", four);
      $("ta-page").textContent = "@page{size:" + (four ? "A4" : "105mm 148mm") + ";margin:0}";
      window.print();
    });
  }
  // Without this, a later Ctrl+P would still print the cards. On touch screens at the next touch: a phone may send afterprint while its print sheet is still open.
  window.addEventListener(window.matchMedia("(pointer:coarse)").matches ? "pointerdown" : "afterprint", function () {
    document.body.classList.remove("ta-p", "ta-4"); $("ta-page").textContent = "";
  });
  printer("ta-print", false);
  printer("ta-print4", true);
  $("ta-copy").addEventListener("click", function () {
    var btn = this, v = $("ta-link").value;
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(
      function () { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy"; }, 1500); },
      function () { $("ta-link").select(); });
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
