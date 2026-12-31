// PTO stretcher: best 2027 breaks for N leave days from bundled Nager.Date holidays (data/pto-stretcher-2027.json). Runs in the browser, no key.
(function () {
  "use strict";
  var DAY = 864e5, Y0 = Date.UTC(2027, 0, 1), N = 368; // 2027 plus 1-3 January 2028: a weekend, then the UK's substitute New Year's Day
  var iso = function (i) { return new Date(Y0 + i * DAY).toISOString().slice(0, 10); };

  // Off days of 2027 (weekends + the country's holidays) as a boolean array indexed by day of year. shortcut: 1 Jan 2027 to 3 Jan 2028 only, so a longer break over either new year is cut there.
  function offDays(holidays) {
    var off = [], hol = {};
    holidays.forEach(function (h) { hol[h[0]] = h[1]; });
    for (var i = 0; i < N; i++) { var wd = new Date(Y0 + i * DAY).getUTCDay(); off[i] = wd === 0 || wd === 6 || !!hol[iso(i)]; }
    return { off: off, hol: hol };
  }

  // Maximal windows [a,b] that start and end on an off day, are bounded by working days, and cost 1..L leave days.
  // With `edge`, a window may also start or end on a leave day next to its off days.
  function windows(off, L, edge) {
    var pre = [0], out = [];
    for (var i = 0; i < N; i++) pre.push(pre[i] + (off[i] ? 0 : 1));
    for (var a = 0; a < N; a++) {
      if ((!edge && !off[a]) || (a > 0 && off[a - 1])) continue;
      for (var b = a; b < N; b++) {
        if ((!edge && !off[b]) || (b < N - 1 && off[b + 1])) continue;
        var c = pre[b + 1] - pre[a];
        if (c > L) break;
        if (c >= 1 && b - a + 1 > c) out.push({ a: a, b: b, cost: c, len: b - a + 1 });
      }
    }
    return out;
  }

  // Best set of non-overlapping windows with total cost <= L, maximising total days off (weighted-interval DP over days x leave).
  function plan(holidays, L) {
    L = Math.floor(L);
    if (!(L >= 1 && L <= 40)) throw new Error("Enter between 1 and 40 leave days.");
    var d = offDays(holidays), ws = windows(d.off, L), byEnd = {};
    if (!ws.length) ws = windows(d.off, L, true); // too little leave to bridge two days off (UK, 1-2 days): extend one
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

  // Result link state (?c=PT&days=10), checked when read back: a country in the list and a whole number of days in range.
  function fromQuery(search, countries) {
    var q = new URLSearchParams(search), c = q.get("c"), n = q.get("days");
    return { c: c && Object.prototype.hasOwnProperty.call(countries, c) ? c : null, days: /^\d{1,2}$/.test(n || "") && +n >= 1 && +n <= 40 ? +n : null };
  }

  var nice = function (s) { return new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: s < "2028" ? undefined : "numeric", timeZone: "UTC" }); };

  var ymd = function (s) { return s.replace(/-/g, ""); };
  var dayAfter = function (s) { return iso((Date.parse(s) - Y0) / DAY + 1); };
  var title = function (w) { return w.days + " days off (" + w.cost + " leave day" + (w.cost > 1 ? "s" : "") + ")"; };
  function details(w, link) {
    return "Take off: " + w.leave.map(nice).join(", ") +
      (w.holidays.length ? "\nHolidays inside: " + w.holidays.map(function (h) { return h[1] + " (" + nice(h[0]) + ")"; }).join(", ") : "") +
      "\nYour result: " + link +
      "\nPlan it in NomadSwipe: https://nomadswipe.com/go/app/ics/pto-stretcher";
  }

  // One all-day event per break. DTEND is the day after the last day off. The UID depends only on country and dates, so a second import updates.
  function calendar(wins, cc, link, stamp, fold) {
    var text = function (s) { return String(s).replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n"); };
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NomadSwipe//PTO stretcher//EN", "CALSCALE:GREGORIAN"];
    wins.forEach(function (w) {
      lines.push("BEGIN:VEVENT", "UID:pto-" + cc + "-" + ymd(w.start) + "-" + ymd(w.end) + "@nomadswipe.com", "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + ymd(w.start), "DTEND;VALUE=DATE:" + ymd(dayAfter(w.end)), "TRANSP:TRANSPARENT",
        "SUMMARY:" + text(title(w)),
        "DESCRIPTION:" + text(details(w, link)), "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  var api = { plan: plan, cities: cities, offDays: offDays, iso: iso, fromQuery: fromQuery, calendar: calendar };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  function play(win) { // go.js picks the store by device; nsdates reaches the Play install referrer
    return "/go/app/result/pto-stretcher?nsdates=" + win.start + ".." + win.end;
  }
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

  document.addEventListener("DOMContentLoaded", function () {
    var sel = document.getElementById("pto-country"), days = document.getElementById("pto-days"), out = document.getElementById("result"), data;
    function say(h) { out.innerHTML = h; }
    // `write` is set on user input only, so opening the page leaves the address alone.
    function address(q, write) { if (write) history.replaceState(null, "", q || location.pathname); }
    function actions(wins, q) {
      var url = location.origin + location.pathname + q;
      out.insertAdjacentHTML("beforeend", '<p class="pk-act"><button type="button" class="btn sec" id="share" data-page-type="tool" data-copied="Link copied" data-share-text="My 2027 leave plan" data-share-url="' + esc(url) + '"><span>Share this result</span></button> ' + (window.NSIcs ? '<button type="button" class="btn sec" id="pto-ics">Add to calendar</button> ' : "") +
        '<button type="button" class="btn sec" id="pto-link">Copy link to this result</button><span id="share-status" role="status" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"></span></p>');
      var ics = document.getElementById("pto-ics");
      var rows = out.querySelectorAll("ol.pto > li");
      if (window.NSIcs) wins.forEach(function (w, i) { // one per break, Android only
        var g = window.NSIcs.gcalButton("Add to Google Calendar", window.NSIcs.gcalUrl(title(w), ymd(w.start), ymd(dayAfter(w.end)),
          details(w, "https://nomadswipe.com/pto-stretcher.html" + q)), "pto_gcal_open");
        if (g && rows[i]) { g.className = "btn sec"; rows[i].append(document.createElement("br"), g); }
      });
      if (ics) ics.onclick = function () {
        var stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
        window.NSIcs.save(calendar(wins, sel.value, "https://nomadswipe.com/pto-stretcher.html" + q, stamp, window.NSIcs.fold), "pto-2027.ics");
        if (window.gtag) window.gtag("event", "pto_ics_download");
      };
      document.getElementById("pto-link").onclick = function () {
        var b = this, fail = function () { window.prompt("Copy this link", url); };
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { b.textContent = "Link copied"; }, fail); else fail();
      };
    }
    function render(write) {
      address("", write);
      window.NSResultQR && NSResultQR(null);
      if (!data || !sel.value) return say('<p class="meta" data-no-result>Pick a country and enter your leave days to see the best 2027 breaks.</p>');
      try {
        var c = data.countries[sel.value], wins = plan(c.holidays, +days.value), used = {};
        var total = wins.reduce(function (s, w) { return s + w.days; }, 0), cost = wins.reduce(function (s, w) { return s + w.cost; }, 0);
        if (!wins.length) return say("<p>No break fits in " + esc(days.value) + " leave day" + (+days.value > 1 ? "s" : "") + ".</p>");
        say('<p class="ok">' + cost + (cost > 1 ? " leave days become " : " leave day becomes ") + total + " days off in " + wins.length + " break" + (wins.length > 1 ? "s" : "") + " (" + esc(c.name) + ", 2027 holidays).</p><ol class=\"pto\">" + wins.map(function (w) {
          var cs = cities(w, data.cities, c.region, used, 2);
          return "<li><strong>" + nice(w.start) + " to " + nice(w.end) + ": " + w.days + " days off</strong> for " + w.cost + " leave day" + (w.cost > 1 ? "s" : "") + ".<br>Take off: " + w.leave.map(nice).join(", ") +
            (w.holidays.length ? ".<br>Holidays inside: " + w.holidays.map(function (h) { return esc(h[1]) + " (" + nice(h[0]) + ")"; }).join(", ") : "") +
            "<br>" + (cs.length ? 'In season: ' + cs.map(function (x) { return esc(x.city); }).join(", ") + '. <a href="' + play(w) + '">Plan it in NomadSwipe</a>' : "No deck city is at its best that month.") + "</li>";
        }).join("") + "</ol>");
        var q = "?c=" + sel.value + "&days=" + Math.floor(+days.value);
        address(q, write);
        window.NSResultQR && NSResultQR(location.origin + location.pathname + q);
        actions(wins, q);
      } catch (e) { say('<p class="err" data-no-result>' + esc(e.message) + "</p>"); }
    }
    fetch("data/pto-stretcher-2027.json").then(function (r) { return r.json(); }).then(function (d) {
      data = d;
      sel.innerHTML = '<option value="">Choose a country</option>' + Object.keys(d.countries).map(function (k) { return '<option value="' + k + '">' + esc(d.countries[k].name) + "</option>"; }).join("");
      var from = fromQuery(location.search, d.countries);
      if (from.c) sel.value = from.c;
      if (from.days) days.value = from.days;
      sel.disabled = false; render();
    }).catch(function () { say('<p class="err" data-no-result>The holiday data did not load. Reload the page to try again.</p>'); });
    var typed = function () { render(true); };
    sel.addEventListener("input", typed); days.addEventListener("input", typed);
  });
})();
