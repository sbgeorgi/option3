// City finder: type a city, open its guide. Pure matcher (tests/city-finder.test.js) + form wiring. No dependency.
(function (root) {
  var ALIAS = { nyc: "New York City", "new york": "New York City", ny: "New York City", vegas: "Las Vegas", bsas: "Buenos Aires", cdmx: "Mexico City", nz: "New Zealand" };
  function norm(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }

  // cities: [{name, url}]. Returns {city} for one answer, {options} for several, {} for none.
  function find(q, cities) {
    var n = norm(q);
    if (!n) return {};
    var want = ALIAS[n] ? norm(ALIAS[n]) : n, i, hit = [];
    for (i = 0; i < cities.length; i++) if (norm(cities[i].name) === want) return { city: cities[i] };
    for (i = 0; i < cities.length; i++) if (norm(cities[i].name).indexOf(want) === 0) hit.push(cities[i]);
    if (!hit.length) for (i = 0; i < cities.length; i++) if (norm(cities[i].name).indexOf(want) > -1) hit.push(cities[i]);
    return hit.length === 1 ? { city: hit[0] } : hit.length ? { options: hit } : {};
  }

  // The web diary takes a lower-case slug and starts a trip on that city; a name it cannot look up opens its empty start page.
  function planUrl(city) { var s = norm(city).replace(/ /g, "-").slice(0, 64); return "/travel-diary" + (s ? "?city=" + s : ""); }

  if (typeof module !== "undefined" && module.exports) module.exports = { find: find, norm: norm, planUrl: planUrl };
  if (!root.document) return;

  function init(f) {
    var q = f.querySelector("input"), note = f.querySelector(".cf-n"), page = f.getAttribute("data-page");
    var cities = [].map.call(f.querySelectorAll("option"), function (o) { return { name: o.value, url: o.getAttribute("data-u") }; });
    function log(method, c) { try { root.gtag && root.gtag("event", "handoff_click", { method: method, page_slug: page, city: c, transport_type: "beacon" }); } catch (e) {} }
    function go(method) {
      var r = find(q.value, cities);
      if (r.city) { log(method, r.city.name); root.location.href = r.city.url; return; }
      note.hidden = false;
      f.classList.add("cf-said"); // on a phone the line takes the place of "All guides": the first screen has no spare row
      note.textContent = r.options ? "Did you mean " + r.options.slice(0, 4).map(function (o) { return o.name; }).join(", ") + "?" : "No guide for that yet. ";
      if (r.options) return;
      var typed = q.value.trim().slice(0, 60), a = root.document.createElement("a");
      a.href = planUrl(typed);
      a.textContent = "Plan " + typed + " in your browser";
      a.addEventListener("click", function () { log("city-finder-plan", typed); });
      note.appendChild(a);
    }
    f.addEventListener("submit", function (e) { e.preventDefault(); if (q.value.trim()) go("city-finder-submit"); });
    // a datalist click fires input with no inputType (or insertReplacementText) and a value equal to an option
    q.addEventListener("input", function (e) {
      if (e.inputType && e.inputType !== "insertReplacementText") return;
      for (var i = 0; i < cities.length; i++) if (cities[i].name === q.value) { go("city-finder-pick"); return; }
    });
  }
  [].forEach.call(root.document.querySelectorAll("[data-city-finder]"), init);
})(typeof window !== "undefined" ? window : this);
