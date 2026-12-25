// How many days in a city: days needed from the count of NomadSwipe deck places per interest. One pure rule for the page, the static lead sentences and the tests.
// Model parameters (planning assumptions, not measured data): places a day per pace, and at most CAP places per interest.
(function () {
  var PACE = { slow: 3, normal: 5, fast: 7 };
  var CAP = 10;
  var SUPPRESS = 5; // the dataset omits counts under 5 (same rule as data/city-places-2026-12.json); an omitted interest plans 0 places
  var DEFAULT_PACE = "normal";
  var DEFAULT_INTERESTS = ["landmarks", "museums", "food"];

  // counts: {interestId: n} with n >= SUPPRESS, absent otherwise. Returns days, places planned, and the take per interest.
  function plan(counts, interests, pace) {
    var perDay = PACE[pace];
    if (!perDay) throw new Error("Pick a pace: slow, normal or fast.");
    if (!interests || !interests.length) throw new Error("Pick at least one interest.");
    var take = interests.map(function (id) {
      var n = counts[id] || 0;
      return { id: id, have: n, take: n >= SUPPRESS ? Math.min(n, CAP) : 0 };
    });
    var places = take.reduce(function (s, t) { return s + t.take; }, 0);
    return { perDay: perDay, places: places, days: Math.max(1, Math.ceil(places / perDay)), take: take };
  }

  // Example split: interleave the interests one place at a time, then cut into days of perDay places. Returns [[{id, n}]] per day.
  function split(res) {
    var left = res.take.map(function (t) { return { id: t.id, n: t.take }; }), seq = [], more = true;
    while (more) {
      more = false;
      left.forEach(function (t) { if (t.n > 0) { seq.push(t.id); t.n--; more = true; } });
    }
    var days = [];
    for (var i = 0; i < seq.length; i += res.perDay) {
      var tally = {}, day = [];
      seq.slice(i, i + res.perDay).forEach(function (id) { tally[id] = (tally[id] || 0) + 1; });
      res.take.forEach(function (t) { if (tally[t.id]) day.push({ id: t.id, n: tally[t.id] }); });
      days.push(day);
    }
    return days;
  }

  function list(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }

  // The answer-first sentence. labels: {id: "museums and galleries"}.
  function lead(city, res, pace, labels) {
    var used = res.take.filter(function (t) { return t.take > 0; }), none = res.take.filter(function (t) { return t.take === 0; });
    var s = "Plan " + res.days + (res.days === 1 ? " day" : " days") + " in " + city + " at a " + pace + " pace (" + res.perDay + " places a day) to cover " +
      res.places + " deck places: up to " + CAP + " each of " + list(used.map(function (t) { return labels[t.id]; })) + ".";
    if (none.length) s += " The deck has fewer than " + SUPPRESS + " " + list(none.map(function (t) { return labels[t.id]; })) + " places in " + city + ", so they add no days.";
    return s;
  }

  function dayLine(day, labels) { return day.map(function (p) { return p.n + " " + labels[p.id]; }).join(", "); }

  var api = { PACE: PACE, CAP: CAP, SUPPRESS: SUPPRESS, DEFAULT_PACE: DEFAULT_PACE, DEFAULT_INTERESTS: DEFAULT_INTERESTS, plan: plan, split: split, lead: lead, dayLine: dayLine };
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      var data = JSON.parse(document.getElementById("hmd-data").textContent), labels = {};
      data.interests.forEach(function (i) { labels[i.id] = i.label; });
      var pace = document.getElementById("hmd-pace"), boxes = document.querySelectorAll("#hmd-form input[type=checkbox]"), status = document.getElementById("hmd-status");

      function update() {
        var chosen = [].filter.call(boxes, function (b) { return b.checked; }).map(function (b) { return b.value; });
        data.cities.forEach(function (c) {
          var sec = document.getElementById("city-" + c.slug), answer = sec.querySelector(".hmd-answer"), ol = sec.querySelector(".hmd-split");
          try {
            var res = plan(c.counts, chosen, pace.value);
            answer.textContent = lead(c.city, res, pace.value, labels);
            ol.innerHTML = "";
            split(res).forEach(function (d, i) {
              var li = document.createElement("li");
              li.textContent = "Day " + (i + 1) + ": " + dayLine(d, labels);
              ol.appendChild(li);
            });
            status.removeAttribute("data-no-result");
            status.textContent = "Updated all 10 cities: " + pace.value + " pace, " + chosen.length + " interests.";
            phone();
          } catch (e) {
            answer.textContent = e.message;
            ol.innerHTML = "";
            status.textContent = e.message;
            status.setAttribute("data-no-result", "");
            if (window.NSResultQR) NSResultQR(null);
          }
        });
      }

      // The page plans all 10 cities: the picked one is the #city-<slug> the visitor jumped to.
      var go = null;
      function link() {
        if (go) go.remove();
        go = null;
        var c = data.cities.filter(function (x) { return "#city-" + x.slug === location.hash; })[0];
        if (c) {
          var a = document.createElement("a");
          a.className = "btn"; a.href = "/go/app/result/how-many-days"; a.rel = "nofollow";
          a.textContent = "See what to do in " + c.city + " in NomadSwipe";
          go = document.createElement("p"); go.appendChild(a);
          document.getElementById("city-" + c.slug).querySelector(".hmd-split").after(go);
        }
        window.NSDest && NSDest.apply(c ? c.slug : ""); // ?d= on the store links
      }
      window.addEventListener("hashchange", link);
      link();
      function phone() {
        var btn = document.getElementById("share"), one = data.cities.filter(function (x) { return "#city-" + x.slug === location.hash; })[0] || data.cities[0];
        var answer = btn && btn.setAttribute && document.getElementById("city-" + one.slug).querySelector(".hmd-answer");
        if (answer) btn.setAttribute("data-share-line", answer.textContent);
        var any = Array.prototype.some.call(boxes, function (b) { return b.checked; }); // no interest, no plan: the QR goes back to /get
        if (window.NSResultQR) NSResultQR(!any ? null : window.FormURL ? FormURL.url({ pace: pace, i: boxes }) : location.href);
      }
      window.addEventListener("hashchange", phone);

      pace.addEventListener("change", update);
      [].forEach.call(boxes, function (b) { b.addEventListener("change", update); });
      if (window.FormURL) { var f = { pace: pace, i: boxes }; if (FormURL.restore(f)) update(); FormURL.keep(f); }
      phone();
    });
  }
})();
