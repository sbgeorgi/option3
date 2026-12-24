/* Share link for the passport checker; the rules are in /passport-validity.js. The link carries the arrival and departure dates only, never the passport dates.
   Loaded in <head> before consent.js, without defer: dates in an opened link leave the address before Analytics reads it. */
(function () {
  var KEYS = ["arrive", "depart"], q = new URLSearchParams(location.search), sent = {};
  var dirty = KEYS.concat("expiry", "issued").filter(function (k) { return q.has(k); });
  if (dirty.length) {
    dirty.forEach(function (k) { sent[k] = q.get(k); q.delete(k); });
    var s = q.toString();
    history.replaceState(null, "", location.pathname + (s ? "?" + s : "") + location.hash);
  }
  // The deferred form-url.js and share.js have run by now.
  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("share"), fields = {}, filled = false;
    if (!btn || !window.FormURL) return;
    KEYS.forEach(function (k) {
      var el = fields[k] = document.getElementById(k);
      if (sent[k] && FormURL.allowed(el, sent[k])) { el.value = sent[k]; filled = true; }
    });
    function link() { btn.setAttribute("data-share-url", FormURL.url(fields)); } // never written to the address bar
    KEYS.forEach(function (k) { fields[k].addEventListener("input", link); fields[k].addEventListener("change", link); });
    link();
    var hello = filled && document.getElementById("shared"); // share.js's line for a shared link
    if (hello) hello.textContent = /^pt/.test(document.documentElement.lang)
        ? "Datas da viagem preenchidas por um link compartilhado. Informe as datas do seu passaporte para conferir o seu."
        : "Trip dates filled in from a shared link. Enter your own passport dates to check yours.";
  });
})();
