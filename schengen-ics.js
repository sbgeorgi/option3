// Schengen calculator: "Add reminders to my calendar" downloads an .ics with 30-, 7- and 1-day reminders before the planned
// exit of the current or next trip. Built in the browser from the dates already on the page: no account, no server (B2a9254).
(function () {
  var PLAY = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&utm_source=nomadswipe.com&utm_medium=ics&utm_content=schengen-ics";
  var DAY = 86400000;

  function ymd(n) { return new Date(n * DAY).toISOString().slice(0, 10).replace(/-/g, ""); }
  function num(iso) { var t = Date.parse(iso + "T00:00:00Z"); return isNaN(t) ? null : Math.round(t / DAY); }

  // The exit date to remind about: the earliest trip exit on or after asOf, null when no trip ends that late.
  function nextExit(trips, asOf) {
    var day = num(asOf), best = null;
    if (day === null) return null;
    trips.forEach(function (t) { var x = num(t.exit); if (x !== null && x >= day && (best === null || x < best)) best = x; });
    return best;
  }

  // One all-day VEVENT per reminder still in the future (relative to asOf), each with a morning alarm.
  function ics(exitDay, asOf, stamp) {
    var day = num(asOf), lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NomadSwipe//Schengen reminders//EN", "CALSCALE:GREGORIAN"];
    [30, 7, 1].forEach(function (before) {
      var at = exitDay - before;
      if (day !== null && at < day) return;
      lines.push("BEGIN:VEVENT", "UID:schengen-" + ymd(exitDay) + "-" + before + "@nomadswipe.com", "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + ymd(at), "DTEND;VALUE=DATE:" + ymd(at + 1),
        "SUMMARY:Schengen: " + before + " day" + (before === 1 ? "" : "s") + " until your planned exit (" + ymd(exitDay) + ")",
        "DESCRIPTION:Check your 90/180 days at https://nomadswipe.com/schengen-calculator.html\\nPlan where to go next: " + PLAY,
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Schengen exit in " + before + " day" + (before === 1 ? "" : "s"),
        "TRIGGER;RELATED=START:PT9H", "END:VALARM", "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.join("\r\n") + "\r\n";
  }

  var api = { nextExit: nextExit, ics: ics };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  document.addEventListener("schengen:result", function (e) {
    var out = document.getElementById("result"), exit = nextExit(e.detail.trips, e.detail.asOf);
    if (!out || exit === null || exit - 1 < num(e.detail.asOf)) return;
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = "Add exit reminders to my calendar (30, 7 and 1 day before)";
    b.onclick = function () {
      var stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
      var url = URL.createObjectURL(new Blob([ics(exit, e.detail.asOf, stamp)], { type: "text/calendar" }));
      var a = Object.assign(document.createElement("a"), { href: url, download: "schengen-reminders.ics" });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      if (window.gtag) window.gtag("event", "schengen_ics_download");
    };
    out.appendChild(b);
  });
})();
