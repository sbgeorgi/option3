// Layover planner: leave-the-airport-by and be-back-by times, and the city-deck places that fit in between.
// Data: data/layover.json (airport-to-centre minutes, 12 deck places per city with coordinates); country essentials: data/country-basics.json.
(function () {
  "use strict";

  function km(a, b) { // straight line, haversine
    var r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371 * 2 * Math.asin(Math.sqrt(h));
  }

  // hours between landing and next boarding; clearMin = minutes from landing to leaving the airport (immigration, bags, exit).
  // Timeline in minutes after landing: leave airport = clearMin; in the centre = clearMin + T; leave centre = L - buffer - T; back at the airport = L - buffer.
  // landing ("HH:MM", optional): museums, activities and food count only when the visit fits between 08:00 and 23:00.
  function plan(d, city, hours, clearMin, landing) {
    var c = d.cities[city], L = Math.round(hours * 60), T = c.minutes;
    var out = { layover: L, travel: T, leaveAirport: clearMin, inCentre: clearMin + T, backAtAirport: L - d.buffer_min };
    out.leaveCentre = out.backAtAirport - T;
    out.window = out.leaveCentre - out.inCentre;
    out.ok = out.window >= d.min_window_min;
    out.places = [];
    var at = landing ? landing.slice(0, 2) * 60 + +landing.slice(3, 5) : null;
    function open(p, hop) {
      if (at == null || p[3] === "landmark" || p[3] === "park") return true;
      for (var day = 0; day <= 3 * 1440; day += 1440) if (Math.max(at + out.inCentre + hop, day + 480) + p[4] <= Math.min(at + out.leaveCentre - hop, day + 1380)) return true;
      return false;
    }
    if (out.ok) {
      c.places.forEach(function (p) {
        var dist = km([c.lat, c.lon], [p[1], p[2]]), hop = Math.max(d.min_hop_min, Math.ceil(dist * d.hop_min_per_km));
        if (2 * hop + p[4] <= out.window && open(p, hop)) out.places.push({ name: p[0], kind: p[3], visit: p[4], km: dist, hop: hop });
      });
      out.places.sort(function (x, y) { return x.km - y.km; });
    }
    return out;
  }

  function dur(m) { var h = Math.floor(m / 60), r = m % 60; return h ? h + " h " + (r < 10 ? "0" : "") + r + " min" : r + " min"; }

  // landing "HH:MM" plus m minutes -> "HH:MM" (+N day)
  function clock(landing, m) {
    var t = parseInt(landing.slice(0, 2), 10) * 60 + parseInt(landing.slice(3, 5), 10) + m, days = Math.floor(t / 1440), x = ((t % 1440) + 1440) % 1440;
    var s = ("0" + Math.floor(x / 60)).slice(-2) + ":" + ("0" + (x % 60)).slice(-2);
    return days > 0 ? s + " (+" + days + " day)" : s;
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { km: km, plan: plan, dur: dur, clock: clock };

  if (typeof document === "undefined") return;
  document.addEventListener("DOMContentLoaded", function () {
    var $ = function (id) { return document.getElementById(id); };
    var sel = $("city"), hrs = $("hours"), clr = $("clear"), land = $("landing"), res = $("result");
    var data = null, basics = null;
    var PLAY = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&utm_source=nomadswipe.com&utm_medium=inline&utm_campaign=layover&utm_content=layover&referrer=utm_source%3Dnomadswipe.com%26utm_medium%3Dinline%26utm_campaign%3Dlayover%26utm_content%3Dlayover";

    function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
    function when(m) { // minutes after landing, plus the clock time when a landing time is set
      return "landing + " + dur(m) + (land.value ? " (" + clock(land.value, m) + ")" : "");
    }

    function shareLine(t) { var b = $("share"); if (b && b.setAttribute) b.setAttribute("data-share-line", t); }

    function render() {
      if (!data) return;
      var hours = parseFloat(hrs.value), city = sel.value, c = data.cities[city];
      window.NSDest && NSDest.apply(city); // the picked city rides in the Play referrer (nsdest)
      res.replaceChildren();
      shareLine(""); // no stale line after a bad entry
      if (window.NSResultQR) NSResultQR(null);
      if (!(hours >= 1 && hours <= 48)) { res.appendChild(el("p", "Enter a layover between 1 and 48 hours.", "err")).setAttribute("data-no-result", ""); return; }
      var r = plan(data, city, hours, parseInt(clr.value, 10), land.value), ul = el("ul", null, "pk-list");
      shareLine(hours + " h layover in " + city + " (" + c.airport + "): " + (r.ok ? dur(r.window) + " in the city" : "not enough time to leave the airport"));
      if (r.ok) [["Leave the airport by", when(r.leaveAirport)],
       ["In the centre (" + c.arrive + ")", when(r.inCentre)],
       ["Leave the centre by", when(r.leaveCentre)],
       ["Be back at " + c.airport + " by", when(r.backAtAirport) + ", 3 h before boarding"]].forEach(function (row) {
        var li = el("li"); li.appendChild(el("strong", row[0] + ": ")); li.appendChild(document.createTextNode(row[1])); ul.appendChild(li);
      });
      if (r.ok) res.appendChild(ul);
      if (window.NSResultQR) NSResultQR(window.FormURL ? FormURL.url({ city: sel, hours: hrs, clear: clr, landing: land }) : location.href);
      if (!r.ok) {
        res.appendChild(el("p", "Not enough time to leave safely. After the 3 h buffer, immigration and two trips of about " + dur(r.travel) + " you would have " + dur(Math.max(0, r.window)) + " in the city, and we only suggest leaving with at least " + dur(data.min_window_min) + ". Stay airside.", "err"));
      } else {
        res.appendChild(el("p", "Time in the city: " + dur(r.window) + ".", "ok"));
        res.appendChild(el("h3", "Deck places that fit (" + r.places.length + " of " + c.places.length + "), nearest first"));
        if (r.places.length) {
          var ol = el("ol");
          r.places.forEach(function (p) {
            ol.appendChild(el("li", p.name + " (" + p.kind + "): " + p.km.toFixed(1) + " km from the centre, about " + p.hop + " min each way, plan " + p.visit + " min there."));
          });
          res.appendChild(ol);
          var ios = /iPhone|iPad|iPod/.test(navigator.userAgent); // iPhone readers get the App Store
          var a = document.createElement("a"); a.href = ios ? "/go/ios/inline/layover" : window.NSDest ? NSDest.href(PLAY, city) : PLAY; a.rel = "noopener";
          var img = document.createElement("img"); img.src = ios ? "/static/ns/app-store-badge.svg" : "/static/ns/play-badge.png"; img.width = ios ? 168 : 188; img.height = 56; img.alt = "Keep these places in NomadSwipe: get it on " + (ios ? "the App Store" : "Google Play");
          a.appendChild(img);
          var p = el("p"); p.appendChild(el("strong", "Keep these places on your phone. ")); p.appendChild(a); res.appendChild(p);
        } else res.appendChild(el("p", "None of the city's twelve deck places fit this window" + (land.value ? " between 08:00 and 23:00" : "") + " once the trips there and back are counted. Stay airside."));
      }
      res.appendChild(el("h3", "Immigration"));
      var imm = el("p", "Leaving the airport means passing passport control for " + (basics ? basics[0] : c.country) + ", even for a few hours, so the plan above counts " + dur(r.leaveAirport) + " for it and your bags. Entry rules depend on your passport; a visa or an entry authorisation may be needed. Check the official government page and your airline before you book. ");
      [["passport-validity.html", "Passport validity checker"], ["schengen-calculator.html", "Schengen calculator"], ["country-card.html", "Country card"]].forEach(function (l, i) {
        var a = document.createElement("a"); a.href = l[0]; a.textContent = l[1]; if (i) imm.appendChild(document.createTextNode(" · ")); imm.appendChild(a);
      });
      res.appendChild(imm);
      if (basics) {
        var dl = el("dl"); [["Currency", basics[6]], ["Emergency number", basics[4]], ["Plug types", basics[1]]].forEach(function (row) { dl.appendChild(el("dt", row[0])); dl.appendChild(el("dd", row[1])); });
        res.appendChild(dl);
      }
    }

    function pick() { // country essentials for the chosen city, from the country card data
      basics = null; render();
      if (!data) return;
      fetch("/data/country-basics.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (j) { basics = j.countries[data.cities[sel.value].country] || null; render(); }).catch(function () { /* essentials are optional */ });
    }

    fetch("/data/layover.json").then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(function (j) {
      data = j;
      Object.keys(j.cities).sort().forEach(function (n) {
        var o = document.createElement("option"); o.value = n; o.textContent = n + " (" + j.cities[n].airport + ")"; sel.appendChild(o);
      });
      sel.value = "Lisbon";
      if (window.FormURL) { var f = { city: sel, hours: hrs, clear: clr, landing: land }; FormURL.restore(f); FormURL.keep(f); }
      pick();
    }).catch(function () { res.innerHTML = "<span data-no-result>The planner data did not load. Reload the page to try again.</span>"; });

    sel.addEventListener("change", pick);
    [hrs, clr, land].forEach(function (e) { e.addEventListener("input", render); });
  });
})();
