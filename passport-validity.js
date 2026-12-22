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

  // One result per rule. `need` is the latest expiry date that still passes; `ok` is null when the rule needs a date not yet entered.
  function check(expiry, arrival, departure) {
    if (!valid(expiry)) throw new Error(T.errExpiry || "Enter a valid passport expiry date.");
    if (!valid(arrival)) throw new Error(T.errArrival || "Enter a valid arrival date.");
    if (departure && !valid(departure)) throw new Error(T.errDeparture || "Enter a valid departure date.");
    if (departure && departure < arrival) throw new Error(T.errOrder || "The departure date is before the arrival date.");
    var rules = [
      { id: "arrival", label: L.arrival || "Valid on arrival", need: arrival },
      { id: "schengen", label: L.schengen || "Schengen area: valid 3 months after departure", need: departure ? addMonths(departure, 3) : null },
      { id: "six", label: L.six || "Valid 6 months after arrival", need: addMonths(arrival, 6) }
    ];
    rules.forEach(function (r) { r.ok = r.need ? expiry >= r.need : null; });
    return rules;
  }

  var api = { valid: valid, addMonths: addMonths, check: check };
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      var expiry = document.getElementById("expiry"), arrive = document.getElementById("arrive"),
        depart = document.getElementById("depart"), out = document.getElementById("result");

      function update() {
        try {
          var rules = check(expiry.value, arrive.value, depart.value);
          out.innerHTML = rules.map(function (r) {
            if (r.ok === null) return '<p class="meta">' + (T.skip ? T.skip(r.label) : r.label + ": enter a departure date to check this rule.") + "</p>";
            return '<p class="' + (r.ok ? "ok" : "err") + '">' + (T.row ? T.row(r.label, r.ok, T.fmt ? T.fmt(r.need) : r.need) :
              r.label + ": " + (r.ok ? "passes" : "fails") + ". The passport must be valid until " + r.need + " or later.") + "</p>";
          }).join("");
        } catch (e) {
          out.innerHTML = "";
          out.appendChild(Object.assign(document.createElement("p"), { className: "err", textContent: e.message }));
        }
      }

      [expiry, arrive, depart].forEach(function (el) { el.addEventListener("input", update); });
      out.innerHTML = '<p class="meta">' + (T.start || "Enter your passport expiry date and your arrival date to start.") + "</p>";
    });
  }
})();
