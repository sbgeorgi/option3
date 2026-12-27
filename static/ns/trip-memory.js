/* NSTrip: the visitor's last trip, kept on this device only (localStorage ns_trip), so packing list, currency and jet lag reopen on it.
   Saved when a form is submitted or a city is picked, never from a shared link. Never store passport or Schengen dates here.
   NSTrip.save({city, name, ...})  adds to the trip; another city starts a new one
   NSTrip.pick({city, name})       the same, but never replaces a trip that has a flight date
   NSTrip.read()                   the trip, or null: none, damaged, storage blocked, or over (30 days past the travel date, 120 past the last save)
   NSTrip.row(tool, el)            "Your Tokyo trip: pack, money, jet lag" with Clear, after el */
(function () {
  'use strict';
  var KEY = 'ns_trip', DAY = 864e5;
  // Cities each tool lacks (tests/trip-memory.test.js compares with the tools' own lists): no link there, it would open on another city.
  var TOOLS = {
    pack: ['pack', '/packing-list.html', 'delhi sao-paulo toronto chicago los-angeles krakow rio-de-janeiro bogota cartagena'],
    money: ['money', '/currency.html', 'porto madrid valencia amsterdam vienna athens dubai marrakech delhi sydney sao-paulo new-york toronto chicago los-angeles'],
    jet: ['jet lag', '/jet-lag.html', 'krakow rio-de-janeiro bogota cartagena']
  };
  function slug(name) { return String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function read() {
    try {
      var t = JSON.parse(window.localStorage.getItem(KEY));
      if (!t || typeof t.city !== 'string' || typeof t.name !== 'string' || (t.date && typeof t.date !== 'string')) return null;
      var end = /^\d{4}-\d{2}-\d{2}$/.test(t.date || '') ? Date.parse(t.date) + 30 * DAY : t.at + 120 * DAY;
      if (end > Date.now()) return t;
      clear(); // the trip is over: its packing list goes with it
      return null;
    } catch (e) { return null; }
  }
  function save(part) {
    var t = read();
    t = Object.assign(t && t.city === part.city ? t : {}, part, { at: Date.now() });
    try { window.localStorage.setItem(KEY, JSON.stringify(t)); } catch (e) { /* no storage: the tools work without memory */ }
  }
  function clear() { try { window.localStorage.removeItem(KEY); window.localStorage.removeItem('ns_pack_last'); } catch (e) { /* no storage */ } }
  // A currency pick is often just browsing: it never replaces a trip that has a flight.
  function pick(part) { var t = read(); if (!t || !t.date || t.city === part.city) save(part); }
  function row(tool, el) {
    var t = read(), p = document.getElementById('ns-trip');
    if (p) p.remove();
    if (!t) return;
    p = document.createElement('p');
    p.id = 'ns-trip';
    p.className = 'meta pk-act';
    p.append('Your ' + t.name + ' trip: ');
    Object.keys(TOOLS).filter(function (k) { return k === tool || TOOLS[k][2].split(' ').indexOf(t.city) < 0; }).forEach(function (k, i) {
      var a = document.createElement(k === tool ? 'strong' : 'a');
      if (k === tool) a.setAttribute('aria-current', 'page');
      a.textContent = TOOLS[k][0];
      if (k !== tool) a.href = TOOLS[k][1];
      p.append(i ? ', ' : '', a);
    });
    p.append('. Kept on this device only. ');
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn sec';
    b.textContent = 'Clear';
    b.setAttribute('aria-label', 'Clear the saved ' + t.name + ' trip');
    b.onclick = function () {
      clear(); p.remove();
      var sh = el.querySelector('[data-share]');
      if (sh && !sh.getAttribute('data-share-url')) sh.setAttribute('data-share-url', location.href); // Share still sends the plan on screen
      history.replaceState(null, '', location.pathname); // or a reload would bring the trip back from the address
      el.tabIndex = -1; el.focus({ preventScroll: true });
    };
    p.append(b);
    el.after(p);
  }
  window.NSTrip = { slug: slug, read: read, save: save, pick: pick, row: row, TOOLS: TOOLS };
})();
