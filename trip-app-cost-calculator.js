(function () {
  // Annual list prices in USD, typed from each vendor's pricing page (dates shown on the page). Stippl publishes no signed-out price.
  var APPS = {
    wanderlog: { name: "Wanderlog Pro", year: 39.99 },
    tripit: { name: "TripIt Pro", year: 49 },
    stippl: { name: "Stippl PRO", year: null }
  };

  function cost(trips, days, app, custom) {
    trips = Number(trips); days = Number(days);
    if (!(trips >= 1 && trips <= 52 && Math.floor(trips) === trips)) throw new Error("Enter trips per year as a whole number from 1 to 52.");
    if (!(days >= 1 && days <= 365 && Math.floor(days) === days)) throw new Error("Enter days per trip as a whole number from 1 to 365.");
    var a = APPS[app];
    if (!a) throw new Error("Unknown app.");
    var year = a.year === null ? Number(custom) : a.year;
    if (a.year === null && !(year > 0 && year < 1000)) return { name: a.name, year: null };
    var r = function (x) { return Math.round(x * 100) / 100; };
    return { name: a.name, year: year, perTrip: r(year / trips), perDay: r(year / (trips * days)) };
  }

  function init() {
    var form = document.getElementById("cost-form"), box = document.getElementById("result");
    if (!form || !box) return;
    function render() {
      box.textContent = "";
      var picked = Array.prototype.slice.call(form.querySelectorAll("input[name=app]:checked")).map(function (x) { return x.value; });
      if (!picked.length) { var n = document.createElement("p"); n.textContent = "Pick at least one app."; n.setAttribute("data-no-result", ""); box.append(n); return; }
      try {
        picked.forEach(function (k) {
          var r = cost(form.trips.value, form.days.value, k, form.stippl.value), p = document.createElement("p");
          p.className = "ok";
          if (r.year === null && picked.length === 1) p.setAttribute("data-no-result", ""); // only a price prompt
          p.textContent = r.year === null
            ? r.name + ": no public price. Type the yearly price shown in the app to compare."
            : r.name + ": $" + r.year.toFixed(2) + " a year = $" + r.perTrip.toFixed(2) + " a trip, $" + r.perDay.toFixed(2) + " a travel day. Free tier: $0.";
          box.append(p);
        });
      } catch (e) {
        var p = document.createElement("p"); p.className = "err"; p.textContent = e.message; p.setAttribute("data-no-result", ""); box.append(p);
      }
    }
    form.addEventListener("input", render);
    form.addEventListener("change", render);
    form.addEventListener("submit", function (e) { e.preventDefault(); render(); });
    render();
  }

  if (typeof module !== "undefined") module.exports = { cost: cost, APPS: APPS };
  if (typeof document !== "undefined") init();
})();
