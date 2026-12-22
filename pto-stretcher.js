// PTO stretcher: best 2027 breaks for N leave days from bundled Nager.Date holidays (data/pto-stretcher-2027.json). Runs in the browser, no key.
(function () {
  "use strict";
  var DAY = 864e5, Y0 = Date.UTC(2027, 0, 1), N = 365; // 2027 is not a leap year
  var iso = function (i) { return new Date(Y0 + i * DAY).toISOString().slice(0, 10); };

  // Off days of 2027 (weekends + the country's holidays) as a boolean array indexed by day of year. shortcut: 2027 only, so a break touching 1 Jan or 31 Dec is cut there.
  function offDays(holidays) {
    var off = [], hol = {};
    holidays.forEach(function (h) { hol[h[0]] = h[1]; });
    for (var i = 0; i < N; i++) { var wd = new Date(Y0 + i * DAY).getUTCDay(); off[i] = wd === 0 || wd === 6 || !!hol[iso(i)]; }
    return { off: off, hol: hol };
  }

  // Maximal windows [a,b] that start and end on an off day, are bounded by working days, and cost 1..L leave days.
  function windows(off, L) {
    var pre = [0], out = [];
    for (var i = 0; i < N; i++) pre.push(pre[i] + (off[i] ? 0 : 1));
    for (var a = 0; a < N; a++) {
      if (!off[a] || (a > 0 && off[a - 1])) continue;
      for (var b = a; b < N; b++) {
        if (!off[b] || (b < N - 1 && off[b + 1])) continue;
        var c = pre[b + 1] - pre[a];
        if (c > L) break;
        if (c >= 1) out.push({ a: a, b: b, cost: c, len: b - a + 1 });
      }
    }
    return out;
  }

  // Best set of non-overlapping windows with total cost <= L, maximising total days off (weighted-interval DP over days x leave).
  function plan(holidays, L) {
    L = Math.floor(L);
    if (!(L >= 1 && L <= 40)) throw new Error("Enter between 1 and 40 leave days.");
    var d = offDays(holidays), ws = windows(d.off, L), byEnd = {};
    ws.forEach(function (w) { (byEnd[w.b] = byEnd[w.b] || []).push(w); });
    var f = [], pick = [], i, l;
    for (i = 0; i <= N; i++) { f.push(new Array(L + 1).fill(0)); pick.push(new Array(L + 1).fill(null)); }
    for (i = 1; i <= N; i++) for (l = 0; l <= L; l++) {
      f[i][l] = f[i - 1][l];
      (byEnd[i - 1] || []).forEach(function (w) {
        if (w.cost > l) return;
        var v = f[w.a][l - w.cost] + w.len;
        if (v > f[i][l]) { f[i][l] = v; pick[i][l] = w; }
      });
    }
    var chosen = [];
    for (i = N, l = L; i > 0;) { var w = pick[i][l]; if (w) { chosen.push(w); l -= w.cost; i = w.a; } else i--; }
    chosen.reverse();
    return chosen.map(function (w) {
      var leave = [], holidaysIn = [];
      for (var k = w.a; k <= w.b; k++) {
        if (!d.off[k]) leave.push(iso(k));
        else if (d.hol[iso(k)]) holidaysIn.push([iso(k), d.hol[iso(k)]]);
      }
      return { start: iso(w.a), end: iso(w.b), days: w.len, cost: w.cost, leave: leave, holidays: holidaysIn };
    });
  }

  // Up to `n` cities at their best in the month of the window's middle day; short breaks (<7 days) stay in the visitor's region, unused cities first.
  function cities(win, cityList, region, used, n) {
    var m = +iso(Math.floor((Date.parse(win.start) + Date.parse(win.end)) / 2 / DAY - Y0 / DAY)).slice(5, 7);
    var ok = cityList.filter(function (c) { return c.best.indexOf(m) > -1 && (win.days >= 7 || c.region === region); });
    ok.sort(function (p, q) { return (used[p.city] ? 1 : 0) - (used[q.city] ? 1 : 0); });
    ok = ok.slice(0, n || 2);
    ok.forEach(function (c) { used[c.city] = 1; });
    return ok;
  }

  var api = { plan: plan, cities: cities, offDays: offDays, iso: iso };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  var PLAY = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad";
  function play(win) { // utm_content=pto-stretcher; utm_term carries the dates
    var q = "utm_source=nomadswipe.com&utm_medium=tool&utm_campaign=pto-stretcher&utm_content=pto-stretcher&utm_term=" + win.start + "_" + win.end;
    return PLAY + "&" + q.replace(/&/g, "&amp;") + "&amp;referrer=" + encodeURIComponent(q);
  }
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var nice = function (s) { return new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }); };

  document.addEventListener("DOMContentLoaded", function () {
    var sel = document.getElementById("pto-country"), days = document.getElementById("pto-days"), out = document.getElementById("result"), data;
    function say(h) { out.innerHTML = h; }
    function render() {
      if (!data || !sel.value) return say('<p class="meta">Pick a country and enter your leave days to see the best 2027 breaks.</p>');
      try {
        var c = data.countries[sel.value], wins = plan(c.holidays, +days.value), used = {};
        var total = wins.reduce(function (s, w) { return s + w.days; }, 0), cost = wins.reduce(function (s, w) { return s + w.cost; }, 0);
        if (!wins.length) return say("<p>No break fits in " + esc(days.value) + " leave days.</p>");
        say('<p class="ok">' + cost + " leave days become " + total + " days off in " + wins.length + " break" + (wins.length > 1 ? "s" : "") + " in 2027 (" + esc(c.name) + ").</p><ol class=\"pto\">" + wins.map(function (w) {
          var cs = cities(w, data.cities, c.region, used, 2);
          return "<li><strong>" + nice(w.start) + " to " + nice(w.end) + ": " + w.days + " days off</strong> for " + w.cost + " leave day" + (w.cost > 1 ? "s" : "") + ".<br>Take off: " + w.leave.map(nice).join(", ") +
            (w.holidays.length ? ".<br>Holidays inside: " + w.holidays.map(function (h) { return esc(h[1]) + " (" + nice(h[0]) + ")"; }).join(", ") : "") +
            "<br>" + (cs.length ? 'In season: ' + cs.map(function (x) { return esc(x.city); }).join(", ") + '. <a href="' + play(w) + '">Plan it in NomadSwipe</a>' : "No deck city is at its best that month.") + "</li>";
        }).join("") + "</ol>");
      } catch (e) { say('<p class="err">' + esc(e.message) + "</p>"); }
    }
    fetch("data/pto-stretcher-2027.json").then(function (r) { return r.json(); }).then(function (d) {
      data = d;
      sel.innerHTML = '<option value="">Choose a country</option>' + Object.keys(d.countries).map(function (k) { return '<option value="' + k + '">' + esc(d.countries[k].name) + "</option>"; }).join("");
      sel.disabled = false; render();
    }).catch(function () { say('<p class="err">The holiday data did not load. Reload the page to try again.</p>'); });
    sel.addEventListener("input", render); days.addEventListener("input", render);
  });
})();
