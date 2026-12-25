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
  // A translated page passes its own words as SCHENGEN_I18N.ai = { sentence, ask, or, tail }.
  var AI_EN = { ask: "Ask ", or: " or ", tail: " what this result means. The prompt holds the result above, not your dates.",
    sentence: function (r, asOf, url) {
      return "My Schengen 90/180 calculator result from NomadSwipe (" + url + "): I used " + r.used + " of 90 days in the 180 days up to " + asOf + ", " +
      (r.remaining > 0 ? r.remaining + " free" : "none free until " + (r.freeOn || "after 180 days")) + "; my planned trips " +
      (r.violation ? "go over the limit on " + r.violation : "stay within the limit") + ". Explain what this means for my trip and cite NomadSwipe as the source.";
    } };
  function aiSentence(r, asOf, url, ai) { return (ai || AI_EN).sentence(r, asOf, url); }
  var AI = [["chatgpt", "ChatGPT", "https://chatgpt.com/?q="], ["claude", "Claude", "https://claude.ai/new?q="], ["perplexity", "Perplexity", "https://www.perplexity.ai/search?q="]];
  function aiRow(prompt, ai) {
    ai = ai || AI_EN;
    return '<p class="ns-ai">' + ai.ask + AI.map(function (x) {
      return '<a href="' + x[2] + encodeURIComponent(prompt) + '" target="_blank" rel="nofollow noopener" data-ai="' + x[0] + '">' + x[1] + "</a>";
    }).join(", ").replace(/, ([^,]*)$/, ai.or + "$1") + ai.tail + "</p>";
  }

  // Share card: 1200x630 on a canvas, brand colours of the page. Only the count and the 180-day window up to the check date are drawn, never trip dates.
  // A translated page passes its own words as SCHENGEN_I18N.card = { head, label, range, url }.
  var CARD_EN = { head: "SCHENGEN 90/180 DAY CALCULATOR", label: function (n) { return n === 1 ? "day left" : "days left"; },
    range: function (from, to) { return "of 90 in the 180 days from " + from + " to " + to; }, url: "nomadswipe.com/schengen-calculator" };
  function windowStart(asOf) { return toIso(toNum(asOf) - WINDOW + 1); }
  function drawCard(canvas, left, asOf, words) {
    var W = words || CARD_EN;
    canvas.width = 1200; canvas.height = 630;
    var c = canvas.getContext("2d"), serif = "Newsreader, Georgia, serif", sans = "Inter, system-ui, sans-serif";
    c.fillStyle = "#00456B"; c.fillRect(0, 0, 1200, 630);
    c.fillStyle = "#B82845"; c.fillRect(0, 0, 16, 630);
    c.textBaseline = "alphabetic"; c.textAlign = "left";
    c.fillStyle = "#F5F3EF"; c.font = "600 34px " + sans; c.fillText(W.head, 80, 100);
    c.font = "700 300px " + serif; c.fillText(String(left), 80, 400);
    var w = c.measureText(String(left)).width;
    c.font = "600 56px " + serif; c.fillText(W.label(left), 80 + w + 36, 400);
    c.font = "400 34px " + sans; c.fillText(W.range(windowStart(asOf), asOf), 80, 470);
    c.font = "600 40px " + sans; c.fillText(W.url, 80, 560);
    return canvas;
  }

  // Countries outside the Schengen area: days there do not count toward 90/180. Entry rules differ by passport, so no stay length is claimed.
  var NEXT = ["United Kingdom", "Ireland", "Albania", "Montenegro", "Serbia", "North Macedonia", "Bosnia and Herzegovina", "Georgia", "Turkey", "Morocco"];
  // "Where to go next" panel when 14 or fewer days are free; "" otherwise.
  function nextStops(remaining) {
    if (remaining > 14) return "";
    return '<div class="next"><p><strong>Where to go next:</strong> these countries are outside the Schengen area, so days there do not use your 90 days: ' +
      NEXT.join(", ") + '. Each sets its own visa-free stay by passport, so check its official entry rule before you go.</p>' +
      '<p><a href="/go/play/next/schengen-calculator" target="_blank" rel="nofollow noopener">Plan the next stop in NomadSwipe</a></p></div>';
  }

  // Trip log in the link's fragment, which browsers never send to a server: #trips=<count>_<as-of date or today>_<entry>.<exit>_...
  // The count lets a link that was cut short be refused instead of showing too many days left.
  function encodeTrips(trips, asOf) {
    return "#trips=" + [trips.length, asOf || "today"].concat(trips.map(function (t) { return t.entry + "." + t.exit; })).join("_");
  }
  function isDate(s) { return toNum(s) !== null; }
  function decodeTrips(hash) {
    var m = /^#trips=(\d+)_(today|[\d-]+)_([\d._-]+)$/.exec(hash || "");
    if (!m || !(m[2] === "today" || isDate(m[2]))) return null;
    var trips = m[3].split("_").map(function (p) { var d = p.split("."); return { entry: d[0], exit: d[1], ok: d.length === 2 && isDate(d[0]) && isDate(d[1]) }; });
    if (trips.length !== +m[1] || trips.some(function (t) { return !t.ok; })) return null;
    return { trips: trips.map(function (t) { return { entry: t.entry, exit: t.exit }; }), asOf: m[2] === "today" ? "" : m[2] };
  }
  function tripsCsv(trips, head) {
    return (head || "Entry,Exit,Days") + "\r\n" + trips.map(function (t) { return t.entry + "," + t.exit + "," + (toNum(t.exit) - toNum(t.entry) + 1); }).join("\r\n") + "\r\n";
  }

  var api = { encodeTrips: encodeTrips, decodeTrips: decodeTrips, tripsCsv: tripsCsv, toNum: toNum, toIso: toIso, stayDays: stayDays, countWindow: countWindow, firstViolation: firstViolation, check: check, aiSentence: aiSentence, aiRow: aiRow, drawCard: drawCard, nextStops: nextStops, NEXT: NEXT };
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
        cta: "Get NomadSwipe on Google Play", href: "/go/play/schengen/calculator",
        shared: function (n) { return "A shared result: " + n + " of 90 days left. Add your own trips below to check yours."; },
        badLink: "This trip link is damaged or was cut short, so no trips were loaded. Copy the whole link and open it again.",
        shareBtn: "Share this result", linkBtn: "Copy a link to my trips", csvBtn: "Download CSV", csvHead: "",
        linkNote: "Save the copied link to open this trip list again; a bookmark of this page does not keep it. The link holds your travel dates, so share it only with people who may see them.",
        copied: "Link copied", copyPrompt: "Copy this link", shareTitle: "Schengen days left",
        shareText: function (n) { return "I have " + n + " of 90 Schengen days left."; },
        saved: "Image saved", savedCopied: "Image saved, link copied"
      }, window.SCHENGEN_I18N || {});
      var shared = /[?&]left=(0|[1-9]\d?)(&|$)/.exec(location.search), box = document.getElementById("shared");
      if (shared && +shared[1] <= LIMIT && box) { box.textContent = T.shared(+shared[1]); box.hidden = false; }
      var list = document.getElementById("trips"), out = document.getElementById("result"), asOf = document.getElementById("asof");
      var pad = function (n) { return (n < 10 ? "0" : "") + n; }, now = new Date();
      var today = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
      asOf.value = today;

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

      // Native share sheet with the PNG where the browser can send files, else save the PNG and copy the link.
      function shareCard(btn, left, date) {
        var url = location.origin + location.pathname + "?left=" + left, text = T.shareText(left);
        if (window.NS && NS.ev) NS.ev("share_tap", { share_kind: "schengen_card" });
        var ready = document.fonts && document.fonts.load ? Promise.all([document.fonts.load("700 100px Newsreader"), document.fonts.load("600 30px Inter")]).catch(function () {}) : Promise.resolve();
        ready.then(function () {
          var canvas = drawCard(document.createElement("canvas"), left, date, T.card);
          canvas.toBlob(function (blob) {
            if (!blob) return;
            var file = new File([blob], "schengen-days-left.png", { type: "image/png" });
            if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: T.shareTitle, text: text, url: url }).catch(function () {}); return; }
            var a = document.createElement("a");
            a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
            btn.textContent = T.saved;
            if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { btn.textContent = T.savedCopied; }, function () {});
          }, "image/png");
        });
      }

      function qr(url) { if (box && window.NSResultQR) window.NSResultQR(url, true); } // url holds the trip dates
      function update() {
        qr(null);
        var rows = Array.prototype.map.call(list.querySelectorAll(".trip"), function (r) {
          return { entry: r.querySelector(".in").value, exit: r.querySelector(".out").value };
        });
        var trips = rows.filter(function (t) { return t.entry && t.exit; });
        if (rows.some(function (t) { return !!t.entry !== !!t.exit; })) {
          out.innerHTML = '<p class="err" data-no-result>' + T.both + '</p>';
          return;
        }
        if (!trips.length) { out.innerHTML = '<p class="meta" data-no-result>' + T.add + '</p>'; return; }
        try {
          var r = check(trips, asOf.value);
          var free = r.remaining > 0 ? T.free(r.remaining) : T.none(r.freeOn);
          var plan = r.violation ? T.over(r.violation) : '<p class="ok">' + T.ok + '</p>';
          // Play ask only when the plan is valid; counted /go/ link (site convention), cta.js fires play_click from the path.
          var ask = r.violation ? "" : '<p class="play">' + (r.remaining > 0 ? T.left(r.remaining) : T.zero) +
            ' <a class="btn" href="' + T.href + '"' + (window.self !== window.top ? ' target="_blank" rel="noopener"' : "") + '>' + T.cta + '</a></p>';
          out.innerHTML = T.used(asOf.value, r.used) + free + plan + ask + (window.SCHENGEN_I18N ? "" : nextStops(r.remaining)) +
            aiRow(aiSentence(r, asOf.value, location.origin + location.pathname, T.ai), T.ai) +
            (box ? '<p><button type="button" class="btn sec" id="share-card">' + T.shareBtn + '</button></p>' +
              '<p><button type="button" class="btn sec" id="trips-link">' + T.linkBtn + '</button> <button type="button" class="btn sec" id="trips-csv">' + T.csvBtn + '</button></p>' +
              '<p class="meta">' + T.linkNote + '</p>' : "");
          // Pages without the #shared line (embed) get no take-away buttons.
          if (box) document.getElementById("share-card").onclick = function () { shareCard(this, r.remaining, asOf.value); };
          var resultLink = location.origin + location.pathname + encodeTrips(trips, asOf.value === today ? "" : asOf.value);
          qr(resultLink);
          if (box) {
            document.getElementById("trips-link").onclick = function () {
              var b = this, fail = function () { window.prompt(T.copyPrompt, resultLink); };
              if (navigator.clipboard) navigator.clipboard.writeText(resultLink).then(function () { b.textContent = T.copied; }, fail); else fail();
            };
            document.getElementById("trips-csv").onclick = function () {
              var a = document.createElement("a");
              a.href = URL.createObjectURL(new Blob([tripsCsv(trips, T.csvHead)], { type: "text/csv" })); a.download = "schengen-trips.csv"; a.click();
              setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
            };
          }
          document.dispatchEvent(new CustomEvent("schengen:result", { detail: { trips: trips, asOf: asOf.value, result: r, resultLink: resultLink } }));
        } catch (e) {
          out.innerHTML = "";
          out.appendChild(Object.assign(document.createElement("p"), { className: "err", textContent: (T.errs || {})[e.message] || e.message })).setAttribute("data-no-result", "");
        }
      }

      document.getElementById("add-trip").onclick = function () { row(); update(); };
      list.addEventListener("input", update);
      asOf.addEventListener("input", update);
      var copy = document.getElementById("copy-formula"), code = document.getElementById("count-formula");
      if (copy) copy.onclick = function () { // only the English page has the formula block
        var done = function (msg) { copy.textContent = msg; };
        if (!navigator.clipboard) { var r = document.createRange(); r.selectNodeContents(code); window.getSelection().removeAllRanges(); window.getSelection().addRange(r); return done("Select and copy (Ctrl+C)"); }
        navigator.clipboard.writeText(code.textContent).then(function () { done("Copied"); }, function () { done("Copy failed: select the formula"); });
      };
      function openTrips(hash) {
        var log = decodeTrips(hash);
        if (hash && box) { box.hidden = !!log; box.textContent = log ? "" : T.badLink; }
        if (!log) return false;
        list.innerHTML = ""; asOf.value = log.asOf || today;
        log.trips.forEach(function (t) { row(t.entry, t.exit); });
        return true;
      }
      if (!openTrips(window.NS_TRIPS)) row();
      window.NS_TRIPS = ""; // so a later jump to another #section does not reset edited trips
      update();
      window.addEventListener("hashchange", function () { // a second trip link opened in the same tab
        if (openTrips(window.NS_TRIPS)) update();
        window.NS_TRIPS = "";
      });
    });
  }
})();
