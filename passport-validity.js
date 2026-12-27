// Passport validity rules, checked against entry and exit dates. Dates are YYYY-MM-DD, so string comparison sorts by date.
(function () {
  // Optional per-page strings (window.PASSPORT_I18N); the English defaults below apply when absent.
  var T = (typeof window !== "undefined" && window.PASSPORT_I18N) || {}, L = T.labels || {};
  var ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

  function valid(iso) {
    var m = ISO.exec(iso || "");
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }

  // Calendar months added to a date. A day past the end of the target month clamps to its last day (31 Aug + 3 months = 30 Nov).
  function addMonths(iso, n) {
    var m = ISO.exec(iso), y = +m[1], mo = +m[2] - 1 + n, d = +m[3];
    var last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, mo, Math.min(d, last))).toISOString().slice(0, 10);
  }

  // One result per rule. `need` is the earliest expiry date that still passes; `ok` is null when the rule needs a date not yet entered.
  // Schengen also needs an issue date less than 10 years before the day of entry; `issueOk` is null when no issue date was given.
  function check(expiry, arrival, departure, issued) {
    if (!valid(expiry)) throw new Error(T.errExpiry || "Enter a valid passport expiry date.");
    if (!valid(arrival)) throw new Error(T.errArrival || "Enter a valid arrival date.");
    if (departure && !valid(departure)) throw new Error(T.errDeparture || "Enter a valid departure date.");
    if (issued && !valid(issued)) throw new Error(T.errIssued || "Enter a valid passport issue date.");
    if (issued && (issued > arrival || issued >= expiry)) throw new Error(T.errIssueOrder || "The issue date must be before your arrival and before the expiry date.");
    if (departure && departure < arrival) throw new Error(T.errOrder || "The departure date is before the arrival date.");
    var rules = [
      { id: "arrival", label: L.arrival || "Valid on arrival", need: arrival },
      { id: "schengen", label: L.schengen || "Schengen area: valid 3 months after departure", need: departure ? addMonths(departure, 3) : null },
      { id: "six", label: L.six || "Valid 6 months after arrival", need: addMonths(arrival, 6) }
    ];
    rules.forEach(function (r) { r.ok = r.need ? expiry >= r.need : null; });
    var s = rules[1];
    s.issueOk = issued ? arrival < addMonths(issued, 120) : null;
    if (s.issueOk === false) s.ok = false;
    return rules;
  }

  // The last arrival date this passport still has 6 months on, by the same clamped month count as check().
  function lastSafe(expiry) {
    var d = addMonths(expiry, -6), n = d, end = addMonths(n, 6);
    while (valid(end) && end <= expiry) { d = n; n = new Date(Date.parse(d) + 86400000).toISOString().slice(0, 10); end = addMonths(n, 6); }
    return d;
  }

  // The renewal line under the result. `remind` is 3 months before the last safe date, null when that day is not ahead.
  function renewal(expiry, today) {
    var safe = lastSafe(expiry), remind = addMonths(safe, -3);
    return { safe: safe, remind: remind > today ? remind : null, late: safe < today };
  }

  // One all-day event with a morning alarm. Built in the browser; the file is the only place the date goes.
  function reminder(r, stamp, fold) {
    var day = function (iso) { return iso.replace(/-/g, ""); }, esc = function (s) { return s.replace(/[\\;,]/g, "\\$&"); };
    var title = T.icsTitle || "Renew your passport";
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NomadSwipe//Passport reminder//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
      "UID:passport-" + day(r.remind) + "@nomadswipe.com", "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + day(r.remind),
      "DTEND;VALUE=DATE:" + day(new Date(Date.parse(r.remind) + 86400000).toISOString().slice(0, 10)), "SUMMARY:" + esc(title),
      "DESCRIPTION:" + esc((T.icsNote || "Check a trip: ") + "https://nomadswipe.com/" + (T.page || "passport-validity.html")), "TRANSP:TRANSPARENT",
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + esc(title), "TRIGGER;RELATED=START:PT9H", "END:VALARM", "END:VEVENT", "END:VCALENDAR"]
      .map(fold).join("\r\n") + "\r\n";
  }

  var api = { valid: valid, addMonths: addMonths, check: check, lastSafe: lastSafe, renewal: renewal, reminder: reminder };
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      var expiry = document.getElementById("expiry"), arrive = document.getElementById("arrive"),
        depart = document.getElementById("depart"), issue = document.getElementById("issued"), out = document.getElementById("result");
      var renew = null, fmt = T.fmt || function (iso) { return iso; };

      function today() { var n = new Date(); return new Date(n - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }

      // Renew-by line, reminder button and the app link, under the rules. A passport issued too long ago gets no renew-by date: it already fails.
      // No button on Android, which cannot import an .ics file; a Google Calendar link would send the date out.
      function next(tooOld) {
        var app = '<p><a class="btn" href="/go/app/result/' + (T.slug || "passport-validity") + '" rel="nofollow">' + (T.app || "Save places for this trip") + "</a></p>";
        if (tooOld) return app;
        renew = renewal(expiry.value, today());
        var line = renew.late ? (T.late || function (d) { return "Renew before you travel: on any arrival after " + d + " this passport has less than 6 months left."; }) :
          (T.renew || function (d) { return "Renew by " + d + ": the last arrival date with 6 months still left on this passport."; });
        return "<p>" + line(fmt(renew.safe)) + "</p>" +
          (renew.remind && window.NSIcs && !/Android/.test(navigator.userAgent) ? '<p><button type="button" class="btn sec" id="remind">' +
            (T.remind || function (d) { return "Add a renewal reminder to my calendar (" + d + ")"; })(fmt(renew.remind)) + "</button></p>" : "") + app;
      }

      out.addEventListener("click", function (e) {
        if (!renew || !renew.remind || !e.target.closest("#remind")) return;
        window.NSIcs.save(reminder(renew, new Date().toISOString().replace(/[-:]|\.\d+/g, ""), window.NSIcs.fold), "passport-reminder.ics");
        if (window.gtag) window.gtag("event", "passport_reminder"); // no dates
      });

      function update() {
        renew = null;
        try {
          var rules = check(expiry.value, arrive.value, depart.value, issue.value);
          out.innerHTML = rules.map(function (r) {
            var note = "";
            if (r.issueOk === false) note = " " + (T.issueOld || "The passport was issued 10 years or more before your arrival; Schengen requires less than 10 years on the day you enter.");
            else if (r.issueOk === null && r.ok) note = " " + (T.issueUnchecked || "Issue date not checked: Schengen also requires a passport issued less than 10 years before the day you enter.");
            if (r.issueOk === false && !r.need) return '<p class="err">' + (T.fail ? T.fail(r.label) : r.label + ": fails.") + note + "</p>";
            if (r.ok === null) return '<p class="meta">' + (T.skip ? T.skip(r.label) : r.label + ": enter a departure date to check this rule.") + "</p>";
            return '<p class="' + (r.ok ? "ok" : "err") + '">' + (T.row ? T.row(r.label, r.ok, T.fmt ? T.fmt(r.need) : r.need) :
              r.label + ": " + (r.ok ? "passes" : "fails") + ". The passport must be valid until " + r.need + " or later.") + note + "</p>";
          }).join("") + next(rules[1].issueOk === false);
        } catch (e) {
          out.innerHTML = "";
          out.appendChild(Object.assign(document.createElement("p"), { className: "err", textContent: e.message })).setAttribute("data-no-result", "");
        }
      }

      [expiry, arrive, depart, issue].forEach(function (el) { el.addEventListener("input", update); });
      out.innerHTML = '<p class="meta" data-no-result>' + (T.start || "Enter your passport expiry date and your arrival date to start.") + "</p>";
    });
  }
})();
