// eSIM data need: trip days x GB a day for a usage profile, rounded up to whole GB to buy.
// Planning figures, not carrier data. The rates are exact in binary (0.5, 1, 3), so totals have no float drift.
(function () {
  var PROFILES = { light: 0.5, normal: 1, heavy: 3 }, MAX_DAYS = 365;

  // Throws a user-facing message for bad input; returns { days, rate, total, buy } in GB otherwise.
  function need(days, profile) {
    var n = Number(days);
    if (!Number.isInteger(n) || n < 1 || n > MAX_DAYS) throw new Error("Enter whole trip days from 1 to " + MAX_DAYS + ".");
    if (!Object.prototype.hasOwnProperty.call(PROFILES, profile)) throw new Error("Pick a daily data profile.");
    var total = n * PROFILES[profile];
    return { days: n, rate: PROFILES[profile], total: total, buy: Math.ceil(total) };
  }

  function init() {
    var form = document.getElementById("esim-form"), out = document.getElementById("days"), box = document.getElementById("result");
    if (!form || !out || !box) return;
    // Optional per-language strings: the pt-BR page sets window.ESIM_I18N before this script runs. English is the default.
    var T = Object.assign({
      errs: {},
      buy: function (r) { return "Buy at least " + r.buy + " GB"; },
      detail: function (r) { return r.days + " days x " + r.rate + " GB a day = " + r.total + " GB needed"; }
    }, (typeof window !== "undefined" && window.ESIM_I18N) || {});
    function render() {
      var picked = form.querySelector("input[name=profile]:checked"), p = document.createElement("p");
      box.textContent = "";
      try {
        var r = need(out.value, picked ? picked.value : "");
        p.className = "ok";
        p.textContent = T.buy(r);
        var detail = document.createElement("p");
        detail.textContent = T.detail(r);
        box.append(p, detail);
        if (window.NSResultQR) NSResultQR(window.FormURL ? FormURL.url({ days: out, profile: form.querySelectorAll("input[name=profile]") }) : location.href);
      } catch (e) {
        p.className = "err";
        p.textContent = T.errs[e.message] || e.message;
        p.setAttribute("data-no-result", "");
        box.append(p);
        if (window.NSResultQR) NSResultQR(null);
      }
    }
    form.addEventListener("input", render);
    form.addEventListener("change", render);
    form.addEventListener("submit", function (e) { e.preventDefault(); render(); });
    if (window.FormURL) {
      var f = { days: out, profile: form.querySelectorAll("input[name=profile]") };
      if (FormURL.restore(f) && out.value) render();
      FormURL.keep(f);
    }
  }

  if (typeof module !== "undefined") module.exports = { need: need, PROFILES: PROFILES };
  if (typeof document !== "undefined") init();
})();
