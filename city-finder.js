// City finder: type a city, open its guide. Pure matcher (tests/city-finder.test.js) + form wiring. No dependency.
(function (root) {
  var ALIAS = { nyc: "New York City", "new york": "New York City", ny: "New York City", vegas: "Las Vegas", bsas: "Buenos Aires", cdmx: "Mexico City", nz: "New Zealand", la: "Los Angeles",
    lisboa: "Lisbon", lisbonne: "Lisbon", lissabon: "Lisbon", roma: "Rome", rom: "Rome", atenas: "Athens", athen: "Athens", barcelone: "Barcelona", budapeste: "Budapest",
    "ciudad de mexico": "Mexico City", "cidade do mexico": "Mexico City", "nueva york": "New York City", "nova york": "New York City", "nova iorque": "New York City", espana: "Spain", espanha: "Spain" };
  // "lisbon portugal" is Lisbon; "athens georgia" is not Athens, so only the city's own country may follow its name.
  var HOME = { lisbon: "portugal", rome: "italy|italia", athens: "greece", barcelona: "spain|espana", budapest: "hungary", "buenos aires": "argentina", chicago: "usa", "las vegas": "usa",
    "new york city": "usa", "mexico city": "mexico", amsterdam: "netherlands", "abu dhabi": "uae" };
  function norm(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }

  // cities: [{name, url}]. Returns {city} for one answer, {options} for several, {} for none.
  function find(q, cities) {
    var n = norm(q);
    if (!n) return {};
    var want = ALIAS[n] ? norm(ALIAS[n]) : n, i, hit = [];
    for (i = 0; i < cities.length; i++) if (norm(cities[i].name) === want) return { city: cities[i] };
    for (i = 0; i < cities.length; i++) if (norm(cities[i].name).indexOf(want) === 0) hit.push(cities[i]);
    if (!hit.length) for (i = 0; i < cities.length; i++) if (norm(cities[i].name).indexOf(want) > -1) hit.push(cities[i]);
    var two = !hit.length && n.match(/^(.+) (\S+)$/), name = two && norm(ALIAS[two[1]] || two[1]);
    if (two && Object.hasOwn(HOME, name) && HOME[name].split("|").indexOf(two[2]) > -1) return find(name, cities);
    return hit.length === 1 ? { city: hit[0] } : hit.length ? { options: hit } : {};
  }

  // The web diary starts a trip from a lower-case city slug. "Tokyo, Japan" counts as Tokyo; a name the slug would mangle (東京, Tromsø) gets none.
  function citySlug(typed) {
    var name = String(typed).split(",")[0].normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return /[^\x00-\x7f\u2018\u2019]/.test(name) ? "" : norm(name).replace(/ /g, "-").slice(0, 64);
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { find: find, norm: norm, citySlug: citySlug };
  if (!root.document) return;

  function init(f) {
    var q = f.querySelector("input"), note = f.querySelector(".cf-n"), page = f.getAttribute("data-page");
    var cities = [].map.call(f.querySelectorAll("option"), function (o) { return { name: o.value, url: o.getAttribute("data-u") }; });
    function log(method, c) { try { root.gtag && root.gtag("event", "handoff_click", { method: method, page_slug: page, city: c, transport_type: "beacon" }); } catch (e) {} }
    function go(method) {
      var r = find(q.value.split(",")[0], cities);
      if (r.city) { log(method, r.city.name); root.location.href = r.city.url; return; }
      note.hidden = false;
      f.classList.add("cf-said"); // on a phone the line takes the place of "All guides": the first screen has no spare row
      note.textContent = r.options ? "Did you mean " + r.options.slice(0, 4).map(function (o) { return o.name; }).join(", ") + "?" : "No guide for that yet. ";
      if (r.options) return;
      var slug = citySlug(q.value), a = root.document.createElement("a");
      a.href = "/travel-diary" + (slug ? "?city=" + slug : "");
      a.textContent = "Plan " + (slug ? q.value.split(",")[0].trim().slice(0, 40) : "a trip") + " in your browser";
      a.addEventListener("click", function () { log("city-finder-plan", "other"); }); // typed text stays out of analytics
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
