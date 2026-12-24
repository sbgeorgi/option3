// Host guest card (Bfa1753): city + place name -> printable A5 card with 12 deck places and an install QR. Runs in the browser only.
(function () {
  "use strict";
  var BASE = "https://nomadswipe.com/go/app/host/";
  // Matches go.js SLUG /^[a-z0-9-]{1,80}$/: anything else falls back to an uncounted Play link.
  function slugify(s) {
    return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function hostSlug(city, name) {
    return [slugify(city), slugify(name)].filter(Boolean).join("-").slice(0, 80).replace(/-+$/, "");
  }
  // The deck city as the app spells it (Lisboa -> lisbon); "" for a town it does not know or would mix up (Valencia), so the link stays plain.
  var deck = typeof module !== "undefined" ? require("./static/ns/dest.js").slug : function (c) { return window.NSDest ? window.NSDest.slug(c) : ""; };
  // ?d=<city slug>: go.js puts it in the Play referrer as nsdest=, so the app opens the card's city after install.
  function hostLink(city, name) {
    var d = deck(city);
    return BASE + hostSlug(city, name) + (d && "?d=" + d);
  }
  if (typeof module !== "undefined") { module.exports = { slugify: slugify, hostSlug: hostSlug, hostLink: hostLink, BASE: BASE }; return; }

  var $ = function (id) { return document.getElementById(id); };
  var data = null;
  function load() {
    if (data) return Promise.resolve(data);
    return fetch("/data/host-card-places.json").then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { data = d.cities; return data; });
  }
  load().then(function (cities) {
    var sel = $("hc-city");
    Object.keys(cities).forEach(function (c) { var o = document.createElement("option"); o.value = o.textContent = c; sel.appendChild(o); });
    var other = document.createElement("option"); other.value = ""; other.textContent = "My city is not listed"; sel.appendChild(other);
    sel.disabled = false; $("hc-go").disabled = false;
  }, function () { $("hc-err").textContent = "The city list did not load. Reload the page to try again."; });

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  $("hc-city").addEventListener("change", function () { $("hc-other").hidden = this.value !== ""; });
  $("hc-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var city = $("hc-city").value || $("hc-other-city").value.trim();
    var name = $("hc-name").value.trim();
    if (!slugify(city)) { $("hc-err").textContent = "Pick your city, or type it with at least one letter."; return; }
    $("hc-err").textContent = "";
    var places = data[city] || [];
    var link = hostLink(city, name);
    var card = $("hc-card"); card.textContent = "";
    card.appendChild(el("p", "hc-kicker", name ? "Welcome to " + name : "Welcome"));
    card.appendChild(el("h3", "", "12 places to try in " + city));
    if (places.length) {
      var ol = el("ol", "hc-list"); places.forEach(function (p) { ol.appendChild(el("li", "", p)); }); card.appendChild(ol);
      card.appendChild(el("p", "hc-tips", "My own favourites: ______________________________"));
    } else card.appendChild(el("p", "hc-lead", "Swipe real places in " + city + ", keep the ones you like and see them on one map."));
    var qr = qrcode(0, "M"); qr.addData(link); qr.make();
    var foot = el("div", "hc-foot"), box = el("div", "hc-qr"); box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 16, alt: "QR code that opens " + link });
    foot.appendChild(box);
    var t = el("div", "hc-scan"); t.appendChild(el("strong", "", "Scan to swipe the " + city + " deck"));
    t.appendChild(el("span", "", "Free in the NomadSwipe app, on Android and iPhone")); t.appendChild(el("span", "hc-url", link.replace("https://", "")));
    foot.appendChild(t); card.appendChild(foot);
    $("hc-out").hidden = false;
  });
  $("hc-print").addEventListener("click", function () { window.print(); });
})();
