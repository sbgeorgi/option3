// Travel currency converter: ExchangeRate-API market rates (open access, base USD), cached a day in localStorage. Runs in the browser only.
// The open access terms require the "Rates By Exchange Rate API" link wherever rates are shown.
(function () {
  'use strict';
  var API = 'https://open.er-api.com/v6/latest/USD', KEY = 'ns-fx-usd-en', TTL = 864e5;
  // Popular NomadSwipe travel cities.
  var CITIES = [['Lisbon', 'EUR'], ['Barcelona', 'EUR'], ['Paris', 'EUR'], ['Rome', 'EUR'], ['Berlin', 'EUR'], ['London', 'GBP'],
    ['Prague', 'CZK'], ['Budapest', 'HUF'], ['Kraków', 'PLN'], ['Istanbul', 'TRY'], ['Bangkok', 'THB'], ['Chiang Mai', 'THB'],
    ['Bali', 'IDR'], ['Kuala Lumpur', 'MYR'], ['Singapore', 'SGD'], ['Tokyo', 'JPY'], ['Seoul', 'KRW'], ['Mexico City', 'MXN'],
    ['Rio de Janeiro', 'BRL'], ['Cape Town', 'ZAR'],
    ['Buenos Aires', 'ARS'], ['Bogotá', 'COP'], ['Medellín', 'COP'], ['Cartagena', 'COP'], ['Hanoi', 'VND'], ['Ho Chi Minh City', 'VND'], ['Tbilisi', 'GEL']];
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // Pure conversion via USD, also used by the self-check: rates are units per 1 USD.
  function conv(amt, from, to, rates) {
    var r = Object.assign({ USD: 1 }, rates);
    if (!(from in r) || !(to in r)) return null;
    return amt / r[from] * r[to];
  }
  // "1500,50", "1.500,50" and "1,500.50" all read as 1500.5, "1,500" as 1500; null for a negative or no number.
  function num(s, cur) {
    s = String(s).replace(/\u2212/g, '-');
    if (/\d\s*\p{L}+\s*\d/u.test(s)) return null;
    s = s.replace(/[\p{L}\/]+\.?/gu, '').replace(/[^\d.,-]/g, ''); // "Rs. 500", "S/. 500"
    if (!/\d/.test(s) || /-/.test(s)) return null;
    var i = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
    if (i < 0) return +s;
    var a = s.slice(0, i), b = s.slice(i + 1), other = s[i] === ',' ? '.' : ',';
    var group = b.length === 3 && !(s[i] === '.' && a.indexOf('.') < 0 && /^(?:BHD|IQD|JOD|KWD|LYD|OMR|TND)$/.test(cur)) && /^[1-9]/.test(a) && a.indexOf(other) < 0 && (a.length <= 3 || a.indexOf(s[i]) > 0);
    return +(a.replace(/[.,]/g, '') + (group ? '' : '.') + b);
  }
  function money(v, cur) {
    try { return new Intl.NumberFormat('en', { style: 'currency', currency: cur, maximumFractionDigits: v >= 1000 ? 0 : 2 }).format(v); }
    catch (e) { return v.toFixed(2) + ' ' + cur; }
  }

  var form = $('cx-form'), out = $('result'), citySel = $('cx-city'), fromSel = $('cx-from'), toSel = $('cx-to'), amtIn = $('cx-amt'), daysIn = $('cx-days');
  var data = null;
  citySel.add(new Option('Any city (pick currencies below)', ''));
  CITIES.forEach(function (c) { citySel.add(new Option(c[0] + ' (' + c[1] + ')', c[0])); });

  function fill(rates) {
    var cur = Object.keys(Object.assign({ USD: 1 }, rates)).sort();
    [fromSel, toSel].forEach(function (s) { s.innerHTML = ''; cur.forEach(function (c) { s.add(new Option(c, c)); }); });
    var q = new URLSearchParams(location.search), trip = window.NSTrip && NSTrip.read();
    // A bare visit reopens on the city of the trip saved on this device; a link that names a conversion wins.
    var bare = !['a', 'f', 't', 'c', 'd'].some(function (k) { return q.has(k); });
    var city = CITIES.filter(function (c) { return bare && trip ? NSTrip.slug(c[0]) === trip.city : c[0] === q.get('c'); })[0];
    fromSel.value = cur.indexOf(q.get('f')) >= 0 ? q.get('f') : 'USD';
    toSel.value = cur.indexOf(q.get('t')) >= 0 ? q.get('t') : (city ? city[1] : 'EUR');
    if (city) citySel.value = city[0];
    if (+q.get('a') >= 0 && q.get('a')) amtIn.value = String(+q.get('a')).replace(/^(\d+\.\d{3})$/, '$10'); // a link's point is always a decimal: 2.125 shows as 2.1250
    if (+q.get('d') >= 1) daysIn.value = Math.min(3650, Math.floor(+q.get('d')));
  }

  function run() {
    if (!data) return;
    var from = fromSel.value, amt = num(amtIn.value, from), to = toSel.value, days = Math.floor(+daysIn.value || 0), city = citySel.value;
    if (amt === null) { if (window.NSResultQR) NSResultQR(null); out.innerHTML = '<p data-no-result>Enter an amount, such as 1500 or 1,500.50.</p>'; return; }
    var v = conv(amt, from, to, data.rates);
    history.replaceState(null, '', '?a=' + amt + '&f=' + from + '&t=' + to + (city ? '&c=' + encodeURIComponent(city) : '') + (days >= 1 ? '&d=' + days : ''));
    if (window.NSResultQR) NSResultQR(v === null ? null : location.href);
    if (v === null) { out.innerHTML = '<p data-no-result>That currency is not in today\'s rates.</p>'; return; }
    var html = '<p class="dc-big"' + (amt > 0 ? '' : ' data-no-result') + '><strong>' + esc(money(amt, from)) + ' = ' + esc(money(v, to)) + '</strong></p>';
    html += '<p class="meta">1 ' + from + ' = ' + esc(new Intl.NumberFormat('en', { maximumSignificantDigits: 5 }).format(conv(1, from, to, data.rates))) + ' ' + to + ' &middot; rate of ' + esc(data.date) + (from === 'ARS' || to === 'ARS' ? ' (official peso rate only)' : '') + '. <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>. Cards and exchange desks add their own margin.</p>';
    if (days >= 1 && amt > 0) {
      html += '<p>Your per-day budget' + (city ? ' in ' + esc(city) : '') + ': <strong>' + esc(money(v / days, to)) + '</strong> a day for ' + days + (days === 1 ? ' day' : ' days') + '.</p>';
    }
    html += '<p class="pk-act"><button type="button" class="btn sec" id="cx-share" data-share data-page-type="tool">Share this conversion</button></p>';
    html += '<p><a class="btn" href="/go/app/result/currency" rel="nofollow">See what to do' + (city ? ' in ' + esc(city) : ' there') + ' on NomadSwipe (Android or iPhone)</a></p>';
    out.innerHTML = html;
    window.NSDest && NSDest.apply(city); // the picked city rides in the Play referrer (nsdest)
  }

  function ready(d) { data = d; fill(d.rates); run(); if (window.NSTrip) NSTrip.row('money', out); }
  var cached = null;
  try { cached = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  if (cached && cached.rates && Date.now() - cached.at < TTL) ready(cached);
  else fetch(API).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
    if (j.result !== 'success' || !j.rates) throw new Error('rates');
    var d = { rates: j.rates, date: new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10), at: Date.now() };
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {}
    ready(d);
  }).catch(function () {
    if (cached && cached.rates) { ready(cached); return; } // stale rates beat none
    out.innerHTML = '<p data-no-result>Today\'s rates could not be loaded. Check your connection and reload the page.</p>';
  });

  citySel.onchange = function () { var c = CITIES.filter(function (x) { return x[0] === citySel.value; })[0]; if (c && data) toSel.value = c[1]; run(); if (c && window.NSTrip) { NSTrip.pick({ city: NSTrip.slug(c[0]), name: c[0] }); NSTrip.row('money', out); } };
  $('cx-swap').onclick = function () { var f = fromSel.value; fromSel.value = toSel.value; toSel.value = f; run(); };
  [fromSel, toSel].forEach(function (s) { s.onchange = run; });
  amtIn.oninput = daysIn.oninput = run;
  form.addEventListener('submit', function (e) { e.preventDefault(); run(); });

  // Self-check (silent unless wrong): cross rate goes through USD; USD itself is 1; unknown currency is null.
  console.assert(Math.abs(conv(100, 'EUR', 'GBP', { EUR: 2, GBP: 1 }) - 50) < 1e-9, 'fx cross');
  console.assert(conv(10, 'USD', 'USD', {}) === 10, 'fx usd');
  console.assert(conv(1, 'XXX', 'USD', {}) === null, 'fx unknown');
})();
