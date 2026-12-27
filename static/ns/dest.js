/* NSDest: puts the city a visitor picked into the Play install referrer as nsdest=<slug>, so the app opens that city's deck after install
   (app: lib/tripShareLinks.ts parseInstallDest; it finds the city whose folded name equals the slug with dashes as spaces).
   NSDest.slug("Kraków") -> "krakow"; "" when the app has no city of that name (checked 2026-12-14 and 12-24 against global_destinations).
   NSDest.href(url, name)  Play url with nsdest added, or /go/ url with ?d= (go.js turns it into nsdest); url unchanged when the city is not known.
   NSDest.deck(name)       the city's slug when /discover?city= has a deck for it (the list on for-hostels.html), else ""
   NSDest.apply(name, sel) rewrites every Play or /go/play|app link (or those matching sel) for that city; name unknown or empty restores the original links. */
(function () {
  "use strict";
  var KNOWN = ("lisbon new-york-city london sydney buenos-aires san-francisco athens porto barcelona chicago mexico-city tucson vienna paris rome berlin prague " +
    "budapest krakow istanbul bangkok chiang-mai bali kuala-lumpur singapore tokyo seoul rio-de-janeiro cape-town madrid warsaw amsterdam brussels dublin " +
    "copenhagen stockholm oslo helsinki zagreb hanoi manila beijing auckland bogota lima toronto cairo dubai tel-aviv jakarta " +
    "tbilisi delhi marrakesh ho-chi-minh-city medellin sao-paulo los-angeles cancun cartagena cusco santiago florianopolis").split(" "); // not miami or valencia: the app has no Miami, and its first Valencia is Venezuela's
  var DECKS = "amsterdam athens barcelona budapest lisbon mexico-city porto rome".split(" ");
  // site names (deck photos, jet lag, Spanish converter) -> the app's city names
  var ALIAS = { "new-york": "new-york-city", "nueva-york": "new-york-city", marrakech: "marrakesh", "bali-denpasar": "bali", "ciudad-de-mexico": "mexico-city",
    "santiago-de-chile": "santiago", lisboa: "lisbon", roma: "rome", londres: "london", tokio: "tokyo",
    "nova-york": "new-york-city", "nova-iorque": "new-york-city", "cidade-do-mexico": "mexico-city", madri: "madrid", berlim: "berlin", atenas: "athens", praga: "prague", toquio: "tokyo", istambul: "istanbul", estambul: "istanbul" };

  function slug(name) {
    var s = String(name || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    s = ALIAS[s] || s;
    return KNOWN.indexOf(s) >= 0 ? s : "";
  }

  function deck(name) { var s = slug(name); return DECKS.indexOf(s) >= 0 ? s : ""; }

  function href(url, name) {
    var s = slug(name);
    if (!s) return url;
    if (url.indexOf("/go/") === 0) return url + (url.indexOf("?") < 0 ? "?" : "&") + "d=" + s;
    return /[?&]referrer=[^&]*$/.test(url) ? url + "%26nsdest%3D" + (s === "bali" ? "denpasar" : s) : url; // referrer is the last parameter on every site Play link; the app's only "Bali" is a town in Cameroon (go.js APP_CITY does the same for /go/ links)
  }

  function apply(name, sel) {
    [].forEach.call(document.querySelectorAll(sel || 'a[href^="/go/play/"],a[href^="/go/app/"],a[href*="play.google.com"]'), function (a) {
      if (!a.dataset.h0) a.dataset.h0 = a.getAttribute("href");
      a.setAttribute("href", href(a.dataset.h0, name));
    });
  }

  var api = { slug: slug, href: href, deck: deck, apply: apply };
  if (typeof window !== "undefined") window.NSDest = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
