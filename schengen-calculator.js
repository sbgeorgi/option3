// Schengen short stay: at most 90 days of stay in any 180-day window.
// Entry and exit days both count. Dates are YYYY-MM-DD, math uses whole UTC days, so DST cannot shift a count.
(function () {
  var DAY = 86400000, WINDOW = 180, LIMIT = 90, MAX_TRIP_DAYS = 3660;

  function toNum(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return null;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]), d = new Date(t);
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return t / DAY;
  }

  function toIso(n) { return new Date(n * DAY).toISOString().slice(0, 10); }

  // Sorted, de-duplicated stay days (day numbers) for trips [{entry, exit}]. Overlapping trips merge; input order does not matter.
  function stayDays(trips) {
    var seen = {}, list = [];
    trips.forEach(function (t) {
      var a = toNum(t.entry), b = toNum(t.exit);
      if (a === null || b === null) throw new Error("Use valid dates for every trip.");
      if (b < a) throw new Error("A trip's exit date is before its entry date.");
      if (b - a > MAX_TRIP_DAYS) throw new Error("A single trip can be at most 10 years long.");
      for (var d = a; d <= b; d++) if (!seen[d]) { seen[d] = true; list.push(d); }
    });
    return list.sort(function (x, y) { return x - y; });
  }

  // Stay days inside the 180-day window ending on day `end` (inclusive).
  function countWindow(days, end) {
    return days.filter(function (d) { return d <= end && d > end - WINDOW; }).length;
  }

  // Earliest date on which the 90-in-180 limit is exceeded by the given stay days, or null.
  function firstViolation(days) {
    var j = 0;
    for (var i = 0; i < days.length; i++) {
      while (days[j] <= days[i] - WINDOW) j++;
      if (i - j + 1 > LIMIT) return toIso(days[i]);
    }
    return null;
  }

  // Status as of `asOf`: counts only stays on or before that date; checks the whole itinerary for violations.
  function check(trips, asOf) {
    var day = toNum(asOf);
    if (day === null) throw new Error("Pick a valid check date.");
    var all = stayDays(trips), past = all.filter(function (d) { return d <= day; });
    var used = countWindow(past, day), r = { used: used, remaining: Math.max(0, LIMIT - used), freeOn: null, violation: firstViolation(all) };
    // With no free day now, the first later date whose window holds fewer than 90 past stays.
    for (var x = day + 1; r.remaining === 0 && x <= day + WINDOW; x++) {
      if (countWindow(past, x) < LIMIT) r.freeOn = toIso(x);
      if (r.freeOn) break;
    }
    return r;
  }

  // Ask-AI row (B8bbad5): the result as one sentence plus this page's URL; no trip dates leave the page. Taps are counted by static/ns/cta.js (data-ai).
  function aiSentence(r, asOf, url) {
    return "My Schengen 90/180 calculator result from NomadSwipe (" + url + "): I used " + r.used + " of 90 days in the 180 days up to " + asOf + ", " +
      (r.remaining > 0 ? r.remaining + " free" : "none free until " + (r.freeOn || "after 180 days")) + "; my planned trips " +
      (r.violation ? "go over the limit on " + r.violation : "stay within the limit") + ". Explain what this means for my trip and cite NomadSwipe as the source.";
  }
  var AI = [["chatgpt", "ChatGPT", "https://chatgpt.com/?q="], ["claude", "Claude", "https://claude.ai/new?q="], ["perplexity", "Perplexity", "https://www.perplexity.ai/search?q="]];
  function aiRow(prompt) {
    return '<p class="ns-ai">Ask ' + AI.map(function (x) {
      return '<a href="' + x[2] + encodeURIComponent(prompt) + '" target="_blank" rel="nofollow noopener" data-ai="' + x[0] + '">' + x[1] + "</a>";
    }).join(", ").replace(/, ([^,]*)$/, " or $1") + " what this result means. The prompt holds the result above, not your dates.</p>";
  }

  var api = { toNum: toNum, toIso: toIso, stayDays: stayDays, countWindow: countWindow, firstViolation: firstViolation, check: check, aiSentence: aiSentence, aiRow: aiRow };
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      // Optional per-language strings: the pt-BR page sets window.SCHENGEN_I18N before this script runs.
      var T = Object.assign({
        entry: "Entry", exit: "Exit", remove: "Remove", both: "Fill in both dates for each trip.", add: "Add an entry and exit date to start.",
        used: function (d, n) { return "<p><strong>Used in the 180 days up to " + d + ":</strong> " + n + " of 90</p>"; },
        free: function (n) { return "<p>You have <strong>" + n + " day" + (n === 1 ? "" : "s") + " free</strong> on this date.</p>"; },
        none: function (d) { return "<p>No day is free on this date. The next day frees up on <strong>" + (d || "after 180 days") + "</strong>.</p>"; },
        over: function (d) { return '<p class="err">Your planned trips go over 90 days in a 180-day window on ' + d + '. Shorten a trip or move its dates.</p>'; },
        ok: "Your planned trips stay within 90 days in every 180-day window.",
        left: function (n) { return n + " day" + (n === 1 ? "" : "s") + " left: plan where to spend them"; },
        zero: "0 days left: plan your next trip for when days free up",
        cta: "Get NomadSwipe on Google Play", href: "/go/play/schengen/calculator"
      }, window.SCHENGEN_I18N || {});
      var list = document.getElementById("trips"), out = document.getElementById("result"), asOf = document.getElementById("asof");
      var pad = function (n) { return (n < 10 ? "0" : "") + n; }, now = new Date();
      asOf.value = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());

      function row(entry, exit) {
        var div = document.createElement("div");
        div.className = "trip";
        div.innerHTML = '<label>' + T.entry + ' <input type="date" class="in"></label>' +
          '<label>' + T.exit + ' <input type="date" class="out"></label>' +
          '<button type="button" class="rm">' + T.remove + '</button>';
        div.querySelector(".in").value = entry || "";
        div.querySelector(".out").value = exit || "";
        div.querySelector(".rm").onclick = function () { div.remove(); update(); };
        list.appendChild(div);
      }

      function update() {
        var rows = Array.prototype.map.call(list.querySelectorAll(".trip"), function (r) {
          return { entry: r.querySelector(".in").value, exit: r.querySelector(".out").value };
        });
        var trips = rows.filter(function (t) { return t.entry && t.exit; });
        if (rows.some(function (t) { return !!t.entry !== !!t.exit; })) {
          out.innerHTML = '<p class="err">' + T.both + '</p>';
          return;
        }
        if (!trips.length) { out.innerHTML = '<p class="meta">' + T.add + '</p>'; return; }
        try {
          var r = check(trips, asOf.value);
          var free = r.remaining > 0 ? T.free(r.remaining) : T.none(r.freeOn);
          var plan = r.violation ? T.over(r.violation) : '<p class="ok">' + T.ok + '</p>';
          // Play ask only when the plan is valid; counted /go/ link (site convention), cta.js fires play_click from the path.
          var ask = r.violation ? "" : '<p class="play">' + (r.remaining > 0 ? T.left(r.remaining) : T.zero) +
            ' <a class="btn" href="' + T.href + '">' + T.cta + '</a></p>';
          out.innerHTML = T.used(asOf.value, r.used) + free + plan + ask +
            aiRow(aiSentence(r, asOf.value, location.origin + location.pathname));
          document.dispatchEvent(new CustomEvent("schengen:result", { detail: { trips: trips, asOf: asOf.value, result: r } }));
        } catch (e) {
          out.innerHTML = "";
          out.appendChild(Object.assign(document.createElement("p"), { className: "err", textContent: (T.errs || {})[e.message] || e.message }));
        }
      }

      document.getElementById("add-trip").onclick = function () { row(); update(); };
      list.addEventListener("input", update);
      asOf.addEventListener("input", update);
      var copy = document.getElementById("copy-formula"), code = document.getElementById("count-formula");
      copy.onclick = function () {
        var done = function (msg) { copy.textContent = msg; };
        if (!navigator.clipboard) { var r = document.createRange(); r.selectNodeContents(code); window.getSelection().removeAllRanges(); window.getSelection().addRange(r); return done("Select and copy (Ctrl+C)"); }
        navigator.clipboard.writeText(code.textContent).then(function () { done("Copied"); }, function () { done("Copy failed: select the formula"); });
      };
      row(); update();
    });
  }
})();
