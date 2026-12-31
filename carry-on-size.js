// Carry-on size checker: your bag against each airline's published cabin bag and personal item limits.
// Data: data/carry-on-limits.json (figures copied from each airline's own page, dated per airline).
(function () {
  "use strict";

  var CM_PER_IN = 2.54, LB_PER_KG = 2.20462262185, EPS = 1e-9;

  function r6(x) { return Math.round(x * 1e6) / 1e6; } // drop float noise so "exactly at the limit" stays exactly at the limit
  function toUnit(v, from, to) { return from === to ? v : r6(from === "in" ? v * CM_PER_IN : v / CM_PER_IN); }
  function toWeight(v, from, to) { return from === to ? v : r6(from === "lb" ? v / LB_PER_KG : v * LB_PER_KG); }

  // bag = { dims: [a, b, c], unit: "cm"|"in", weight: number|null, wunit: "kg"|"lb" }
  // limit = { d: [x, y, z]|null, u: "cm"|"in", sum: number|null, w: number|null, wu: "kg"|"lb"|null }
  // Sides are compared longest to longest, so the bag may be measured in any orientation.
  // status: "pass" | "size" (a side or the sum is too big) | "weight" | "pass-size-only" (limit has a weight, none entered) | "none" (no limit published)
  function fit(bag, limit) {
    if (!limit) return { status: "none" };
    var r = core(bag, limit); // limit.alt: the same size as the airline also prints it in the other unit (altu, cm when absent); a bag that fits either way passes
    if (r.status === "size" && limit.alt) r = core(bag, Object.assign({}, limit, { d: limit.alt, u: limit.altu || "cm", sum: null, exact: true }));
    return r;
  }

  function core(bag, limit) {
    var dims = bag.dims.map(function (v) { return toUnit(v, bag.unit, limit.u); }).sort(function (a, b) { return b - a; });
    if (limit.d) {
      var lim = limit.d.slice().sort(function (a, b) { return b - a; });
      // Airlines round their inch figures to 0.1 in (55 cm is sold as 21.7 in), so an inch bag may use the rounded limit. Not for alt: there the airline prints both units itself.
      var slack = function (v) { return bag.unit === "in" && limit.u === "cm" && !limit.exact ? Math.max(v, r6(Math.round(v / CM_PER_IN * 10) / 10 * CM_PER_IN)) : v; };
      for (var i = 0; i < 3; i++) if (dims[i] > slack(lim[i]) + EPS) return { status: "size" };
    }
    if (limit.sum != null && r6(dims[0] + dims[1] + dims[2]) > limit.sum + EPS) return { status: "size" };
    if (limit.w != null) {
      if (bag.weight == null || isNaN(bag.weight)) return { status: "pass-size-only" };
      if (toWeight(bag.weight, bag.wunit, limit.wu) > limit.w + EPS) return { status: "weight" };
    }
    return { status: "pass" };
  }

  function fmt(l) {
    var s = l.d ? l.d.join(" x ") + " " + l.u + (l.alt ? " (" + l.alt.join(" x ") + " " + (l.altu || "cm") + ")" : "") : "length + width + height up to " + l.sum + " " + l.u;
    if (l.d && l.sum != null) s += ", sum up to " + l.sum + " " + l.u;
    return s + (l.w != null ? ", " + l.w + " " + l.wu : "");
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { fit: fit, fmt: fmt, toUnit: toUnit, toWeight: toWeight };

  if (typeof document === "undefined") return;
  document.addEventListener("DOMContentLoaded", function () {
    var $ = function (id) { return document.getElementById(id); };
    var res = $("result"), data = null;
    var MSG = { pass: "Fits", size: "Too big", weight: "Too heavy", "pass-size-only": "Size fits, enter weight", none: "No size published" };

    function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
    function cell(l, bag) {
      var td = el("td"), r;
      if (!l) { td.appendChild(el("span", "No size published on the page", "co-n")); return td; }
      r = fit(bag, l);
      td.appendChild(el("strong", (r.status === "pass" ? "✓ " : r.status === "pass-size-only" ? "~ " : "✗ ") + MSG[r.status], "co-" + r.status));
      td.appendChild(el("span", fmt(l), "co-l"));
      if (l.note) td.appendChild(el("span", l.note, "co-l"));
      return td;
    }

    function render() {
      if (!data) return;
      var dims = ["co-l", "co-w", "co-h"].map(function (i) { return parseFloat($(i).value); }), wv = parseFloat($("co-kg").value);
      res.replaceChildren();
      if (dims.some(function (v) { return !(v > 0 && v < 300); })) { res.appendChild(el("p", "Enter length, width and height of your bag, packed, with wheels and handles.", "err")).setAttribute("data-no-result", ""); return; }
      var bag = { dims: dims, unit: $("co-u").value, weight: wv > 0 ? wv : null, wunit: $("co-wu").value };
      var tbl = el("table", null, "jl-t co-t"), cap = el("caption", "Your bag against " + data.airlines.length + " airlines"), n = 0;
      tbl.appendChild(cap);
      var hr = el("tr"); ["Airline", "Cabin bag", "Personal item (under the seat)", "Official page, checked"].forEach(function (h) { var th = el("th", h); th.scope = "col"; hr.appendChild(th); });
      var th = el("thead"); th.appendChild(hr); tbl.appendChild(th);
      var tb = el("tbody");
      data.airlines.forEach(function (a) {
        var tr = el("tr"), t0 = el("th", a.name); t0.scope = "row"; tr.appendChild(t0);
        tr.appendChild(cell(a.cabin, bag)); tr.appendChild(cell(a.personal, bag));
        if (fit(bag, a.cabin).status.indexOf("pass") === 0) n++;
        var td = el("td"), link = el("a", "baggage page"); link.href = a.url; link.rel = "noopener"; link.target = "_blank";
        td.appendChild(link); td.appendChild(el("span", a.verified, "co-l")); tr.appendChild(td); tb.appendChild(tr);
      });
      tbl.appendChild(tb);
      res.appendChild(el("p", "Your bag fits the cabin bag limit on " + n + " of " + data.airlines.length + " airlines.", "ok"));
      res.appendChild(tbl);
    }

    // A US visitor types 22, 14, 9: start on inches and pounds there. A box the browser refilled, or may refill (Back), stays.
    var nav = performance.getEntriesByType("navigation")[0];
    if (!(nav && nav.type === "back_forward") && navigator.language === "en-US" && $("co-l").value === "55" && $("co-w").value === "40" && $("co-h").value === "20" && $("co-u").value === "cm") {
      $("co-l").value = 22; $("co-w").value = 14; $("co-h").value = 9; $("co-u").value = "in"; $("co-wu").value = "lb";
    }
    ["co-l", "co-w", "co-h", "co-kg", "co-u", "co-wu"].forEach(function (i) { $(i).addEventListener("input", render); });
    fetch("/data/carry-on-limits.json").then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) { data = j; render(); }).catch(function () { res.innerHTML = "<span data-no-result>The airline data did not load. Reload the page to try again.</span>"; });
  });
})();
