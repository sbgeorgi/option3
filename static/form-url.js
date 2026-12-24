/* Tool inputs in the address, the way jet-lag.js does it: restore(fields) reads ?name=value on load, keep(fields) writes them with replaceState on change.
   fields = {name: select | number, date or time input | list of radios or checkboxes}. A query value is used only when the field already allows it, and is only ever assigned to .value or .checked. */
(function (root) {
  function allowed(el, v) {
    if (el.tagName === "SELECT") return Array.prototype.some.call(el.options, function (o) { return o.value === v; });
    if (el.type === "date") return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
    if (el.type === "time") return /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
    if (el.type !== "number" || !/^\d{1,9}(\.\d{1,6})?$/.test(v)) return false;
    var n = Number(v), min = parseFloat(el.min), max = parseFloat(el.max), step = parseFloat(el.step);
    if (n < min || n > max) return false;
    var k = step > 0 ? (n - (min || 0)) / step : 0;
    return Math.abs(k - Math.round(k)) < 1e-6;
  }

  function restore(fields) {
    var q = new URLSearchParams(root.location.search), done = false;
    Object.keys(fields).forEach(function (name) {
      var el = fields[name], v = q.get(name);
      if (v === null) return;
      if (el.tagName) {
        if (allowed(el, v)) { el.value = v; done = true; }
        return;
      }
      var list = Array.prototype.slice.call(el), want = v.split(",").filter(Boolean);
      var hit = list.filter(function (b) { return want.indexOf(b.value) >= 0; });
      if ((want.length && !hit.length) || (list[0].type === "radio" && hit.length !== 1)) return;
      list.forEach(function (b) { b.checked = hit.indexOf(b) >= 0; });
      done = true;
    });
    return done;
  }

  function query(fields) {
    var q = new URLSearchParams(root.location.search); // other parameters (utm) stay
    Object.keys(fields).forEach(function (name) {
      var el = fields[name];
      if (!el.tagName) q.set(name, Array.prototype.filter.call(el, function (b) { return b.checked; }).map(function (b) { return b.value; }).join(","));
      else if (!el.unpicked && allowed(el, el.value) && !(el.closest && el.closest("[hidden]"))) q.set(name, el.value);
      else q.delete(name);
    });
    return q.toString();
  }

  // The page address for the fields as they stand now (for the result QR, before "change" has written it).
  function url(fields) {
    var l = root.location, s = query(fields);
    return l.origin + l.pathname + (s ? "?" + s : "") + l.hash;
  }

  function keep(fields) { // call after the page's own listeners, so dependent fields are rebuilt before they are read
    function write() {
      var s = query(fields);
      try { root.history.replaceState(null, "", (s ? "?" + s : root.location.pathname) + root.location.hash); } catch (e) {} // Safari caps the call rate
    }
    Object.keys(fields).forEach(function (name) {
      var el = fields[name];
      // change only: analytics counts every history change as a page view, so no write per keystroke
      Array.prototype.forEach.call(el.tagName ? [el] : el, function (x) { x.addEventListener("change", write); });
    });
  }

  var api = { allowed: allowed, restore: restore, keep: keep, url: url };
  if (root.location) root.FormURL = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : {});
