// Day-plan export (Bfd2023): reads the plan JSON next to the buttons, builds an .ics (iPhone/desktop calendars) and a Notes-ready text, also sent to a travel partner.
(function (root) {
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
  function esc(s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
  function mins(t) { var m = /^(\d{1,2}):(\d{2})$/.exec(t || ""); return m ? +m[1] * 60 + +m[2] : null; }
  function hm(m) { return pad(Math.floor(m / 60) % 24) + pad(m % 60) + "00"; }
  function fold(line) { var out = [], s = line; while (s.length > 74) { out.push(s.slice(0, 74)); s = " " + s.slice(74); } out.push(s); return out.join("\r\n"); }
  function dateLabel(d) { return d.toDateString(); }
  function appLine(plan) { return "Plan it in NomadSwipe: https://nomadswipe.com/go/app/ics/" + plan.slug; }

  function stopLine(s) { return "- " + (s.time ? s.time + " " : "") + s.place + (s.addr ? ", " + s.addr : ""); }

  // plan: {slug, title, weekday, days: [{label, stops: [{time, place, addr}], note}]}; start: Date (first day); now: Date
  function buildIcs(plan, start, now) {
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NomadSwipe//Day plan//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:" + esc(plan.title)];
    var stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    plan.days.forEach(function (day, i) {
      var d = addDays(start, i), stops = day.stops || [];
      var timed = stops.filter(function (s) { return mins(s.time) !== null; });
      if (!timed.length) {
        L.push("BEGIN:VEVENT", "UID:" + plan.slug + "-d" + (i + 1) + "@nomadswipe.com", "DTSTAMP:" + stamp,
          "DTSTART;VALUE=DATE:" + ymd(d), "DTEND;VALUE=DATE:" + ymd(addDays(d, 1)),
          "SUMMARY:" + esc(day.label), "DESCRIPTION:" + esc(stops.map(stopLine).concat(day.note || []).join("\n") + "\nFrom https://nomadswipe.com/alternatives/" + plan.slug + ".html\n" + appLine(plan)), "END:VEVENT");
        return;
      }
      timed.forEach(function (s, j) {
        var a = mins(s.time), next = j + 1 < timed.length ? mins(timed[j + 1].time) : null;
        var b = next !== null && next > a ? next : a + 60;
        L.push("BEGIN:VEVENT", "UID:" + plan.slug + "-d" + (i + 1) + "-s" + (j + 1) + "@nomadswipe.com", "DTSTAMP:" + stamp,
          "DTSTART:" + ymd(d) + "T" + hm(a), "DTEND:" + ymd(addDays(d, Math.floor(b / 1440))) + "T" + hm(b % 1440),
          "SUMMARY:" + esc(s.place), "LOCATION:" + esc(s.addr || s.place),
          "DESCRIPTION:" + esc(day.label + "\nFrom https://nomadswipe.com/alternatives/" + plan.slug + ".html\n" + appLine(plan)), "END:VEVENT");
      });
    });
    L.push("END:VCALENDAR");
    return L.map(fold).join("\r\n") + "\r\n";
  }

  function buildNotes(plan, start, sent) {
    var out = [plan.title, ""];
    plan.days.forEach(function (day, i) {
      out.push(day.label + (start ? " (" + dateLabel(addDays(start, i)) + ")" : ""));
      out.push.apply(out, (day.stops || []).map(stopLine));
      if (day.note) out.push(day.note);
      out.push("");
    });
    out.push("https://nomadswipe.com/alternatives/" + plan.slug + ".html" + (sent ? "?utm_source=share_sheet" : ""), appLine(plan));
    return out.join("\n");
  }

  // Share sheet with the whole plan, else copy. A cancelled share is not an error and not a copy.
  function sendPlan(nav, title, text, copy, ev) {
    function byCopy() { ev("copy"); copy(text); }
    if (typeof nav.share !== "function") return Promise.resolve(byCopy());
    ev("native");
    return Promise.resolve(nav.share({ title: title, text: text })).catch(function (e) { if (!e || e.name !== "AbortError") byCopy(); });
  }

  if (typeof module !== "undefined" && module.exports) { module.exports = { buildIcs: buildIcs, buildNotes: buildNotes, sendPlan: sendPlan, nextWeekday: nextWeekday }; return; }

  // The next date on that weekday (0 = Sunday), never today. A plan fitted to set weekdays names one; the rest start on a Saturday.
  function nextWeekday(day, from) { var d = from ? new Date(from) : new Date(); d.setDate(d.getDate() + ((day - d.getDay() + 7) % 7 || 7)); return d; }
  function track(method, slug) { if (root.gtag) root.gtag("event", "plan_export", { method: method, page: slug }); }
  function init() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-ns-plan]"), function (box) {
      var plan; try { plan = JSON.parse(box.querySelector("[data-plan-json]").textContent); } catch (e) { return; }
      var input = box.querySelector("[data-plan-start]"), msg = box.querySelector("[data-plan-msg]");
      var first = plan.weekday === undefined ? 6 : plan.weekday, s = nextWeekday(first); input.value = s.getFullYear() + "-" + pad(s.getMonth() + 1) + "-" + pad(s.getDate());
      function start() { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.value); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : nextWeekday(first); }
      box.querySelector("[data-plan-ics]").addEventListener("click", function () {
        var a = document.createElement("a");
        a.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(buildIcs(plan, start(), new Date()));
        a.download = plan.slug + ".ics"; document.body.appendChild(a); a.click(); a.remove();
        msg.textContent = "Calendar file ready: open it to add the stops."; track("ics", plan.slug);
      });
      function copy(text, done) {
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, fallback); } else { fallback(); }
        function fallback() { var t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try { if (!document.execCommand("copy")) throw 0; done(); } catch (e) { msg.textContent = "Copy failed: select the table text instead."; } t.remove(); }
      }
      box.querySelector("[data-plan-notes]").addEventListener("click", function () {
        copy(buildNotes(plan, start()), function () { msg.textContent = "Copied. Paste it into Notes or any app."; track("notes", plan.slug); });
      });
      var send = box.querySelector("[data-plan-send]");
      if (send) send.addEventListener("click", function () {
        msg.textContent = "";
        sendPlan(navigator, plan.title, buildNotes(plan, start(), true), function (text) {
          copy(text, function () { msg.textContent = "Copied. Paste it into a message to your travel partner."; });
        }, function (method) { if (root.gtag) root.gtag("event", "share_tap", { page_type: "plan", method: method, page: plan.slug, transport_type: "beacon" }); });
      });
      box.hidden = false;
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(this);
