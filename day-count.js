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
    li.querySelector('.dc-x').onclick = function () { if (rows.children.length > 1) { li.remove(); own = true; keep(); } };
    rows.appendChild(li);
  }
  $('dc-add').onclick = function () { addRow(); };

  // The stays never stay in the address (analytics reads it): a link's ?s= arrives in history.state (day-count.html), which a reload keeps.
  // They are also saved in this browser's localStorage, and nowhere else. A link wins over the saved ones and replaces them only once the visitor edits.
  var KEEP = 'ns_day_count', kept = $('dc-kept');
  function pairs(s) {
    return String(s || '').split(',').map(function (p) { return p.split('_'); }).filter(function (p) { return dn(p[0]) !== null && dn(p[1]) !== null; });
  }
  function load() { // null without storage (private window), with nothing saved, or with data that does not parse
    try { var k = JSON.parse(localStorage.getItem(KEEP)); return k && typeof k.s === 'string' && pairs(k.s).length ? k : null; } catch (e) { return null; }
  }
  var q = new URLSearchParams(location.search), c = (q.get('c') || '').trim().slice(0, 60), y = q.get('y') || '';
  var link = (history.state || {}).s || q.get('s') || '', saved = load(), from = (!link && saved) || {};
  function counted(s) { return pairs(s).filter(function (p) { return dn(p[1]) >= dn(p[0]); }).map(function (p) { return p.join('_'); }).join(','); }
  var own = !!saved && (!link || link === saved.s || link === counted(saved.s)); // the stays on screen are the saved ones; Count leaves out a stay that ends before it starts
  c = c || String(from.c || '').slice(0, 60);
  y = y || String(from.y || '');
  var init = pairs(own ? saved.s : link);
  // An address left by a count, without its dates: ask for them, never show the example under it.
  var missing = !init.length && (q.has('c') || q.has('w'));
  if (missing) init = [[]];
  else if (!init.length) init = [[iso(dn(thisYear + '-01-06')), iso(dn(thisYear + '-03-28'))], [iso(dn(thisYear + '-06-01')), iso(dn(thisYear + '-07-15'))]];
  init.slice(0, own ? 500 : 30).forEach(function (p) { addRow(p[0], p[1]); });
  modeSel.value = (q.get('w') || from.w) === 'rolling' ? 'rolling' : 'year';
  yearSel.value = /^\d{4}$/.test(y) && +y >= thisYear - 2 && +y <= thisYear + 1 ? y : String(thisYear);
  countryIn.value = c;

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
    history.replaceState({ s: s }, '', '?' + rest);
    var link = location.origin + location.pathname + '?s=' + s + '&' + rest;
    if (window.NSResultQR) window.NSResultQR(stays.length ? link : null, true);
    var set = present(stays), w = win(mode, year, today), n = count(set, w[0], w[1]), left = LIMIT - n;
    var span = mode === 'rolling' ? 'the 365 days ending today (' + nice(w[0]) + ' to ' + nice(w[1]) + ')' : year;
    var html = bad ? '<p>' + bad + (bad === 1 ? ' stay ends' : ' stays end') + ' before it starts, so it is not counted.</p>' : '';
    html += '<p class="dc-big"' + (stays.length ? '' : ' data-no-result') + '><strong>' + n + '</strong> of ' + LIMIT + ' days in ' + esc(place) + ' in ' + span + '.</p>';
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
    html += '<p><a class="btn" href="/go/app/result/day-count" rel="nofollow">Plan your next stop on NomadSwipe (Android or iPhone)</a></p>';
    out.innerHTML = html;
  }
  function keep() {
    if (!own) return; // the example or a shared link: nothing to save until a date changes
    var s = Array.prototype.map.call(rows.children, function (li) { return [li.querySelector('.dc-a').value, li.querySelector('.dc-b').value]; })
      .filter(function (p) { return dn(p[0]) !== null && dn(p[1]) !== null; }).map(function (p) { return p.join('_'); }).join(',');
    if (!s) return; // half-typed dates never wipe what is saved
    history.replaceState({ s: s }, '', location.href); // a reload shows these, not the ones counted last
    try {
      localStorage.setItem(KEEP, JSON.stringify({ s: s, w: modeSel.value, y: yearSel.value, c: countryIn.value.trim().slice(0, 60) }));
      kept.hidden = false;
    } catch (e) { /* storage blocked or full */ }
  }
  kept.hidden = !saved;
  form.addEventListener('change', function (e) { if (e.target.type === 'date') own = true; keep(); });
  $('dc-clear').onclick = function () {
    try { localStorage.removeItem(KEEP); } catch (e) { return; }
    kept.hidden = true;
    if (!own) return; // a shared link's stays stay on screen
    own = false;
    rows.innerHTML = '';
    addRow();
    countryIn.value = '';
    history.replaceState({ s: '' }, '', location.pathname);
    if (window.NSResultQR) window.NSResultQR(null, true);
    out.innerHTML = '<p class="meta" data-no-result>Saved stays cleared. Add your arrival and departure dates, then count.</p>';
  };
  form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
  modeSel.onchange = run;
  if (missing) out.innerHTML = '<p class="meta" data-no-result>The dates are not in this address. Add your arrival and departure dates, then count.</p>';
  else run();

  // Self-check (silent unless wrong): overlapping stays count once; both ends count; calendar window clips at year end.
  var s = present([[dn('2026-01-01'), dn('2026-01-10')], [dn('2026-01-05'), dn('2026-01-20')], [dn('2026-12-30'), dn('2027-01-02')]]);
  console.assert(count(s, dn('2026-01-01'), dn('2026-12-31')) === 22, 'day-count overlap/clip');
  console.assert(reach({}, 'year', 2026, dn('2026-01-01')) === dn('2026-07-02'), 'day-count reach calendar');
  console.assert(reach({}, 'year', 2026, dn('2026-08-01')) === null, 'day-count reach none');
})();
