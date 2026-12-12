// Public holidays in a trip: Nager.Date (MIT, no key) fetched in the browser, cached in localStorage per country+year for 1 day.
(function () {
  'use strict';
  var API = 'https://date.nager.at/api/v3/', TTL = 864e5, DAY = 864e5;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function dn(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? Math.floor(Date.parse(s + 'T00:00:00Z') / DAY) : null; } // UTC day number
  function nice(s, wd) { return new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: wd ? 'long' : undefined, day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }

  // Cached JSON GET: a fresh localStorage copy wins; a network failure falls back to a stale copy, else throws.
  function getJSON(path, key, f, store) {
    var hit = null;
    try { hit = JSON.parse(store.getItem(key)); } catch (e) {}
    if (hit && Date.now() - hit.t < TTL) return Promise.resolve(hit.d);
    return f(API + path).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) {
      if (!Array.isArray(d)) throw new Error('Unexpected reply');
      try { store.setItem(key, JSON.stringify({ t: Date.now(), d: d })); } catch (e) {}
      return d;
    }).catch(function (err) { if (hit) return hit.d; throw err; });
  }
  function holidays(cc, year, f, store) { return getJSON('PublicHolidays/' + year + '/' + cc, 'ns-hol-' + cc + '-' + year, f, store); }

  // Holidays dated inside [from,to] (ISO strings, both ends included), one fetch per calendar year the trip touches.
  function inTrip(cc, from, to, f, store) {
    var a = dn(from), b = dn(to);
    if (a === null || b === null) return Promise.reject(new Error('Pick both dates.'));
    if (b < a) return Promise.reject(new Error('The last day is before the first day.'));
    var y1 = +from.slice(0, 4), y2 = +to.slice(0, 4);
    if (y2 - y1 > 2) return Promise.reject(new Error('Keep the trip under three calendar years.'));
    var jobs = [];
    for (var y = y1; y <= y2; y++) jobs.push(holidays(cc, y, f, store));
    return Promise.all(jobs).then(function (lists) {
      var seen = {}, out = [];
      [].concat.apply([], lists).forEach(function (h) {
        var k = h.date + '|' + h.name;
        if (!seen[k] && h.date >= from && h.date <= to) { seen[k] = 1; out.push(h); }
      });
      return out.sort(function (p, q) { return p.date < q.date ? -1 : p.date > q.date ? 1 : 0; });
    });
  }

  if (typeof document === 'undefined') { module.exports = { inTrip: inTrip, getJSON: getJSON, dn: dn }; return; }

  function $(id) { return document.getElementById(id); }
  var form = $('hl-form'), sel = $('hl-country'), out = $('result'), store = window.localStorage;
  function say(html) { out.innerHTML = html; }
  function fetchJSON(u) { return fetch(u); }

  getJSON('AvailableCountries', 'ns-hol-countries', fetchJSON, store).then(function (list) {
    list.sort(function (p, q) { return p.name.localeCompare(q.name); });
    sel.innerHTML = '<option value="">Choose a country</option>' + list.map(function (c) { return '<option value="' + esc(c.countryCode) + '">' + esc(c.name) + '</option>'; }).join('');
    sel.disabled = false;
  }).catch(function () {
    say('<p role="alert"><strong>The holiday list could not be loaded.</strong> The data service did not answer, so no country list is available right now. Check your connection and reload the page, or try again later.</p>');
  });

  function run() {
    var cc = sel.value, from = $('hl-from').value, to = $('hl-to').value;
    if (!cc) { say('<p role="alert">Choose a country first.</p>'); return; }
    say('<p>Checking holidays&hellip;</p>');
    datedLinks(from, to);
    inTrip(cc, from, to, fetchJSON, store).then(function (list) {
      var name = sel.options[sel.selectedIndex].text, span = nice(from) + ' to ' + nice(to);
      if (!list.length) { say('<h3>No public holidays in ' + esc(name) + '</h3><p>None fall between ' + esc(span) + '.</p>'); return; }
      var h = '<h3>' + list.length + ' public holiday' + (list.length > 1 ? 's' : '') + ' in ' + esc(name) + '</h3><p>Between ' + esc(span) + '. Banks, offices and some shops may close on these days, and public transport often runs a weekend or holiday timetable.</p><ul class="pk-list">';
      list.forEach(function (x) {
        var tags = [];
        if (x.global === false) tags.push('only some regions');
        (x.types || []).forEach(function (t) { if (t !== 'Public') tags.push(t.toLowerCase()); });
        h += '<li><strong>' + esc(nice(x.date, true)) + '</strong>: ' + esc(x.name) + (x.localName && x.localName !== x.name ? ' (' + esc(x.localName) + ')' : '') + (tags.length ? ' <em>' + esc(tags.join(', ')) + '</em>' : '') + '</li>';
      });
      say(h + '</ul>');
    }).catch(function (e) {
      var known = /^(Pick|The last|Keep)/.test(e.message);
      say('<p role="alert"><strong>' + (known ? esc(e.message) : 'The holidays could not be loaded.') + '</strong>' + (known ? '' : ' The data service did not answer. Check your connection and try again in a minute.') + '</p>');
    });
  }
  // The store links carry the trip dates; /go/play puts them in the Play install referrer, so the app's first trip arrives dated.
  function datedLinks(from, to) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return;
    document.querySelectorAll('a[href^="/go/play/"],a[href^="/go/app/"]').forEach(function (a) {
      a.setAttribute('href', a.getAttribute('href').split('?')[0] + '?nsdates=' + from + '..' + to);
    });
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
})();
