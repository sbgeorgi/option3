// Carry-on tiers from IATA Passengers Travelling with Lithium Batteries (revised for the 2026 Regulations):
// up to 100 Wh carry-on; over 100 up to 160 Wh: power banks forbidden, other spares need operator approval; over 160 Wh is not passenger baggage.
(function () {
  var LIMIT_OK = 100, LIMIT_APPROVAL = 160;

  // Wh from the Wh field when filled, else mAh x V / 1000. Returns null when nothing is entered.
  // shortcut: the Wh field overrides mAh and volts without a warning, reconsider if users mix them.
  function toWh(wh, mah, volt) {
    if (wh !== "") {
      var w = Number(wh);
      if (!(isFinite(w) && w > 0)) throw new Error("Enter a Wh rating above 0.");
      return w;
    }
    if (mah === "") return null; // the volts box starts filled in
    var m = Number(mah), v = Number(volt);
    if (!(m > 0 && v > 0 && isFinite(m) && isFinite(v))) throw new Error("Enter both mAh and volts above 0, or enter Wh.");
    return m * v / 1000;
  }

  function verdict(wh) {
    if (wh <= LIMIT_OK) return { tier: "ok", label: "Carry-on OK" };
    if (wh <= LIMIT_APPROVAL) return { tier: "approval", label: "Power bank: not allowed. Other spare battery: ask the airline" };
    return { tier: "no", label: "Not allowed as passenger baggage" };
  }

  var MSG = {
    ok: "For power banks, IATA limits you to two not exceeding 100 Wh. Do not recharge them from the aircraft.",
    approval: "IATA forbids power banks over 100 Wh. Other spare batteries in this range are carry-on only, two per device, with airline approval.",
    no: "Over 160 Wh must be prepared and carried as cargo under the IATA Dangerous Goods Regulations."
  };

  var api = { toWh: toWh, verdict: verdict };
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      // Optional per-language strings: the pt-BR page sets window.POWERBANK_I18N before this script runs.
      var T = Object.assign({
        labels: { ok: "Carry-on OK", approval: "Power bank: not allowed. Other spare battery: ask the airline", no: "Not allowed as passenger baggage" },
        msg: MSG,
        errs: {},
        empty: "Enter a Wh rating, or mAh and volts, to check it.",
        fmt: function (n) { return n; },
        next: 'Packing next? <a href="/packing-list.html">Make the list for your city</a>.'
      }, window.POWERBANK_I18N || {});
      var wh = document.getElementById("wh"), mah = document.getElementById("mah"), volt = document.getElementById("volt"), out = document.getElementById("result");

      function shareLine(t) { var b = document.getElementById("share"); if (b && b.setAttribute) b.setAttribute("data-share-line", t); }

      function update() {
        shareLine(""); // no stale line after a bad entry
        if (window.NSResultQR) NSResultQR(null);
        try {
          var w = toWh(wh.value, mah.value, volt.value);
          if (w === null) { out.innerHTML = '<p class="meta" data-no-result>' + T.empty + '</p>'; return; }
          var r = verdict(w);
          shareLine("Power bank " + T.fmt(Math.round(w * 100) / 100) + " Wh: " + (T.labels[r.tier] || r.label));
          out.innerHTML = '<p class="verdict' + (r.tier === "ok" ? " ok" : r.tier === "no" ? " err" : "") + '"><strong>' + (T.labels[r.tier] || r.label) + '</strong></p>' +
            "<p>" + T.fmt(Math.round(w * 100) / 100) + " Wh. " + T.msg[r.tier] + "</p><p>" + T.next + "</p>";
          if (window.NSResultQR) NSResultQR(window.FormURL ? FormURL.url({ wh: wh, mah: mah, volt: volt }) : location.href);
        } catch (e) {
          out.innerHTML = "";
          out.appendChild(Object.assign(document.createElement("p"), { className: "err", textContent: T.errs[e.message] || e.message })).setAttribute("data-no-result", "");
        }
      }

      wh.addEventListener("input", update);
      mah.addEventListener("input", update);
      volt.addEventListener("input", update);
      var f = { wh: wh, mah: mah, volt: volt };
      if (window.FormURL) { FormURL.restore(f); FormURL.keep(f); }
      update();
    });
  }
})();
