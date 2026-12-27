// Daylight planner: sunrise and sunset per day for a deck city. Runs in the browser, no API.
// Sunrise equation (NOAA/Wikipedia form), accurate to about a minute at these latitudes.
(function () {
  var CITIES = [
    ["athens", "Athens", 37.9838, 23.7275, "Europe/Athens"],
    ["barcelona", "Barcelona", 41.3874, 2.1686, "Europe/Madrid"],
    ["brussels", "Brussels", 50.8503, 4.3517, "Europe/Brussels"],
    ["buenos-aires", "Buenos Aires", -34.6037, -58.3816, "America/Argentina/Buenos_Aires"],
    ["chiang-mai", "Chiang Mai", 18.7883, 98.9853, "Asia/Bangkok"],
    ["chicago", "Chicago", 41.8781, -87.6298, "America/Chicago"],
    ["las-vegas", "Las Vegas", 36.1699, -115.1398, "America/Los_Angeles"],
    ["lisbon", "Lisbon", 38.7223, -9.1393, "Europe/Lisbon"],
    ["mexico-city", "Mexico City", 19.4326, -99.1332, "America/Mexico_City"],
    ["mobile", "Mobile, Alabama", 30.6954, -88.0399, "America/Chicago"],
    ["new-york-city", "New York City", 40.7128, -74.006, "America/New_York"],
    ["porto", "Porto", 41.1579, -8.6291, "Europe/Lisbon"],
    ["tucson", "Tucson", 32.2226, -110.9747, "America/Phoenix"],
    ["vienna", "Vienna", 48.2082, 16.3738, "Europe/Vienna"]
  ];
  var RAD = Math.PI / 180, MAX_DAYS = 31;

  // Returns {rise, set} as epoch ms, or {polar: "day"|"night"}.
  function sunTimes(y, m, d, lat, lon) {
    var n = Date.UTC(y, m - 1, d, 12) / 86400000 + 2440587.5 - 2451545.0;
    var js = n - lon / 360;
    var M = (357.5291 + 0.98560028 * js) % 360;
    var C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
    var L = (M + C + 180 + 102.9372) % 360;
    var jt = 2451545.0 + js + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * L * RAD);
    var sd = Math.sin(L * RAD) * Math.sin(23.4397 * RAD), cd = Math.cos(Math.asin(sd));
    var cw = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sd) / (Math.cos(lat * RAD) * cd);
    if (cw < -1) return { polar: "day" };
    if (cw > 1) return { polar: "night" };
    var w = Math.acos(cw) / RAD / 360, ms = function (j) { return (j - 2440587.5) * 86400000; };
    return { rise: ms(jt - w), set: ms(jt + w) };
  }

  function hm(ms, tz) {
    return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(ms));
  }
  function dur(ms) {
    var mins = Math.round(ms / 60000);
    return Math.floor(mins / 60) + " h " + String(mins % 60).padStart(2, "0") + " min";
  }
  function iso(dt) { return dt.toISOString().slice(0, 10); }
  function parse(s) { var p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return p ? new Date(Date.UTC(+p[1], +p[2] - 1, +p[3])) : null; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function rows(city, from, to) {
    var out = [], c = CITIES.filter(function (x) { return x[0] === city; })[0];
    if (!c || !from || !to || to < from) return null;
    for (var t = from.getTime(), i = 0; t <= to.getTime() && i < MAX_DAYS; t += 86400000, i++) {
      var dt = new Date(t), s = sunTimes(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate(), c[2], c[3]);
      out.push({ date: iso(dt), s: s });
    }
    return { c: c, days: out };
  }

  function render(r) {
    var tz = r.c[4], longest = null, shortest = null;
    var body = r.days.map(function (d) {
      if (d.s.polar) return "<tr><td>" + d.date + "</td><td colspan=3>" + (d.s.polar === "day" ? "Sun does not set" : "Sun does not rise") + "</td></tr>";
      var len = d.s.set - d.s.rise;
      if (!longest || len > longest.len) longest = { d: d.date, len: len };
      if (!shortest || len < shortest.len) shortest = { d: d.date, len: len };
      return "<tr><td>" + d.date + "</td><td>" + hm(d.s.rise, tz) + "</td><td>" + hm(d.s.set, tz) + "</td><td>" + dur(len) + "</td></tr>";
    }).join("");
    var first = r.days[0].s, tip = first.polar ? "" :
      "<p><strong>Plan outdoor stops between " + hm(first.rise + 3600000, tz) + " and " + hm(first.set - 3600000, tz) +
      "</strong> on " + r.days[0].date + ": that leaves an hour of light at each end for getting there and back. Golden hour for photos starts around " + hm(first.set - 3600000, tz) + ".</p>";
    var span = longest && shortest && longest.len - shortest.len >= 60000 ? "<p class=meta>Longest day in your dates: " + longest.d + " (" + dur(longest.len) + "). Shortest: " + shortest.d + " (" + dur(shortest.len) + ").</p>" : "";
    return "<h3>Daylight in " + esc(r.c[1]) + "</h3>" + tip + span +
      "<div class=table-wrap><table><thead><tr><th>Date</th><th>Sunrise</th><th>Sunset</th><th>Daylight</th></tr></thead><tbody>" + body + "</tbody></table></div>" +
      "<p class=meta>Times are local to " + esc(r.c[1]) + " (" + esc(tz) + "), daylight saving included. Shown for up to " + MAX_DAYS + " days.</p>";
  }

  if (typeof document === "undefined") { module.exports = { sunTimes: sunTimes, rows: rows, CITIES: CITIES }; return; }

  var form = document.getElementById("dl-form"), sel = document.getElementById("dl-city"),
    f = document.getElementById("dl-from"), t = document.getElementById("dl-to"), out = document.getElementById("result"),
    share = document.getElementById("share"), shareRow = document.getElementById("share-row");
  CITIES.forEach(function (c) { var o = document.createElement("option"); o.value = c[0]; o.textContent = c[1]; sel.appendChild(o); });
  var q = new URLSearchParams(location.search), today = new Date(), start = parse(q.get("from")) || new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  sel.value = q.get("city") && CITIES.some(function (c) { return c[0] === q.get("city"); }) ? q.get("city") : "lisbon";
  f.value = iso(start);
  t.value = iso(parse(q.get("to")) || new Date(start.getTime() + 6 * 86400000));
  var chose = CITIES.some(function (c) { return c[0] === q.get("city"); }); // the default city is not a pick
  function link() { window.NSDest && NSDest.apply(chose ? sel.value : ""); } // ?d= on the store links; no-op without a deck
  function run(push) {
    link();
    var r = rows(sel.value, parse(f.value), parse(t.value));
    out.innerHTML = r ? render(r) : "<p data-no-result>Pick a city and an end date on or after the start date.</p>";
    var q = "?city=" + sel.value + "&from=" + f.value + "&to=" + t.value;
    if (push && r) history.replaceState(null, "", q);
    shareRow.hidden = !r;
    window.NSResultQR && NSResultQR(r && chose ? location.origin + location.pathname + q : null, true);
    if (r) {
      share.setAttribute("data-share-url", location.origin + location.pathname + q); // the default dates are not in the address
      share.setAttribute("data-share-line", "Daylight hours in " + r.c[1]);
    }
  }
  sel.addEventListener("change", function () { chose = true; link(); });
  form.addEventListener("submit", function (e) { e.preventDefault(); chose = true; run(true); });
  run(false);
})();
