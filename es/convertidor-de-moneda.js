// Convertidor de moneda (es-419): tasas de mercado de ExchangeRate-API (open access, base USD), guardadas un día en localStorage.
// Misma fuente que /currency.js: el BCE no publica COP, PEN, CLP ni ARS.
(function () {
  'use strict';
  var API = 'https://open.er-api.com/v6/latest/USD', KEY = 'ns-fx-usd', TTL = 864e5;
  var CITIES = [['Ciudad de México', 'MXN'], ['Cancún', 'MXN'], ['Bogotá', 'COP'], ['Medellín', 'COP'], ['Cartagena', 'COP'],
    ['Lima', 'PEN'], ['Cusco', 'PEN'], ['Santiago de Chile', 'CLP'], ['Buenos Aires', 'ARS'], ['Río de Janeiro', 'BRL'],
    ['São Paulo', 'BRL'], ['Madrid', 'EUR'], ['Barcelona', 'EUR'], ['Lisboa', 'EUR'], ['París', 'EUR'], ['Roma', 'EUR'],
    ['Londres', 'GBP'], ['Nueva York', 'USD'], ['Miami', 'USD'], ['Tokio', 'JPY'], ['Bangkok', 'THB']];
  // Moneda de partida según la región del navegador (es-MX -> MXN); si no hay, USD.
  var HOME = { MX: 'MXN', CO: 'COP', PE: 'PEN', CL: 'CLP', AR: 'ARS', ES: 'EUR', UY: 'UYU', BO: 'BOB', PY: 'PYG', GT: 'GTQ', CR: 'CRC', DO: 'DOP' };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // Conversión vía USD (también la usa la autoprueba): rates = unidades por 1 USD.
  function conv(amt, from, to, rates) {
    var r = Object.assign({ USD: 1 }, rates);
    if (!(from in r) || !(to in r)) return null;
    return amt / r[from] * r[to];
  }
  // "1500,50", "1.500,50" y "1,500.50" son 1500.5 y "1,500" es 1500; null si es negativo o no hay número.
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
    try { return new Intl.NumberFormat('es-419', { style: 'currency', currency: cur, maximumFractionDigits: v >= 1000 ? 0 : 2 }).format(v); }
    catch (e) { return v.toFixed(2) + ' ' + cur; }
  }
  function home() {
    var m = /-([A-Z]{2})$/i.exec(navigator.language || '');
    return m && HOME[m[1].toUpperCase()] || 'USD';
  }

  var form = $('cx-form'), out = $('result'), citySel = $('cx-city'), fromSel = $('cx-from'), toSel = $('cx-to'), amtIn = $('cx-amt'), daysIn = $('cx-days');
  var data = null;
  citySel.add(new Option('Cualquier ciudad (elige las monedas abajo)', ''));
  CITIES.forEach(function (c) { citySel.add(new Option(c[0] + ' (' + c[1] + ')', c[0])); });

  function fill(rates) {
    var cur = Object.keys(Object.assign({ USD: 1 }, rates)).sort();
    [fromSel, toSel].forEach(function (s) { s.innerHTML = ''; cur.forEach(function (c) { s.add(new Option(c === 'ARS' ? 'ARS (solo tasa oficial)' : c, c)); }); });
    var q = new URLSearchParams(location.search), city = CITIES.filter(function (c) { return c[0] === q.get('c'); })[0];
    var h = home();
    fromSel.value = cur.indexOf(q.get('f')) >= 0 ? q.get('f') : (cur.indexOf(h) >= 0 ? h : 'USD');
    toSel.value = cur.indexOf(q.get('t')) >= 0 ? q.get('t') : (city ? city[1] : (fromSel.value === 'EUR' ? 'USD' : 'EUR'));
    if (city) citySel.value = city[0];
    if (+q.get('a') >= 0 && q.get('a')) amtIn.value = String(+q.get('a')).replace(/^(\d+\.\d{3})$/, '$10'); // en un enlace el punto siempre es decimal: 2.125 se ve 2.1250
    if (+q.get('d') >= 1) daysIn.value = Math.min(3650, Math.floor(+q.get('d')));
  }

  function run() {
    if (!data) return;
    var from = fromSel.value, amt = num(amtIn.value, from), to = toSel.value, days = Math.floor(+daysIn.value || 0), city = citySel.value;
    if (amt === null) { if (window.NSResultQR) NSResultQR(null); out.innerHTML = '<p data-no-result>Escribe un monto, por ejemplo 1500 o 1,500.50.</p>'; return; }
    var v = conv(amt, from, to, data.rates);
    history.replaceState(null, '', '?a=' + amt + '&f=' + from + '&t=' + to + (city ? '&c=' + encodeURIComponent(city) : '') + (days >= 1 ? '&d=' + days : ''));
    if (window.NSResultQR) NSResultQR(v === null ? null : location.href);
    if (v === null) { out.innerHTML = '<p data-no-result>Esa moneda no está en las tasas de hoy.</p>'; return; }
    var html = '<p class="dc-big"' + (amt > 0 ? '' : ' data-no-result') + '><strong>' + esc(money(amt, from)) + ' = ' + esc(money(v, to)) + '</strong></p>';
    html += '<p class="meta">1 ' + from + ' = ' + esc(new Intl.NumberFormat('es-419', { maximumSignificantDigits: 5 }).format(conv(1, from, to, data.rates))) + ' ' + to + ' &middot; tasa de mercado del ' + esc(data.date) + '. Las tarjetas y casas de cambio agregan su margen.' + (from === 'ARS' || to === 'ARS' ? ' Peso argentino: solo tasa oficial.' : '') + '</p>';
    if (days >= 1 && amt > 0) {
      html += '<p>Tu presupuesto por día' + (city ? ' en ' + esc(city) : '') + ': <strong>' + esc(money(v / days, to)) + '</strong> al día durante ' + days + (days === 1 ? ' día' : ' días') + '.</p>';
    }
    html += '<p class="pk-act"><button type="button" class="btn sec" id="cx-share" data-share data-page-type="tool" data-copied="Enlace copiado">Compartir esta conversión</button></p>';
    html += '<p><a class="btn" href="/go/app/result/es-convertidor-de-moneda" rel="nofollow">Mira qué hacer' + (city ? ' en ' + esc(city) : ' allá') + ' con NomadSwipe</a></p>';
    out.innerHTML = html;
    window.NSDest && NSDest.apply(city); // la ciudad elegida va en el enlace a la app (?d= / nsdest)
  }

  function day(unix) {
    try { return new Intl.DateTimeFormat('es-419', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(unix * 1000)); }
    catch (e) { return new Date(unix * 1000).toISOString().slice(0, 10); }
  }
  function ready(d) { data = d; fill(d.rates); run(); }
  var cached = null;
  try { cached = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  if (cached && cached.rates && Date.now() - cached.at < TTL) ready(cached);
  else fetch(API).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
    if (j.result !== 'success' || !j.rates) throw new Error('rates');
    var d = { rates: j.rates, date: day(j.time_last_update_unix), at: Date.now() };
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {}
    ready(d);
  }).catch(function () {
    if (cached && cached.rates) { ready(cached); return; } // tasas viejas mejor que nada
    out.innerHTML = '<p data-no-result>No se pudieron cargar las tasas de hoy. Revisa tu conexión y recarga la página.</p>';
  });

  citySel.onchange = function () { var c = CITIES.filter(function (x) { return x[0] === citySel.value; })[0]; if (c && data) toSel.value = c[1]; run(); };
  $('cx-swap').onclick = function () { var f = fromSel.value; fromSel.value = toSel.value; toSel.value = f; run(); };
  [fromSel, toSel].forEach(function (s) { s.onchange = run; });
  amtIn.oninput = daysIn.oninput = run;
  form.addEventListener('submit', function (e) { e.preventDefault(); run(); });

  // Autoprueba (silenciosa si todo está bien): cruce vía USD; USD es 1; moneda desconocida da null.
  console.assert(Math.abs(conv(100, 'MXN', 'COP', { MXN: 20, COP: 4000 }) - 20000) < 1e-9, 'fx cruce');
  console.assert(conv(10, 'USD', 'USD', {}) === 10, 'fx usd');
  console.assert(conv(1, 'XXX', 'USD', {}) === null, 'fx desconocida');
})();
