// 183-day counter: unique days present in one country, per calendar year or any rolling 365 days. Runs in the browser only.
(function () {
  'use strict';
  var DAY = 864e5, LIMIT = 183;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function dn(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? Math.floor(Date.parse(s + 'T00:00:00Z') / DAY) : null; } // UTC day number
  function iso(n) { return new Date(n * DAY).toISOString().slice(0, 10); }
  function nice(n) { return new Date(n * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }

  // Pure count, also used by the self-check: stays [[a,b],...] in day numbers (both ends counted), window [lo,hi].
  function present(stays) { var s = {}; stays.forEach(function (r) { for (var d = r[0]; d <= r[1]; d++) s[d] = 1; }); return s; }
  function count(set, lo, hi) { var n = 0; for (var d = lo; d <= hi; d++) if (set[d]) n++; return n; }
  function win(mode, year, at) {
    return mode === 'rolling' ? [at - 364, at] : [dn(year + '-01-01'), dn(year + '-12-31')];
  }
  // First day >= from where staying every day from `from` on brings the window count to the limit, or null within 400 days.
  function reach(set, mode, year, from) {
    var s = Object.assign({}, set);
    for (var d = from; d < from + 400; d++) {
      s[d] = 1;
      var w = win(mode, year, d);
      if (mode !== 'rolling' && d > w[1]) return null;
      if (count(s, w[0], w[1]) >= LIMIT) return d;
    }
    return null;
  }

  var form = $('dc-form'), rows = $('dc-rows'), out = $('result'), modeSel = $('dc-mode'), yearSel = $('dc-year'), countryIn = $('dc-country');
  var today = Math.floor(Date.now() / DAY), thisYear = new Date().getUTCFullYear();
  for (var y = thisYear + 1; y >= thisYear - 2; y--) yearSel.add(new Option(String(y), String(y)));
  function addRow(a, b) {
    var li = document.createElement('li');
    li.className = 'pk-row';
    li.innerHTML = '<label>Arrived <input type="date" class="dc-a" required></label><label>Left (or expected) <input type="date" class="dc-b" required></label>' +
      '<button type="button" class="btn sec dc-x" aria-label="Remove this stay">Remove</button>';
    li.querySelector('.dc-a').value = a || '';
    li.querySelector('.dc-b').value = b || '';
    li.querySelector('.dc-x').onclick = function () { if (rows.children.length > 1) li.remove(); };
    rows.appendChild(li);
  }
  $('dc-add').onclick = function () { addRow(); };

  // The stays never stay in the address (analytics reads it): a link's ?s= arrives in history.state (day-count.html), counted stays are kept in this browser,
  // one entry per country (latest last) with its mode and year.
  function same(a, b) { return a.toLowerCase() === b.toLowerCase(); }
  function stored() { try { var a = JSON.parse(localStorage.getItem('ns_stays')); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  var q = new URLSearchParams(location.search), st = history.state || {}, linked = (!st.own && st.s) || q.get('s');
  var c = (q.get('c') || '').trim().slice(0, 60), counted = q.has('c') || q.has('w'), list = stored();
  // A counted address names its country (no country included): another country's stays never show under it.
  var mine = linked ? null : counted ? list.filter(function (e) { return same(e.c, c); })[0] : list[list.length - 1];
  var was = mine || {}, w = q.get('w') || was.w, y = q.get('y') || was.y;
  // Someone else's link never replaces stays this browser already holds unless the visitor asks.
  var keep = !!linked && list.length > 0 && !list.some(function (e) { return same(e.c, c) && e.s === linked; });
  var init = (linked || st.s || was.s || '').split(',').map(function (p) { return p.split('_'); })
    .filter(function (p) { return dn(p[0]) !== null && dn(p[1]) !== null; });
  var missing = !init.length && counted && !linked;
  if (missing) init = [[]];
  else if (!init.length) init = [[iso(dn(thisYear + '-01-06')), iso(dn(thisYear + '-03-28'))], [iso(dn(thisYear + '-06-01')), iso(dn(thisYear + '-07-15'))]];
  init.slice(0, 30).forEach(function (p) { addRow(p[0], p[1]); });
  modeSel.value = w === 'rolling' ? 'rolling' : 'year';
  yearSel.value = /^\d{4}$/.test(y || '') && +y >= thisYear - 2 && +y <= thisYear + 1 ? y : String(thisYear);
  countryIn.value = c || was.c || '';

  function save() {
    var s = history.state && history.state.s, place = countryIn.value.trim().slice(0, 60), year = +yearSel.value;
    if (!s) return;
    var next = stored().filter(function (e) { return !same(e.c, place); });
    // The current year is saved as '', so next January's visit counts the new year.
    next.push({ c: place, s: s, w: modeSel.value, y: year === thisYear ? '' : String(year) });
    try { localStorage.setItem('ns_stays', JSON.stringify(next)); } catch (e) {}
  }

  function run() {
    var stays = [], bad = 0;
    Array.prototype.forEach.call(rows.children, function (li) {
      var a = dn(li.querySelector('.dc-a').value), b = dn(li.querySelector('.dc-b').value);
      if (a === null || b === null) return;
      if (b < a) { bad++; return; }
      stays.push([a, Math.min(b, a + 3660)]);
    });
    var mode = modeSel.value, year = +yearSel.value, place = countryIn.value.trim().slice(0, 60) || 'this country';
    yearSel.disabled = mode === 'rolling';
    var s = stays.map(function (r) { return iso(r[0]) + '_' + iso(r[1]); }).join(',');
    var rest = 'w=' + mode + '&y=' + year + (countryIn.value.trim() ? '&c=' + encodeURIComponent(countryIn.value.trim().slice(0, 60)) : '');
    history.replaceState({ s: s, own: !linked }, '', '?' + rest);
    var link = location.origin + location.pathname + '?s=' + s + '&' + rest;
    if (window.NSResultQR) window.NSResultQR(stays.length ? link : null, true);
    var set = present(stays), w = win(mode, year, today), n = count(set, w[0], w[1]), left = LIMIT - n;
    var span = mode === 'rolling' ? 'the 365 days ending today (' + nice(w[0]) + ' to ' + nice(w[1]) + ')' : year;
    var html = bad ? '<p>' + bad + (bad === 1 ? ' stay ends' : ' stays end') + ' before it starts, so it is not counted.</p>' : '';
    html += '<p class="dc-big"><strong>' + n + '</strong> of ' + LIMIT + ' days in ' + esc(place) + ' in ' + span + '.</p>';
    if (left > 0) {
      html += '<p>You have <strong>' + left + (left === 1 ? ' day' : ' days') + '</strong> left before 183.';
      var r = (mode === 'rolling' || year === thisYear) ? reach(set, mode, year, today) : null;
      if (r !== null) html += ' If you stay from today without leaving, day 183 falls on <strong>' + nice(r) + '</strong>.';
      html += '</p>';
    } else {
      html += '<p><strong>You have reached 183 days.</strong> In many countries this makes you tax resident for that year. Talk to a tax adviser before you file.</p>';
    }
    html += '<p class="meta">Counts every day you were in the country, arrival and departure days included. Not tax advice: countries count days differently, some use a tax year that is not the calendar year, and most also look at your home, family and income.</p>';
    html += '<p class="pk-act"><button type="button" class="btn sec" id="dc-share" data-share data-page-type="tool" data-share-url="' + esc(link) + '" data-share-line="' + esc(n + ' of ' + LIMIT + ' days in ' + place + ' in ' + (mode === 'rolling' ? 'the last 365 days' : year)) + '.">Share this count</button></p>';
    if (keep) html += '<p class="meta">These stays came from a link. Your saved stays are unchanged. <button type="button" class="btn sec" id="dc-keep">Save these as my stays</button></p>';
    html += '<p><a class="btn" href="/go/app/result/day-count" rel="nofollow">Plan your next stop on NomadSwipe (Android or iPhone)</a></p>';
    out.innerHTML = html;
    if (keep) $('dc-keep').onclick = function () { keep = false; linked = null; save(); this.textContent = 'Saved'; this.disabled = true; };
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); run(); if (!keep) save(); });
  // Switching the mode recounts at once, so it is remembered at once, for stays already saved.
  modeSel.onchange = function () {
    run();
    var place = countryIn.value.trim().slice(0, 60);
    if (stored().some(function (e) { return same(e.c, place) && e.s === history.state.s; })) save();
  };
  if (missing) out.innerHTML = '<p class="meta">No stays' + (c ? ' in ' + esc(c) : '') + ' are saved in this browser. Add your arrival and departure dates, then count.</p>';
  else run();

  // Self-check (silent unless wrong): overlapping stays count once; both ends count; calendar window clips at year end.
  var s = present([[dn('2026-01-01'), dn('2026-01-10')], [dn('2026-01-05'), dn('2026-01-20')], [dn('2026-12-30'), dn('2027-01-02')]]);
  console.assert(count(s, dn('2026-01-01'), dn('2026-12-31')) === 22, 'day-count overlap/clip');
  console.assert(reach({}, 'year', 2026, dn('2026-01-01')) === dn('2026-07-02'), 'day-count reach calendar');
  console.assert(reach({}, 'year', 2026, dn('2026-08-01')) === null, 'day-count reach none');
})();
