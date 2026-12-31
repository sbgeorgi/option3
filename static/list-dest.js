// Points the page's Play/app links at the deck city a pasted or imported list names most: /go/...?d=<slug> puts nsdest=<slug> in the
// Play install referrer, and the app opens its first deck on that city. shortcut: the cities of data/place-status-*.json; add a city when the deck grows.
(function (root) {
  var CITIES = { "athens": "athens", "barcelona": "barcelona", "buenos aires": "buenos-aires", "chiang mai": "chiang-mai", "chicago": "chicago", "lisbon": "lisbon",
    "mexico city": "mexico-city", "new york city": "new-york-city", "new york": "new-york-city", "nyc": "new-york-city", "porto": "porto", "tucson": "tucson",
    "bangkok": "bangkok", "kyoto": "kyoto", "london": "london", "madrid": "madrid", "munich": "munich", "paris": "paris", "rome": "rome", "san francisco": "san-francisco", "tokyo": "tokyo" };
  var norm = function (s) { return " " + String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() + " "; };
  // City slug named most often in the text (ties: first listed); "" when none.
  function destFor(text) {
    var t = norm(text), best = "", n = 0, count = {};
    Object.keys(CITIES).forEach(function (c) {
      var k = CITIES[c], at = 0, hits = 0, i;
      while ((i = t.indexOf(" " + c + " ", at)) > -1) { hits++; at = i + c.length; }
      count[k] = (count[k] || 0) + hits;
    });
    Object.keys(count).forEach(function (k) { if (count[k] > n) { n = count[k]; best = k; } });
    return best;
  }
  // Rewrites every /go/play|app link (drops an old ?d=); no city leaves them plain.
  function tag(text, doc) {
    var d = destFor(text);
    Array.prototype.forEach.call((doc || document).querySelectorAll('a[href^="/go/play/"],a[href^="/go/app/"]'), function (a) {
      var h = a.getAttribute("href").split("?")[0];
      a.setAttribute("href", d ? h + "?d=" + d : h);
    });
    return d;
  }
  var api = { destFor: destFor, tag: tag };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.nsListDest = api;
})(this);
