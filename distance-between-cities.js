// Straight-line (great-circle) distance between two city centres. Not road distance.
// shortcut: coordinates are approximate city centres (a few km off), no network calls; upgrade if routes are ever needed.
var EARTH_RADIUS_KM = 6371.0088;
var KM_TO_MI = 0.621371;

function haversineKm(a, b) {
  var rad = Math.PI / 180;
  var dLat = (b.lat - a.lat) * rad;
  var dLon = (b.lon - a.lon) * rad;
  var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

// NomadSwipe deck cities: [name, country, lat, lon]
var DECK = [
  ["Lisbon", "Portugal", 38.7223, -9.1393],
  ["New York", "USA", 40.7128, -74.006],
  ["London", "UK", 51.5074, -0.1278],
  ["Sydney", "Australia", -33.8688, 151.2093],
  ["Buenos Aires", "Argentina", -34.6037, -58.3816],
  ["San Francisco", "USA", 37.7749, -122.4194],
  ["Athens", "Greece", 37.9838, 23.7275],
  ["Porto", "Portugal", 41.1579, -8.6291]
];

// Guide pages that exist for deck cities (site paths)
var PAGES = {
  "Lisbon": "alternatives/lisbon-2-day-itinerary.html",
  "New York": "alternatives/5-days-in-nyc-itinerary.html",
  "Athens": "alternatives/athens-two-day-itinerary.html",
  "Buenos Aires": "alternatives/buenos-aires-2-day-itinerary.html"
};

// Fixed world list: [name, country, lat, lon]
var WORLD = [
  ["Amsterdam", "Netherlands", 52.3676, 4.9041],
  ["Barcelona", "Spain", 41.3874, 2.1686],
  ["Bali (Denpasar)", "Indonesia", -8.6705, 115.2126],
  ["Bangkok", "Thailand", 13.7563, 100.5018],
  ["Beijing", "China", 39.9042, 116.4074],
  ["Berlin", "Germany", 52.52, 13.405],
  ["Bogota", "Colombia", 4.711, -74.0721],
  ["Budapest", "Hungary", 47.4979, 19.0402],
  ["Cairo", "Egypt", 30.0444, 31.2357],
  ["Cape Town", "South Africa", -33.9249, 18.4241],
  ["Cartagena", "Colombia", 10.391, -75.4794],
  ["Chicago", "USA", 41.8781, -87.6298],
  ["Copenhagen", "Denmark", 55.6761, 12.5683],
  ["Dubai", "UAE", 25.2048, 55.2708],
  ["Dubrovnik", "Croatia", 42.6507, 18.0944],
  ["Dublin", "Ireland", 53.3498, -6.2603],
  ["Edinburgh", "UK", 55.9533, -3.1883],
  ["Florence", "Italy", 43.7696, 11.2558],
  ["Hanoi", "Vietnam", 21.0278, 105.8342],
  ["Havana", "Cuba", 23.1136, -82.3666],
  ["Helsinki", "Finland", 60.1699, 24.9384],
  ["Hong Kong", "China", 22.3193, 114.1694],
  ["Istanbul", "Turkey", 41.0082, 28.9784],
  ["Jakarta", "Indonesia", -6.2088, 106.8456],
  ["Johannesburg", "South Africa", -26.2041, 28.0473],
  ["Kathmandu", "Nepal", 27.7172, 85.324],
  ["Kyoto", "Japan", 35.0116, 135.7681],
  ["Lima", "Peru", -12.0464, -77.0428],
  ["Los Angeles", "USA", 34.0522, -118.2437],
  ["Madrid", "Spain", 40.4168, -3.7038],
  ["Marrakech", "Morocco", 31.6295, -7.9811],
  ["Medellin", "Colombia", 6.2442, -75.5812],
  ["Melbourne", "Australia", -37.8136, 144.9631],
  ["Mexico City", "Mexico", 19.4326, -99.1332],
  ["Miami", "USA", 25.7617, -80.1918],
  ["Milan", "Italy", 45.4642, 9.19],
  ["Montreal", "Canada", 45.5017, -73.5673],
  ["Moscow", "Russia", 55.7558, 37.6173],
  ["Mumbai", "India", 19.076, 72.8777],
  ["Munich", "Germany", 48.1351, 11.582],
  ["Nairobi", "Kenya", -1.2921, 36.8219],
  ["Oslo", "Norway", 59.9139, 10.7522],
  ["Paris", "France", 48.8566, 2.3522],
  ["Prague", "Czechia", 50.0755, 14.4378],
  ["Quito", "Ecuador", -0.1807, -78.4678],
  ["Reykjavik", "Iceland", 64.1466, -21.9426],
  ["Rio de Janeiro", "Brazil", -22.9068, -43.1729],
  ["Rome", "Italy", 41.9028, 12.4964],
  ["San Diego", "USA", 32.7157, -117.1611],
  ["Santiago", "Chile", -33.4489, -70.6693],
  ["Seoul", "South Korea", 37.5665, 126.978],
  ["Shanghai", "China", 31.2304, 121.4737],
  ["Singapore", "Singapore", 1.3521, 103.8198],
  ["Split", "Croatia", 43.5081, 16.4402],
  ["Stockholm", "Sweden", 59.3293, 18.0686],
  ["Tallinn", "Estonia", 59.437, 24.7536],
  ["Tokyo", "Japan", 35.6762, 139.6503],
  ["Toronto", "Canada", 43.6532, -79.3832],
  ["Valencia", "Spain", 39.4699, -0.3763],
  ["Vancouver", "Canada", 49.2827, -123.1207],
  ["Vienna", "Austria", 48.2082, 16.3738],
  ["Warsaw", "Poland", 52.2297, 21.0122],
  ["Washington DC", "USA", 38.9072, -77.0369],
  ["Zurich", "Switzerland", 47.3769, 8.5417]
];

var CITIES = DECK.map(function (c) {
  return { name: c[0], country: c[1], lat: c[2], lon: c[3], deck: true };
}).concat(WORLD.map(function (c) {
  return { name: c[0], country: c[1], lat: c[2], lon: c[3], deck: false };
}));

function describe(a, b) {
  var km = haversineKm(a, b);
  return { km: km, mi: km * KM_TO_MI };
}

function fmt(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function init() {
  var from = document.getElementById("from");
  var to = document.getElementById("to");
  var out = document.getElementById("result");

  [from, to].forEach(function (sel) {
    var deckGroup = document.createElement("optgroup");
    var worldGroup = document.createElement("optgroup");
    deckGroup.label = "NomadSwipe deck cities";
    worldGroup.label = "World cities";
    CITIES.forEach(function (c) {
      var o = document.createElement("option");
      o.value = c.name;
      o.textContent = c.name + ", " + c.country;
      (c.deck ? deckGroup : worldGroup).appendChild(o);
    });
    sel.appendChild(deckGroup);
    sel.appendChild(worldGroup);
  });
  from.value = "Lisbon";
  to.value = "New York";

  function show() {
    var a = CITIES.filter(function (c) { return c.name === from.value; })[0];
    var b = CITIES.filter(function (c) { return c.name === to.value; })[0];
    out.textContent = "";
    var p = document.createElement("p");
    window.NSDest && NSDest.apply(to.unpicked || a === b ? "" : b.name); // ?d= on the store links for a picked destination
    if (a === b) {
      p.textContent = "Pick two different cities."; p.className = "hint"; p.setAttribute("data-no-result", "");
      out.appendChild(p);
      if (window.NSResultQR) NSResultQR(null);
      return;
    }
    var d = describe(a, b);
    p.className = "ok";
    p.textContent = fmt(d.km) + " km (" + fmt(d.mi) + " mi) straight line from " + a.name + " to " + b.name + ".";
    out.appendChild(p);
    var note = document.createElement("p");
    note.className = "meta";
    note.textContent = "Straight line, not road distance. Roads and routes between the two cities are usually longer.";
    out.appendChild(note);
    if (window.NSResultQR) NSResultQR(window.FormURL ? FormURL.url({ from: from, to: to }) : location.href);
    [a, b].forEach(function (c) {
      if (!PAGES[c.name]) return;
      var g = document.createElement("p");
      var link = document.createElement("a");
      link.href = PAGES[c.name];
      link.textContent = c.name + " guide";
      g.appendChild(link);
      out.appendChild(g);
    });
  }

  // The default destination is not a pick: no app link, and FormURL leaves it out of the address.
  to.unpicked = true;
  to.addEventListener("change", function () { to.unpicked = false; });
  from.addEventListener("change", show);
  to.addEventListener("change", show);
  if (window.FormURL) {
    var f = { from: from, to: to };
    FormURL.restore(f);
    var asked = new URLSearchParams(location.search).get("to");
    if (asked && asked === to.value) to.unpicked = false; // a shared link names it
    FormURL.keep(f);
  }
  show();
}

if (typeof module !== "undefined") {
  module.exports = { haversineKm: haversineKm, describe: describe, fmt: fmt, CITIES: CITIES, PAGES: PAGES };
}
if (typeof document !== "undefined" && document.getElementById("from")) {
  init();
}
