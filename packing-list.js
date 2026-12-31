// Packing list by city, month and trip length. Climate from Open-Meteo's free archive (no key).
(function () {
  'use strict';
  var CITIES = {
    lisbon: ['Lisbon', 38.72, -9.14], porto: ['Porto', 41.15, -8.61], barcelona: ['Barcelona', 41.39, 2.17],
    madrid: ['Madrid', 40.42, -3.70], valencia: ['Valencia', 39.47, -0.38], paris: ['Paris', 48.86, 2.35],
    london: ['London', 51.51, -0.13], amsterdam: ['Amsterdam', 52.37, 4.90], berlin: ['Berlin', 52.52, 13.40],
    prague: ['Prague', 50.08, 14.44], budapest: ['Budapest', 47.50, 19.04], vienna: ['Vienna', 48.21, 16.37],
    rome: ['Rome', 41.90, 12.50], athens: ['Athens', 37.98, 23.73], istanbul: ['Istanbul', 41.01, 28.98],
    tbilisi: ['Tbilisi', 41.72, 44.79], dubai: ['Dubai', 25.20, 55.27], 'cape-town': ['Cape Town', -33.92, 18.42],
    marrakech: ['Marrakech', 31.63, -8.01], bangkok: ['Bangkok', 13.76, 100.50], 'chiang-mai': ['Chiang Mai', 18.79, 98.98],
    bali: ['Bali (Canggu)', -8.65, 115.14], hanoi: ['Hanoi', 21.03, 105.85], 'ho-chi-minh-city': ['Ho Chi Minh City', 10.82, 106.63],
    'kuala-lumpur': ['Kuala Lumpur', 3.14, 101.69], singapore: ['Singapore', 1.35, 103.82], tokyo: ['Tokyo', 35.68, 139.69],
    seoul: ['Seoul', 37.57, 126.98], 'mexico-city': ['Mexico City', 19.43, -99.13], medellin: ['Medellín', 6.24, -75.58],
    'buenos-aires': ['Buenos Aires', -34.60, -58.38], 'new-york': ['New York', 40.71, -74.01], sydney: ['Sydney', -33.87, 151.21]
  };
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  // climate: {hi, lo, rainShare} or null when the weather source failed; nights: 1..90.
  function buildList(climate, nights) {
    var days = nights + 1, wash = days > 7, n = Math.min(days, 7);
    var g = [];
    g.push(['Documents and money', ['Passport or ID (check it is valid 6 months past your return)', 'Visa or entry approval, if your route needs one',
      'Bank card plus a backup card kept apart', 'Travel insurance details', 'Booking confirmations saved offline']]);
    var clothes = [n + ' tops', (n + 1) + ' sets of underwear and socks', Math.max(1, Math.ceil(n / 3)) + ' pairs of trousers, shorts or skirts',
      'Sleepwear', 'Comfortable walking shoes'];
    if (wash) clothes.push('Laundry bag and travel detergent (you will wash once a week)');
    g.push(['Clothes for ' + nights + (nights === 1 ? ' night' : ' nights'), clothes]);
    if (climate) {
      var w = [];
      if (climate.hi >= 27) w.push('Sunscreen SPF 30+', 'Sun hat and sunglasses', 'Light, breathable clothes', 'Refillable water bottle');
      else if (climate.hi >= 18) w.push('Light layers for warm days', 'Sunglasses', 'Light jacket or sweater for evenings');
      if (climate.hi < 18) w.push('Long trousers', 'Warm sweater or fleece');
      if (climate.hi < 18 && climate.lo >= 5) w.push('Light jacket');
      if (climate.lo < 5) w.push('Warm insulated coat', 'Hat, scarf and gloves', 'Thermal base layer');
      if (climate.rainShare >= 0.3) w.push('Waterproof rain jacket', 'Compact umbrella', 'Shoes that dry fast');
      else if (climate.rainShare >= 0.15) w.push('Compact umbrella');
      g.push(['For the weather', w]);
    }
    g.push(['Electronics', ['Phone and charger', 'Plug adapter for your destination', 'Power bank', 'Earphones']]);
    g.push(['Health and toiletries', ['Prescription medicines (enough for the trip plus 3 days)', 'Basic first-aid kit and pain relief',
      'Toothbrush, toothpaste and travel-size toiletries']]);
    return g;
  }

  function climateFor(daily, month) {
    var hi = 0, lo = 0, wet = 0, c = 0;
    for (var i = 0; i < daily.time.length; i++) {
      if (+daily.time[i].slice(5, 7) !== month) continue;
      var a = daily.temperature_2m_max[i], b = daily.temperature_2m_min[i], p = daily.precipitation_sum[i];
      if (a == null || b == null || p == null) continue;
      hi += a; lo += b; wet += p >= 1 ? 1 : 0; c++;
    }
    return c ? { hi: hi / c, lo: lo / c, rainShare: wet / c, days: c } : null;
  }

  // Ticked items stay on this device, per city, month and nights. Storage can be blocked or full: the list then works without memory.
  function readTicks(store, key) { try { var a = JSON.parse(store().getItem(key)); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function writeTicks(store, key, items) { try { if (items.length) store().setItem(key, JSON.stringify(items)); else store().removeItem(key); } catch (e) { /* no storage */ } }

  // Saved ticks for items this render does not show (no weather items when the source is down) are kept.
  function mergeTicks(saved, shown, ticked) { return saved.filter(function (s) { return shown.indexOf(s) < 0; }).concat(ticked); }

  // The last list made on this device: {city, month, nights}, or null.
  function lastList(trip) {
    var l = null;
    try { l = JSON.parse(window.localStorage.getItem('ns_pack_last')); } catch (e) { /* no storage */ }
    l = l && Object.prototype.hasOwnProperty.call(CITIES, l.city) ? { city: l.city, month: l.month, nights: l.nights } : null;
    if (!trip || !Object.prototype.hasOwnProperty.call(CITIES, trip.city)) return l;
    if (!l || l.city !== trip.city) return { city: trip.city, month: trip.month || '' };
    return { city: l.city, month: trip.month || l.month, nights: l.nights }; // trip.month: from the last list or flight, whichever is newer
  }

  // What a new list adds to the saved trip. A flight outside the list's month or the one before belongs to another trip: its dates go.
  function tripPart(trip, city, month) {
    var part = { city: city, name: CITIES[city][0].replace(/ \(.*/, ''), month: month };
    if (trip && trip.date && (month - trip.date.slice(5, 7) + 12) % 12 > 1) part.date = part.arrive = '';
    return part;
  }

  if (typeof module !== 'undefined') { module.exports = { tripPart: tripPart, mergeTicks: mergeTicks, readTicks: readTicks, writeTicks: writeTicks, buildList: buildList, climateFor: climateFor, CITIES: CITIES }; return; }

  var $ = function (id) { return document.getElementById(id); };
  var form = $('pk-form'), out = $('result'), citySel = $('pk-city'), monthSel = $('pk-month'), nightsIn = $('pk-nights');
  Object.keys(CITIES).forEach(function (k) { citySel.add(new Option(CITIES[k][0], k)); });
  MONTHS.forEach(function (m, i) { monthSel.add(new Option(m, String(i + 1))); });
  var q = new URLSearchParams(location.search);
  // A bare visit reopens the last list, or the trip saved by another tool when that one is for another city; a link that names a city, month or nights wins.
  if (!q.has('city') && !q.has('month') && !q.has('nights')) q = new URLSearchParams(lastList(window.NSTrip && NSTrip.read()) || {});
  citySel.value = Object.prototype.hasOwnProperty.call(CITIES, q.get('city')) ? q.get('city') : 'lisbon';
  var qm = +q.get('month'); monthSel.value = String(qm >= 1 && qm <= 12 ? qm : new Date().getMonth() + 1);
  var chose = Object.prototype.hasOwnProperty.call(CITIES, q.get('city')); // the default city is not a pick: no app link until a link or the visitor names one
  var qn = +q.get('nights'); nightsIn.value = String(qn >= 1 && qn <= 90 ? Math.round(qn) : 7);

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var store = function () { return window.localStorage; };
  function render(groups, note, key, cls, line) {
    var was = readTicks(store, key), h = '<p class="' + (cls || 'ok') + '">' + esc(note) + '</p>', id = 0;
    groups.forEach(function (gr) {
      h += '<h3>' + esc(gr[0]) + '</h3><ul class="pk-list">';
      gr[1].forEach(function (it) { id++; h += '<li><label><input type="checkbox" id="pk' + id + '" value="' + esc(it) + '"' + (was.indexOf(it) >= 0 ? ' checked' : '') + '> ' + esc(it) + '</label></li>'; });
      h += '</ul>';
    });
    h += '<p class="pk-act"><button type="button" class="btn sec" id="pk-print">Print</button> <button type="button" class="btn sec" id="pk-share" data-share data-page-type="tool" data-share-line="' + esc(line) + '">Share this list</button></p>';
    var picked = key.split(':')[1];
    if (chose) h += '<p><a class="btn" href="/go/app/result/packing-list" rel="nofollow">' + (window.NSDest && NSDest.slug(picked) ? 'See what to do in ' + esc(CITIES[picked][0]) + ' in NomadSwipe' : 'See what to do there in NomadSwipe') + '</a></p>';
    if (chose && window.NSDest && window.NSDest.deck && window.NSDest.deck(picked)) h += '<p><a href="/discover?city=' + window.NSDest.deck(picked) + '&amp;utm_source=nomadswipe.com&amp;utm_medium=tool&amp;utm_campaign=city-deck">Swipe ' + esc(CITIES[picked][0]) + ' places here, no install</a></p>';
    out.innerHTML = h;
    window.NSDest && NSDest.apply(chose ? picked : ''); // ?d= on the store links
    if (window.NSResultQR) window.NSResultQR(location.href);
    out.onchange = function () {
      var vals = function (sel) { return Array.prototype.map.call(out.querySelectorAll(sel), function (i) { return i.value; }); };
      writeTicks(store, key, mergeTicks(readTicks(store, key), vals('input'), vals('input:checked')));
    };
    $('pk-print').onclick = function () { window.print(); };
  }

  var asked = 0;
  function run() {
    var key = citySel.value, c = CITIES[key], month = +monthSel.value;
    var nights = Math.min(90, Math.max(1, Math.round(+nightsIn.value) || 7));
    nightsIn.value = String(nights);
    history.replaceState(null, '', '?' + (chose ? 'city=' + key + '&' : '') + 'month=' + month + '&nights=' + nights); // an unpicked default city stays out of the address
    var tickKey = 'ns_pack:' + key + ':' + month + ':' + nights;
    var head = 'Packing list: ' + c[0] + ', ' + nights + (nights === 1 ? ' night' : ' nights') + ' in ' + MONTHS[month - 1];
    if (window.NSResultQR) window.NSResultQR(null);
    out.innerHTML = '<p data-no-result>Reading the weather for ' + esc(c[0]) + '…</p>';
    var y = new Date().getFullYear();
    var url = 'https://archive-api.open-meteo.com/v1/archive?latitude=' + c[1] + '&longitude=' + c[2] + '&start_date=' + (y - 3) +
      '-01-01&end_date=' + (y - 1) + '-12-31&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto';
    var mine = ++asked; // only the newest answer may draw: a slow one for the month before came last and won
    fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      if (mine !== asked) return;
      var cl = climateFor(d.daily, month);
      if (!cl) throw new Error('no days');
      render(buildList(cl, nights), c[0] + ' in ' + MONTHS[month - 1] + ', ' + (y - 3) + '–' + (y - 1) + ' average: highs ' + Math.round(cl.hi) +
        ' °C, lows ' + Math.round(cl.lo) + ' °C, rain on ' + Math.round(cl.rainShare * 100) + '% of days.', tickKey, '', head + ' (average highs ' + Math.round(cl.hi) + ' °C, lows ' + Math.round(cl.lo) + ' °C, rain on ' + Math.round(cl.rainShare * 100) + '% of days)');
    }).catch(function () {
      if (mine !== asked) return;
      render(buildList(null, nights), 'The weather source did not answer, so this list has no weather items. Try again in a minute.', tickKey, 'hint', head);
    });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); chose = true; run();
    if (window.NSTrip) NSTrip.save(tripPart(NSTrip.read(), citySel.value, monthSel.value)); // first: it clears an ended trip and its list
    try { window.localStorage.setItem('ns_pack_last', JSON.stringify({ city: citySel.value, month: monthSel.value, nights: nightsIn.value })); } catch (err) { /* no storage */ }
    if (window.NSTrip) NSTrip.row('pack', out);
  });
  run();
  if (window.NSTrip) NSTrip.row('pack', out);
})();
