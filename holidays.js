// Public holidays in a trip: Nager.Date (MIT, no key) fetched in the browser, cached in localStorage per country+year for 1 day.
// Countries Nager lacks (India, Malaysia, Thailand, Pakistan) come from /data/holidays-extra.json (2027).
// An entry there with over: 'replace' beats Nager in the years it lists; over: 'add' only adds its days (Eid) to Nager's list.
(function () {
  'use strict';
  var API = 'https://date.nager.at/api/v3/', EXTRA = '/data/holidays-extra.json', TTL = 864e5, DAY = 864e5;
  var skip = {}, xmap = {}; // skip: codes Nager lists (Nager wins); xmap: extra countries by code
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function dn(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? Math.floor(Date.parse(s + 'T00:00:00Z') / DAY) : null; } // UTC day number
  function nice(s, wd) { return new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: wd ? 'long' : undefined, day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }

  // Cached JSON GET: a fresh localStorage copy wins; a network failure falls back to a stale copy, else throws.
  function getJSON(path, key, f, store) {
    var hit = null;
    try { hit = JSON.parse(store.getItem(key)); } catch (e) {}
    if (hit && Date.now() - hit.t < TTL) return Promise.resolve(hit.d);
    return f(path.charAt(0) === '/' ? path : API + path).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) {
      if (!Array.isArray(d)) throw new Error('Unexpected reply');
      try { store.setItem(key, JSON.stringify({ t: Date.now(), d: d })); } catch (e) {}
      return d;
    }).catch(function (err) { if (hit) return hit.d; throw err; });
  }
  // Extra countries by code; a failed load means no extras and never breaks the Nager lookups.
  function extras(f, store) {
    return getJSON(EXTRA, 'ns-hol-extra', f, store).then(function (list) {
      var m = {};
      list.forEach(function (c) { m[c.countryCode] = c; });
      return m;
    }, function () { return {}; });
  }
  // Nager moves Mexico's 1 May and 1 January to Friday when they are a Saturday (the law does not) and calls Brazil's Corpus Christi a public holiday.
  // It also lists only the weekday off when a holiday falls on a weekend: keep that row as 'day off' and add the holiday on its own date.
  var XMAS = { "New Year's Day": '01-01', 'Christmas Day': '12-25', "St. Stephen's Day": '12-26' };
  var FIXED = {
    US: { "New Year's Day": '01-01', 'Juneteenth National Independence Day': '06-19', 'Independence Day': '07-04', 'Veterans Day': '11-11', 'Christmas Day': '12-25' },
    GB: Object.assign({ '2 January': '01-02' }, XMAS),
    AU: XMAS,
    KR: { 'Labour Day': '05-01', 'Constitution Day': '07-17', 'Liberation Day': '08-15', 'National Foundation Day': '10-03', 'Hangul Day': '10-09', 'Christmas Day': '12-25' },
    ZA: { 'Human Rights Day': '03-21', "National Women's Day": '08-09', 'Heritage Day': '09-24', 'Day of Goodwill': '12-26' }
  };
  function weekends(cc, list) {
    var out = [];
    list.forEach(function (h) {
      var md = FIXED[cc] && FIXED[cc][h.name], y = +h.date.slice(0, 4), real = md && (md === '01-01' && h.date.slice(5, 7) === '12' ? y + 1 : y) + '-' + md;
      if (!md || real === h.date) return out.push(h);
      out.push(Object.assign({}, h, { date: real }), Object.assign({}, h, { name: h.name + ', day off', localName: h.localName === h.name ? h.name + ', day off' : h.localName }));
    });
    if (cc === 'JP' && list.some(function (h) { return h.date === '2027-03-21'; })) out.push(Object.assign({}, list[0], { date: '2027-03-22', name: 'Vernal Equinox Day, day off', localName: '休日' })); // cao.go.jp list
    if (cc === 'GB') list.forEach(function (h) { if (h.date === '2027-01-02') out.push(Object.assign({}, h, { date: '2027-01-04', name: '2 January, day off', localName: '2 January, day off' })); }); // Scotland, gov.uk list
    if (cc === 'KR') list.forEach(function (h) { if (h.date === '2027-02-08' && h.name === 'Lunar New Year') out.push(Object.assign({}, h, { date: '2027-02-07' })); }); // the day itself is a Sunday, the 9th is the day off for it
    return out;
  }
  function corrected(cc, list) {
    return weekends(cc, list).map(function (h) {
      if (cc === 'TR' && /^2027-03-1[0-2]$/.test(h.date) && /^Eid al-Fitr/.test(h.name)) return Object.assign({}, h, { date: '2027-03-' + ('0' + (+h.date.slice(8) - 1)).slice(-2) }); // Diyanet: 9 to 11 March
      if (cc === 'KR' && h.date === '2027-02-09' && h.name === 'Lunar New Year') return Object.assign({}, h, { name: 'Lunar New Year, day off' });
      if (cc === 'AU' && h.name === 'Anzac Day') return Object.assign({}, h, /-04-25$/.test(h.date) ? { global: true, counties: null } : { name: 'Anzac Day, day off' }); // 25 April is a holiday in every state
      if (cc === 'MX' && /-04-30$/.test(h.date) && h.name === 'Labour Day') return Object.assign({}, h, { date: h.date.slice(0, 4) + '-05-01' });
      if (cc === 'MX' && /-12-31$/.test(h.date) && h.name === "New Year's Day") return Object.assign({}, h, { date: (+h.date.slice(0, 4) + 1) + '-01-01' });
      if (cc === 'BR' && h.name === 'Corpus Christi') return Object.assign({}, h, { types: ['Optional'] });
      return h;
    });
  }
  function holidays(cc, year, f, store) {
    return extras(f, store).then(function (m) {
      var c = m[cc];
      var own = !c || (skip[cc] && !c.over) ? [] : c.holidays.filter(function (h) { return h.date.slice(0, 4) === String(year); }).map(function (h) {
        return { date: h.date, localName: h.localName, name: h.name, countryCode: cc, global: true, types: ['Public'], tentative: h.tentative };
      });
      if (c && (c.over === 'replace' ? own.length : !c.over && !skip[cc])) return own;
      return getJSON('PublicHolidays/' + year + '/' + cc, 'ns-hol-' + cc + '-' + year, f, store).then(function (d) { return corrected(cc, d).concat(own); });
    });
  }

  // Holidays dated inside [from,to] (ISO strings, both ends included), one fetch per calendar year the trip touches.
  function inTrip(cc, from, to, f, store) {
    var a = dn(from), b = dn(to);
    if (a === null || b === null) return Promise.reject(new Error('Pick both dates.'));
    if (b < a) return Promise.reject(new Error('The last day is before the first day.'));
    var y1 = +from.slice(0, 4), y2 = +to.slice(0, 4);
    if (y2 - y1 > 2) return Promise.reject(new Error('Keep the trip under three calendar years.'));
    var jobs = [];
    // A Saturday New Year's Day in the US is observed on 31 December, and Nager.Date lists that day under the next year.
    var last = cc === 'US' && to.slice(5) === '12-31' ? y2 + 1 : y2;
    for (var y = y1; y <= last; y++) jobs.push(holidays(cc, y, f, store));
    return Promise.all(jobs).then(function (lists) {
      var seen = {}, out = [];
      [].concat.apply([], lists).forEach(function (h) {
        var k = h.date + '|' + h.name;
        if (!seen[k] && h.date >= from && h.date <= to) { seen[k] = 1; out.push(h); }
      });
      return out.sort(function (p, q) { return p.date < q.date ? -1 : p.date > q.date ? 1 : 0; });
    });
  }

  if (typeof document === 'undefined') { module.exports = { inTrip: inTrip, getJSON: getJSON, dn: dn, extras: extras }; return; }

  function $(id) { return document.getElementById(id); }
  var form = $('hl-form'), sel = $('hl-country'), out = $('result'), store = window.localStorage;
  var fields = { country: sel, first: $('hl-from'), last: $('hl-to') }, share = $('share'), shareRow = $('share-row');
  function qr(url) { if (window.NSResultQR) window.NSResultQR(url, true); } // url holds the trip dates
  function say(html) { shareRow.hidden = true; out.innerHTML = html; qr(null); }
  function fetchJSON(u) { return fetch(u); }

  Promise.all([getJSON('AvailableCountries', 'ns-hol-countries', fetchJSON, store), extras(fetchJSON, store)]).then(function (r) {
    var list = r[0];
    xmap = r[1];
    list.forEach(function (c) { skip[c.countryCode] = 1; });
    Object.keys(xmap).forEach(function (cc) { if (!skip[cc]) list.push({ countryCode: cc, name: xmap[cc].name }); });
    list.sort(function (p, q) { return p.name.localeCompare(q.name); });
    sel.innerHTML = '<option value="">Choose a country</option>' + list.map(function (c) { return '<option value="' + esc(c.countryCode) + '">' + esc(c.name) + '</option>'; }).join('');
    sel.disabled = false;
    if (window.FormURL) { // a shared link redraws the list; typed dates are never written to the address (analytics reads it)
      var opened = FormURL.restore(fields);
      if (opened && sel.value && $('hl-from').value && $('hl-to').value) run();
    }
  }).catch(function () {
    say('<p role="alert" data-no-result><strong>The holiday list could not be loaded.</strong> The data service did not answer, so no country list is available right now. Check your connection and reload the page, or try again later.</p>');
  });

  // Eid days joined to Nager's list: name their source, and say which years of the trip have none.
  function eidNote(ex, name, from, to, list) {
    var none = [];
    for (var y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) if (ex.years.indexOf(y) < 0) none.push(y);
    return (none.length ? '<p><strong>Eid days in ' + esc(name) + ' are listed for ' + esc(ex.years.join(', ')) + ' only.</strong> Check them yourself for ' + esc(none.join(', ')) + '.</p>' : '') +
      (list.some(function (h) { return h.tentative; }) ? '<p class="meta">Eid days: <a href="' + esc(ex.source) + '" rel="noopener">timeanddate.com</a>. Other days: Nager.Date.</p>' : '');
  }
  function run() {
    var cc = sel.value, from = $('hl-from').value, to = $('hl-to').value;
    if (!cc) { say('<p role="alert" data-no-result>Choose a country first.</p>'); return; }
    var link = window.FormURL && FormURL.url(fields);
    say('<p data-no-result>Checking holidays&hellip;</p>');
    datedLinks(from, to);
    extras(fetchJSON, store).then(function (m) { xmap = m; return inTrip(cc, from, to, fetchJSON, store); }).then(function (list) {
      var name = sel.options[sel.selectedIndex].text, span = nice(from) + ' to ' + nice(to);
      var ex = xmap[cc], miss = false, eid = ex && ex.over === 'add' ? eidNote(ex, name, from, to, list) : '';
      if (ex && (ex.over ? ex.over === 'add' || !ex.years.some(function (y) { return y >= +from.slice(0, 4) && y <= +to.slice(0, 4); }) : skip[cc])) ex = null; // the list came from Nager
      if (ex && !ex.over) for (var y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) if (ex.years.indexOf(y) < 0) miss = true;
      var tail = ex ? (miss ? '<p><strong>Only ' + esc(ex.years.join(', ')) + ' is listed for ' + esc(name) + '.</strong> Holidays in other years of your trip are not shown.</p>' : '') +
        '<p class="meta">' + esc(ex.note) + ' Source: <a href="' + esc(ex.source) + '" rel="noopener">' + esc(ex.sourceName) + '</a>.</p>' : eid;
      if (!list.length) { say('<h3' + (miss ? ' data-no-result' : '') + '>' + (miss ? 'No dates listed for ' : 'No public holidays in ') + esc(name) + '</h3>' + (miss ? '' : '<p>None fall between ' + esc(span) + '.</p>') + tail); return; }
      var count = list.length + ' public holiday' + (list.length > 1 ? 's' : '') + (list.length > 1 && list.some(function (x) { return / day off$/.test(x.name); }) ? ' and days off' : '');
      var h = '<h3>' + count + ' in ' + esc(name) + '</h3><p>Between ' + esc(span) + '. Banks, offices and some shops may close on these days, and public transport often runs a weekend or holiday timetable.</p><ul class="pk-list">';
      list.forEach(function (x) {
        var tags = [];
        if (x.global === false) tags.push('only some regions');
        (x.types || []).forEach(function (t) { if (t !== 'Public') tags.push(t.toLowerCase()); });
        if (x.tentative) tags.push('date may shift with the moon');
        h += '<li><strong>' + esc(nice(x.date, true)) + '</strong>: ' + esc(x.name) + (x.localName && x.localName !== x.name ? ' (' + esc(x.localName) + ')' : '') + (tags.length ? ' <em>' + esc(tags.join(', ')) + '</em>' : '') + '</li>';
      });
      say(h + '</ul>' + tail);
      if (window.FormURL) { // the link of the list on screen, even if a field is changed afterwards
        share.setAttribute('data-share-url', link);
        share.setAttribute('data-share-line', count + ' in ' + name + ', ' + span);
        shareRow.hidden = false;
        qr(link);
      }
    }).catch(function (e) {
      var known = /^(Pick|The last|Keep)/.test(e.message);
      say('<p role="alert" data-no-result><strong>' + (known ? esc(e.message) : 'The holidays could not be loaded.') + '</strong>' + (known ? '' : ' The data service did not answer. Check your connection and try again in a minute.') + '</p>');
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
