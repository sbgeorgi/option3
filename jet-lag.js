// Jet lag plan between two cities: shift sleep before the flight, then time daylight on arrival. Offsets from the browser's own time zone data.
(function () {
  'use strict';
  var CITIES = {
    lisbon: ['Lisbon', 'Europe/Lisbon'], porto: ['Porto', 'Europe/Lisbon'], barcelona: ['Barcelona', 'Europe/Madrid'],
    madrid: ['Madrid', 'Europe/Madrid'], valencia: ['Valencia', 'Europe/Madrid'], paris: ['Paris', 'Europe/Paris'],
    london: ['London', 'Europe/London'], amsterdam: ['Amsterdam', 'Europe/Amsterdam'], berlin: ['Berlin', 'Europe/Berlin'],
    prague: ['Prague', 'Europe/Prague'], budapest: ['Budapest', 'Europe/Budapest'], vienna: ['Vienna', 'Europe/Vienna'],
    rome: ['Rome', 'Europe/Rome'], athens: ['Athens', 'Europe/Athens'], istanbul: ['Istanbul', 'Europe/Istanbul'],
    tbilisi: ['Tbilisi', 'Asia/Tbilisi'], dubai: ['Dubai', 'Asia/Dubai'], delhi: ['Delhi', 'Asia/Kolkata'],
    'cape-town': ['Cape Town', 'Africa/Johannesburg'], marrakech: ['Marrakech', 'Africa/Casablanca'],
    bangkok: ['Bangkok', 'Asia/Bangkok'], 'chiang-mai': ['Chiang Mai', 'Asia/Bangkok'], bali: ['Bali', 'Asia/Makassar'],
    hanoi: ['Hanoi', 'Asia/Ho_Chi_Minh'], 'ho-chi-minh-city': ['Ho Chi Minh City', 'Asia/Ho_Chi_Minh'],
    'kuala-lumpur': ['Kuala Lumpur', 'Asia/Kuala_Lumpur'], singapore: ['Singapore', 'Asia/Singapore'],
    tokyo: ['Tokyo', 'Asia/Tokyo'], seoul: ['Seoul', 'Asia/Seoul'], sydney: ['Sydney', 'Australia/Sydney'],
    'mexico-city': ['Mexico City', 'America/Mexico_City'], medellin: ['Medellín', 'America/Bogota'],
    'sao-paulo': ['São Paulo', 'America/Sao_Paulo'], 'buenos-aires': ['Buenos Aires', 'America/Argentina/Buenos_Aires'],
    'new-york': ['New York', 'America/New_York'], toronto: ['Toronto', 'America/Toronto'], chicago: ['Chicago', 'America/Chicago'],
    'los-angeles': ['Los Angeles', 'America/Los_Angeles']
  };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // Minutes the zone is ahead of UTC at instant d.
  function offsetMin(tz, d) {
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
      .formatToParts(d).forEach(function (x) { p[x.type] = +x.value; });
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) - d.getTime()) / 60000);
  }
  function hm(m) { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  function mins(s) { var t = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return t && +t[1] < 24 && +t[2] < 60 ? +t[1] * 60 + +t[2] : null; }

  // Pure plan, also used by the self-check below. diff: destination minus home, minutes.
  function plan(diff, bed, wake) {
    if (diff > 720) diff -= 1440;
    if (diff < -720) diff += 1440;
    var east = diff > 0, gap = Math.abs(diff), pre = [], s = east ? -1 : 1;
    for (var i = 1; i <= 3; i++) { var sh = Math.min(i * 60, gap); pre.push({ bed: bed + s * sh, wake: wake + s * sh, shift: sh }); }
    var left = gap - Math.min(180, gap), rate = east ? 60 : 90;
    return { east: east, gap: gap, pre: pre, left: left, days: Math.ceil(left / rate) };
  }

  function utcOf(tz, date, min) { // wall-clock minutes after that date's midnight in tz, as epoch ms
    var local = Date.parse(date + 'T00:00:00Z') + min * 60000, t = local - offsetMin(tz, new Date(local)) * 60000;
    return local - offsetMin(tz, new Date(t)) * 60000; // second pass lands on the right side of a clock change
  }
  function bedAt(rowBed, bed) { return (bed < 720 ? bed + 1440 : bed) + rowBed - bed; } // a bedtime before noon counts as after midnight
  function addDays(date, n) { return new Date(Date.parse(date + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
  // The arrival date keeps `want` if its first bedtime falls after the last home wake-up and within 3 days of travel; otherwise it is guessed.
  // shortcut: the guess knows no flight times (next day from 5 hours ahead, two days for the long way to Sydney or Bali); the field is editable.
  function arrival(want, iso, a, b, raw, p, bed, wake) {
    var home = utcOf(a[1], addDays(iso, -1), bedAt(p.pre[2].bed, bed) + (wake - bed + 1440) % 1440), first = iso;
    for (var i = 0; i < 3 && utcOf(b[1], first, bedAt(bed, bed)) <= home; i++) first = addDays(first, 1);
    if (/^\d{4}-\d{2}-\d{2}$/.test(want) && want >= first && want <= addDays(iso, 3)) return want;
    var guess = addDays(iso, raw >= 600 && /Sydney|Makassar/.test(b[1]) ? 2 : raw >= 300 ? 1 : 0);
    return guess > first ? guess : first;
  }

  // One bed and one wake event per plan row, at that row's zone, written as UTC (no VTIMEZONE needed). A row's wake is the morning after its bedtime.
  function calendar(rows, bed, wake, link, app, uid, stamp) {
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NomadSwipe//Jet lag plan//EN', 'CALSCALE:GREGORIAN'];
    var z = function (t) { return new Date(t).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'; };
    rows.forEach(function (r, i) {
      var start = bedAt(r.bed, bed);
      [['bed', 'bedtime', start, r.bed], ['wake', 'wake up', start + (wake - bed + 1440) % 1440, r.wake]].forEach(function (e) {
        var t = utcOf(r.tz, r.date, e[2]);
        lines.push('BEGIN:VEVENT', 'UID:jetlag-' + uid + '-' + i + '-' + e[0] + '@nomadswipe.com', 'DTSTAMP:' + stamp, 'DTSTART:' + z(t), 'DTEND:' + z(t + 900000),
          'SUMMARY:Jet lag: ' + e[1] + ' ' + hm(e[3]) + ' (' + r.city + ' time)', 'DESCRIPTION:Your jet lag plan: ' + link + '\\nPlan what to see on NomadSwipe: ' + app, 'END:VEVENT');
      });
    });
    lines.push('END:VCALENDAR');
    return lines.map(window.NSIcs.fold).join('\r\n') + '\r\n';
  }

  var form = $('jl-form'), fromSel = $('jl-from'), toSel = $('jl-to'), bedIn = $('jl-bed'), wakeIn = $('jl-wake'), dateIn = $('jl-date'), out = $('result'), arriveIn = $('jl-arrive');
  Object.keys(CITIES).forEach(function (k) {
    fromSel.add(new Option(CITIES[k][0], k));
    toSel.add(new Option(CITIES[k][0], k));
  });
  var q = new URLSearchParams(location.search), soon = new Date(Date.now() + 14 * 864e5), trip = window.NSTrip && NSTrip.read();
  // A bare visit reopens the trip saved on this device; a link that names any part of a flight wins.
  if (trip && city(trip.city, '') && !['from', 'to', 'bed', 'wake', 'date', 'arrive'].some(function (k) { return q.has(k); })) {
    q = new URLSearchParams({ to: trip.city });
    ['from', 'bed', 'wake', 'date', 'arrive'].forEach(function (k) { if (trip[k]) q.set(k, trip[k]); });
  }
  function city(k, other) { return Object.prototype.hasOwnProperty.call(CITIES, k) ? k : other; } // not ?from=constructor
  fromSel.value = city(q.get('from'), q.get('to') === 'new-york' ? 'london' : 'new-york');
  toSel.value = city(q.get('to'), 'lisbon');
  bedIn.value = mins(q.get('bed')) !== null ? q.get('bed') : '23:00';
  wakeIn.value = mins(q.get('wake')) !== null ? q.get('wake') : '07:00';
  dateIn.value = /^\d{4}-\d{2}-\d{2}$/.test(q.get('date') || '') ? q.get('date') : soon.toISOString().slice(0, 10);
  arriveIn.value = q.get('arrive') || '';
  var chose = city(q.get('to'), '') !== ''; // the default destination is not a pick: no ?d= until the visitor (or their link) names one
  var picked = !!arriveIn.value; // the visitor's own arrival date holds until the route or travel date changes
  arriveIn.addEventListener('change', function () { picked = true; });
  [fromSel, toSel, dateIn].forEach(function (el) { el.addEventListener('change', function () { picked = false; }); });

  function run() {
    if (window.NSResultQR) window.NSResultQR(null);
    var a = CITIES[fromSel.value], b = CITIES[toSel.value], bed = mins(bedIn.value), wake = mins(wakeIn.value);
    if (bed === null) bed = 1380;
    if (wake === null) wake = 420;
    var day = new Date(dateIn.value + 'T12:00:00Z');
    if (isNaN(day)) day = soon;
    var iso = day.toISOString().slice(0, 10), query = '?from=' + fromSel.value + '&to=' + toSel.value + '&bed=' + hm(bed) + '&wake=' + hm(wake) + '&date=' + iso;
    var raw = offsetMin(b[1], day) - offsetMin(a[1], day), p = plan(raw, bed, wake);
    var want = picked ? arriveIn.value : '', arrive = arrival(want, iso, a, b, raw, p, bed, wake);
    var moved = want && want !== arrive ? '<p class="hint"><strong>That arrival date does not fit this flight, so the plan uses ' + arrive + '.</strong></p>' : '';
    arriveIn.value = arrive;
    query += '&arrive=' + arrive;
    history.replaceState(null, '', chose ? query : query.replace(/&to=[^&]*/, '')); // an unpicked default city stays out of the address
    if (p.gap < 60) {
      out.innerHTML = moved + '<p><strong>' + esc(a[0]) + ' and ' + esc(b[0]) + (p.gap ? ' are less than an hour apart' : ' share the same clock') +
        ' on that date.</strong> No sleep shift needed: keep your usual ' + hm(bed) + ' to ' + hm(wake) + '.</p>' + play(b[0]);
      wire();
      dest(b[0]);
      return;
    }
    var html = moved + '<p><strong>' + esc(b[0]) + ' is ' + hours(Math.abs(raw)) + (raw > 0 ? ' ahead of ' : ' behind ') + esc(a[0]) + ' on that date.</strong> ' +
      (Math.abs(raw) > 720 ? 'Your body clock takes the shorter way round: ' + hours(p.gap) + ' ' + (p.east ? 'earlier' : 'later') + '.' :
        'Your body clock has to move ' + (p.east ? 'earlier' : 'later') + '.') + '</p>';
    html += '<table class="jl-t"><caption>Your sleep plan</caption><thead><tr><th scope="col">Day</th><th scope="col">Bed</th><th scope="col">Wake</th><th scope="col">Clock</th></tr></thead><tbody>';
    var names = ['3 days before', '2 days before', 'Day before you fly'];
    p.pre.forEach(function (r, i) {
      html += '<tr><td>' + names[i] + '</td><td>' + hm(r.bed) + '</td><td>' + hm(r.wake) + '</td><td>' + esc(a[0]) + ' time</td></tr>';
    });
    html += '<tr><td>Arrival day (' + arrive + ') and after</td><td>' + hm(bed) + '</td><td>' + hm(wake) + '</td><td>' + esc(b[0]) + ' time</td></tr></tbody></table>';
    var tips = [];
    tips.push(p.pre[2].shift >= p.gap ? 'Three days of shifting covers the whole gap, so you should land close to local time.' :
      'After three days of shifting, a gap of ' + hours(p.left) + ' remains. Expect about ' + p.days + (p.days === 1 ? ' day' : ' days') + ' in ' + esc(b[0]) + ' to feel normal.');
    if (p.east && p.gap >= 480) tips.push('For the first two mornings in ' + esc(b[0]) + ', keep out of bright light before about 10:00, then get outside in late morning. Early light this far east can push your clock the wrong way.');
    else if (p.east) tips.push('In ' + esc(b[0]) + ', get outdoor light in the morning and keep evenings dim.');
    else tips.push('In ' + esc(b[0]) + ', get outdoor light in the late afternoon and evening, and keep early mornings dim.');
    tips.push('Stay up until ' + hm(bed) + ' local time on arrival day. If you must nap, keep it under 30 minutes and before 15:00.');
    tips.push('Skip caffeine after 14:00 local time and alcohol on the flight.');
    html += '<ul>' + tips.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>';
    html += '<p class="meta">A general guide, not medical advice. Ask a doctor before using sleep aids or melatonin.</p>';
    out.innerHTML = html + play(b[0], !!window.NSIcs);
    if (window.NSResultQR) window.NSResultQR(location.href);
    wire();
    dest(b[0]);
    if (!window.NSIcs) return;
    var rows = p.pre.map(function (r, i) {
      return { date: new Date(day.getTime() - (3 - i) * 864e5).toISOString().slice(0, 10), tz: a[1], city: a[0], bed: r.bed, wake: r.wake };
    }).concat({ date: arrive, tz: b[1], city: b[0], bed: bed, wake: wake });
    var uid = fromSel.value + '-' + toSel.value + '-' + iso;
    var city = chose && window.NSDest ? window.NSDest.slug(b[0]) : '';
    var start = function (r) { return utcOf(r.tz, r.date, bedAt(r.bed, bed)); };
    var next = rows.filter(function (r) { return start(r) > Date.now(); })[0], at = next && start(next); // a trip this week: skip nights already gone
    var z = function (t) { return new Date(t).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'; };
    var g = next && window.NSIcs.gcalButton && window.NSIcs.gcalButton('Add next bedtime to Google Calendar', window.NSIcs.gcalUrl(
      'Jet lag: bedtime ' + hm(next.bed) + ' (' + next.city + ' time)', z(at), z(at + 900000),
      'Your jet lag plan: https://nomadswipe.com/jet-lag.html' + query), 'jet_lag_gcal_open');
    if (g) { g.className = 'btn sec'; $('jl-ics').after(' ', g); }
    $('jl-ics').onclick = function () {
      var stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
      window.NSIcs.save(calendar(rows, bed, wake, 'https://nomadswipe.com/jet-lag.html' + query,
        'https://nomadswipe.com/go/app/ics/jet-lag' + (city ? '?d=' + city : ''), uid, stamp), 'jet-lag-plan.ics');
      if (window.gtag) window.gtag('event', 'jet_lag_ics_download');
    };
  }
  function dest(name) { if (window.NSDest) window.NSDest.apply(chose ? name : ''); } // ?d= on the store links
  function wire() {
    $('jl-print').onclick = function () { window.print(); };
  }
  function hours(m) { var h = Math.floor(m / 60), r = m % 60; return h + (h === 1 ? ' hour' : ' hours') + (r ? ' ' + r + ' minutes' : ''); }
  function play(city, ics) {
    return '<p class="pk-act"><button type="button" class="btn sec" id="jl-print">Print</button> <button type="button" class="btn sec" id="jl-share" data-share data-page-type="tool">Share this plan</button>' +
      (ics ? ' <button type="button" class="btn sec" id="jl-ics">Add to my calendar</button>' : '') + '</p>' +
      '<p><a class="btn" href="/go/app/result/jet-lag" rel="nofollow">Plan what to see in ' + esc(city) + ' on NomadSwipe (Android or iPhone)</a></p>' +
      (chose && window.NSDest && window.NSDest.deck && window.NSDest.deck(city) ? '<p><a href="/discover?city=' + window.NSDest.deck(city) + '&amp;utm_source=nomadswipe.com&amp;utm_medium=tool&amp;utm_campaign=city-deck">Swipe ' + esc(city) + ' places here, no install</a></p>' : '');
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); chose = true; run();
    if (window.NSTrip) {
      NSTrip.save({ city: toSel.value, name: CITIES[toSel.value][0], from: fromSel.value, bed: bedIn.value, wake: wakeIn.value, date: dateIn.value, arrive: arriveIn.value, month: String(+dateIn.value.slice(5, 7) || '') });
      NSTrip.row('jet', out);
    }
  });
  run();
  if (window.NSTrip) NSTrip.row('jet', out);

  // Self-check (runs once, silent unless wrong): east 5 h from 23:00 shifts bed to 20:00 by the day before; 2 h left at 1 h/day.
  var t = plan(300, 1380, 420);
  console.assert(t.east && hm(t.pre[2].bed) === '20:00' && t.left === 120 && t.days === 2, 'jet-lag plan east');
  t = plan(-1260, 1380, 420); // 21 h behind wraps to 3 h ahead
  console.assert(t.east && t.gap === 180 && t.left === 0, 'jet-lag plan wrap');
  t = plan(-540, 1380, 420); // 9 h west: 6 h left at 1.5 h/day
  console.assert(!t.east && hm(t.pre[0].bed) === '00:00' && t.days === 4, 'jet-lag plan west');
})();
