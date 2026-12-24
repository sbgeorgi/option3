// Schengen calculator: "Add reminders to my calendar" downloads an .ics with 30-, 7- and 1-day reminders before the planned
// exit of the current or next trip. Built in the browser from the dates already on the page: no account, no server (B2a9254).
(function () {
  var PLAY = "https://nomadswipe.com/go/app/ics/schengen-ics";
  var DAY = 86400000;

  function ymd(n) { return new Date(n * DAY).toISOString().slice(0, 10).replace(/-/g, ""); }
  function num(iso) { var t = Date.parse(iso + "T00:00:00Z"); return isNaN(t) ? null : Math.round(t / DAY); }

  // The exit date to remind about: the earliest trip exit after that day, null when no trip ends that late.
  function nextExit(trips, today) {
    var day = num(today), best = null;
    if (day === null) return null;
    trips.forEach(function (t) { var x = num(t.exit); if (x !== null && x > day && (best === null || x < best)) best = x; });
    return best;
  }

  // Which reminders are still ahead on `today`; "Check as of" can be a past or future date, so it does not decide this.
  function ahead(exitDay, today) { return [30, 7, 1].filter(function (before) { return exitDay - before >= num(today); }); }

  // RFC 5545: lines over 75 octets (UTF-8 bytes, not characters) continue on the next line after a space.
  function fold(line) {
    var out = "", n = 0;
    Array.from(line).forEach(function (ch) {
      var p = ch.codePointAt(0), bytes = p < 128 ? 1 : p < 2048 ? 2 : p < 65536 ? 3 : 4;
      if (n + bytes > 75) { out += "\r\n "; n = 1; }
      out += ch; n += bytes;
    });
    return out;
  }

  // A translated page passes its own words as SCHENGEN_I18N.ics = { button, summary, check, plan, alarm }.
  var EN = {
    button: function (left) { return "Add exit reminders to my calendar (" + left.join(", ").replace(/, (?=\d+$)/, " and ") + " day" + (left.length === 1 ? "" : "s") + " before)"; },
    summary: function (before, date) { return "Schengen: " + before + " day" + (before === 1 ? "" : "s") + " until your planned exit (" + date + ")"; },
    check: "Check your 90/180 days at https://nomadswipe.com/schengen-calculator.html",
    plan: "Plan where to go next: ",
    alarm: function (before) { return "Schengen exit in " + before + " day" + (before === 1 ? "" : "s"); },
    gcal: function (before) { return "Add the " + before + "-day reminder to Google Calendar"; }
  };
  // RFC 5545 TEXT values escape backslash, semicolon and comma.
  function esc(s) { return s.replace(/[\\;,]/g, "\\$&"); }

  // The words end in the bare calculator address; resultLink (the same calculator with these stays filled in) takes its place.
  function withResult(check, resultLink) { return resultLink ? check.replace(/https:\/\/nomadswipe\.com\/\S+/, resultLink) : check; }

  // One all-day VEVENT per reminder still ahead, each with a morning alarm.
  function ics(exitDay, today, stamp, words, resultLink) {
    var W = words || EN;
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NomadSwipe//Schengen reminders//EN", "CALSCALE:GREGORIAN"];
    ahead(exitDay, today).forEach(function (before) {
      var at = exitDay - before;
      lines.push("BEGIN:VEVENT", "UID:schengen-" + ymd(exitDay) + "-" + before + "@nomadswipe.com", "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + ymd(at), "DTEND;VALUE=DATE:" + ymd(at + 1),
        "SUMMARY:" + esc(W.summary(before, ymd(exitDay))),
        "DESCRIPTION:" + esc(withResult(W.check, resultLink)) + "\\n" + esc(W.plan) + PLAY,
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + esc(W.alarm(before)),
        "TRIGGER;RELATED=START:PT9H", "END:VALARM", "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  function save(text, name) {
    var url = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
    var a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // Android cannot import an .ics file, so it also gets Google Calendar's "new event" page. start/end: YYYYMMDD or YYYYMMDDTHHMMSSZ.
  function gcalUrl(title, start, end, details) {
    return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(title) +
      "&dates=" + start + "/" + end + "&details=" + encodeURIComponent(details);
  }
  // null off Android. A button, not a link: Analytics records the address of clicked outbound links, and this one holds travel dates.
  function gcalButton(label, url, event) {
    if (!/Android/.test((typeof navigator !== "undefined" && navigator.userAgent) || "")) return null;
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.onclick = function () {
      window.open(url, "_blank", "noopener");
      if (window.gtag) window.gtag("event", event);
    };
    return b;
  }

  var api = { nextExit: nextExit, ahead: ahead, ics: ics, fold: fold, save: save, gcalUrl: gcalUrl, gcalButton: gcalButton };
  if (typeof window !== "undefined") window.NSIcs = api; // jet-lag.js writes its calendar file with fold and save
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  document.addEventListener("schengen:result", function (e) {
    // A plan over the limit gets no reminders: they would point at an exit date that is already too late.
    if (e.detail.result.violation) return;
    var now = new Date(), today = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    var out = document.getElementById("result"), exit = nextExit(e.detail.trips, today), left = exit === null ? [] : ahead(exit, today);
    if (!out || !left.length) return;
    var words = (typeof window !== "undefined" && window.SCHENGEN_I18N && window.SCHENGEN_I18N.ics) || EN;
    var link = e.detail.resultLink;
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = words.button(left);
    b.onclick = function () {
      var stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
      save(ics(exit, today, stamp, words, link), "schengen-reminders.ics");
      if (window.gtag) window.gtag("event", "schengen_ics_download");
    };
    out.appendChild(b);
    var before = left.indexOf(7) < 0 ? 1 : 7, at = exit - before;
    var page = function (check) { return gcalUrl(words.summary(before, ymd(exit)), ymd(at), ymd(at + 1), check + "\n" + words.plan + PLAY); };
    var url = page(withResult(words.check, link));
    // A long trip log would make an address Google refuses; then the event links the empty calculator.
    var g = gcalButton((words.gcal || EN.gcal)(before), url.length > 2000 ? page(words.check) : url, "schengen_gcal_open");
    if (g) out.appendChild(g);
  });
})();
