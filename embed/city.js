// NomadSwipe five-place city card (Bda3938). Runs inside /embed/city.html?city=<slug>; data: /data/host-card-places.json (12 most-reviewed sights and places to eat and drink per city, top 5 shown).
(function (root) {
  "use strict";
  var PLAY = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad";
  function slugify(s) {
    return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function findCity(cities, slug) {
    var want = slugify(slug);
    return Object.keys(cities).filter(function (c) { return slugify(c) === want; })[0] || null;
  }
  // src: traffic source for the links (trip-card, ...); anything unexpected falls back to "embed".
  function cleanSrc(src) { return /^[a-z0-9-]{1,24}$/.test(src || "") ? src : "embed"; }
  function playUrl(slug, src) {
    var utm = "utm_source=" + cleanSrc(src) + "&utm_medium=referral&utm_content=embed-" + slug;
    return PLAY + "&" + utm + "&referrer=" + encodeURIComponent(utm + "&nsdest=" + (slug === "bali" ? "denpasar" : slug)); // nsdest: the app opens this city after install; its only "Bali" is in Cameroon (go.js APP_CITY)
  }
  // Pure: card HTML for one city. Unknown city (name == null) gets a plain pointer to the site.
  function cardHtml(slug, name, places, src) {
    var credit = '<p class="credit">Places from <a href="https://nomadswipe.com/?utm_source=' + cleanSrc(src) + '&amp;utm_content=embed-' + esc(slug) +
      '" target="_blank" rel="noopener">NomadSwipe</a>, the travel planner for nomads</p>';
    if (!name) return '<h1>NomadSwipe city card</h1><p>That city is not in the card list yet.</p>' + credit;
    var items = places.slice(0, 5).map(function (p, i) { return '<li><span>' + (i + 1) + '</span><a href="https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent(p + ", " + name) +
        '" target="_blank" rel="noopener">' + esc(p) + "</a></li>"; }).join("");
    return "<h1>Top 5 places in " + esc(name) + "</h1><ol>" + items + "</ol>" +
      '<a class="get" href="' + esc(playUrl(slug, src)) + '" target="_blank" rel="noopener nofollow">Get the app</a>' + credit;
  }
  function forDevice(box, slug, src) { // iPhone readers get the App Store, computers the QR page through the counted link (netlify/edge-functions/go.js); Android and Chromebooks keep the Play link
    var get = box.querySelector(".get"), ua = root.navigator.userAgent;
    if (!get) return;
    if (/iPhone|iPad|iPod/.test(ua)) get.href = "https://apps.apple.com/app/id6825559595";
    else if (!/Android|CrOS/i.test(ua)) get.href = "/go/app/embed/" + slug + "?d=" + slug + "&utm_source=" + cleanSrc(src) + "&utm_medium=referral&utm_content=embed-" + slug;
  }
  var api = { slugify: slugify, findCity: findCity, playUrl: playUrl, cardHtml: cardHtml, forDevice: forDevice };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  var box = root.document.getElementById("card");
  // /trip-card/ loads this file for the helpers only
  if (!box) { root.CityCard = api; return; }
  var query = new URLSearchParams(root.location.search), slug = slugify(query.get("city"));
  root.fetch("/data/host-card-places.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
    var name = findCity(d.cities, slug);
    box.innerHTML = cardHtml(slug, name, name ? d.cities[name] : [], query.get("src"));
    forDevice(box, slug, query.get("src"));
  }, function () { box.textContent = "The card did not load. Reload to try again."; });
})(typeof window !== "undefined" ? window : globalThis);
