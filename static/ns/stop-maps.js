/* Per-stop "Apple Maps" / "Google Maps" links. Used by /t/ (shared trip) and /trip-card/. */
(function (root) {
  function num(v) { v = v === null || typeof v === 'string' && v.trim() === '' ? NaN : Number(v); return isFinite(v) ? v : null; }
  function coords(s) {
    var la = num(s && s.lat), ln = num(s && s.lng);
    return la === null || ln === null || Math.abs(la) > 90 || Math.abs(ln) > 180 ? null : la + ',' + ln;
  }
  function appleUrl(s) { var c = coords(s); return c && 'https://maps.apple.com/?q=' + c; }
  function googleUrl(s) { var c = coords(s); return c && 'https://www.google.com/maps/search/?api=1&query=' + c; }
  function appleFirst(ua) { return /iPhone|iPad|iPod|Macintosh|Mac OS X/.test(ua || ''); }
  // stops: [{name, lat, lng}]; places (optional): [{name, photo, category}] adds a photo and, on English pages, the type.
  // Builds DOM with textContent only (names are never parsed as HTML).
  function render(el, stops, ua, places) {
    var n = 0, info = {}, en = /^en/.test((document.documentElement || {}).lang || 'en');
    (places || []).forEach(function (p) { if (p && p.name && !info['$' + p.name]) info['$' + p.name] = p; });
    (stops || []).forEach(function (s) {
      var a = appleUrl(s), g = googleUrl(s);
      if (!a || !s.name) return;
      var li = document.createElement('li'), nm = document.createElement('span');
      var p = info['$' + s.name] || {}, kind = en && typeof p.category === 'string' ? p.category.replace(/_/g, ' ') : '';
      if (/^https:\/\//.test(p.photo || '')) {
        var img = document.createElement('img');
        img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
        img.onerror = function () { this.remove(); };
        img.src = p.photo;
        li.appendChild(img);
      }
      nm.textContent = String(s.name) + (kind ? ' · ' + kind : '');
      li.appendChild(nm);
      (appleFirst(ua) ? [['Apple Maps', a], ['Google Maps', g]] : [['Google Maps', g], ['Apple Maps', a]]).forEach(function (l) {
        var link = document.createElement('a');
        link.href = l[1]; link.textContent = l[0]; link.target = '_blank'; link.rel = 'noopener';
        li.appendChild(link);
      });
      el.appendChild(li); n++;
    });
    if (el.parentNode) el.parentNode.hidden = !n;
    return n;
  }
  var api = { appleUrl: appleUrl, googleUrl: googleUrl, appleFirst: appleFirst, render: render };
  if (typeof module !== 'undefined') module.exports = api; else root.nsStopMaps = api;
})(this);
