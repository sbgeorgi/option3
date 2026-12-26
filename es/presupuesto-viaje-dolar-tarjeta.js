// Presupuesto de viaje en dólares para quien paga desde Argentina (es-AR): oficial, tarjeta (oficial + recargo) y MEP.
// Todas las cotizaciones las escribe la persona: no hay descarga ni scraping, y nada sale del navegador salvo el enlace que la persona comparte.
(function () {
  'use strict';
  // Ciudades de los mazos de la app (data/city-places-2026-12.json) sin Buenos Aires, porque ahí se paga en pesos. [nombre, moneda local]
  var CITIES = [['Oporto', 'euros (EUR)'], ['Atenas', 'euros (EUR)'], ['Chiang Mai', 'baht (THB)'], ['Nueva York', 'dólares (USD)'],
    ['Chicago', 'dólares (USD)'], ['Lisboa', 'euros (EUR)'], ['Tucson', 'dólares (USD)'], ['Ciudad de México', 'pesos mexicanos (MXN)'],
    ['Barcelona', 'euros (EUR)'], ['Viena', 'euros (EUR)'], ['Bruselas', 'euros (EUR)'], ['Mobile, Alabama', 'dólares (USD)'], ['Las Vegas', 'dólares (USD)']];

  // Costo en pesos de un presupuesto en dólares. Devuelve null si falta un dato válido (cotización <= 0, presupuesto < 0, recargo < 0).
  function calc(usd, official, pct, mep, days) {
    if (!(usd >= 0) || !(official > 0) || !(mep > 0) || !(pct >= 0)) return null;
    var card = official * (1 + pct / 100);
    var rows = { oficial: usd * official, tarjeta: usd * card, mep: usd * mep };
    var perDay = days >= 1 ? { oficial: rows.oficial / days, tarjeta: rows.tarjeta / days, mep: rows.mep / days } : null;
    return { card: card, rows: rows, perDay: perDay, cardVsMep: rows.tarjeta - rows.mep };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { calc: calc, CITIES: CITIES }; return; }

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ars(v) { return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(v); }
  function rate(v) { return new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(v); }

  var citySel = $('pv-city'), out = $('result');
  citySel.add(new Option('Otro destino', ''));
  CITIES.forEach(function (c) { citySel.add(new Option(c[0], c[0])); });

  var fields = { ciudad: citySel, usd: $('pv-usd'), dias: $('pv-days'), oficial: $('pv-off'), recargo: $('pv-pct'), mep: $('pv-mep') };
  if (window.FormURL) {
    FormURL.restore(fields); // un enlace compartido abre con sus números
    if (new URLSearchParams(location.search).get('dias') === '') fields.dias.value = ''; // compartido sin días
  }

  // Enlace con los números tal como se calcularon; null si alguno no entra en lo que FormURL acepta al abrir.
  function link(days) {
    var q = new URLSearchParams(), ok = true;
    Object.keys(fields).forEach(function (k) {
      var el = fields[k], v = k === 'ciudad' ? el.value : k === 'dias' ? (days >= 1 ? String(days) : '') : String(parseFloat(el.value));
      q.set(k, v);
      if (!(k === 'dias' && !v) && !FormURL.allowed(el, v)) ok = false;
    });
    return ok ? location.origin + location.pathname + '?' + q : null;
  }

  function run() {
    $('share-row').hidden = true;
    var usd = parseFloat($('pv-usd').value), days = parseInt($('pv-days').value, 10);
    var r = calc(usd, parseFloat($('pv-off').value), parseFloat($('pv-pct').value), parseFloat($('pv-mep').value), days);
    if (!r) { out.innerHTML = '<p data-no-result>Completá el presupuesto y las tres cotizaciones con números mayores a cero (el recargo puede ser 0).</p>'; return; }
    var city = CITIES.filter(function (c) { return c[0] === citySel.value; })[0];
    var h = '<h3>' + esc(city ? 'Presupuesto para ' + city[0] : 'Tu presupuesto') + ': USD ' + esc(rate(usd)) + (days >= 1 ? ' en ' + days + ' días' : '') + '</h3>';
    h += '<table><thead><tr><th scope="col">Cotización</th><th scope="col">Pesos por dólar</th><th scope="col">Costo en pesos</th>' + (r.perDay ? '<th scope="col">Por día</th>' : '') + '</tr></thead><tbody>';
    [['Dólar oficial', $('pv-off').value, 'oficial'], ['Dólar tarjeta (oficial + ' + rate(parseFloat($('pv-pct').value)) + ' %)', r.card, 'tarjeta'], ['Dólar MEP', $('pv-mep').value, 'mep']].forEach(function (x) {
      h += '<tr><th scope="row">' + esc(x[0]) + '</th><td>' + esc(rate(+x[1])) + '</td><td><strong>' + esc(ars(r.rows[x[2]])) + '</strong></td>' + (r.perDay ? '<td>' + esc(ars(r.perDay[x[2]])) + '</td>' : '') + '</tr>';
    });
    h += '</tbody></table>';
    var d = r.cardVsMep;
    h += '<p>Con estos números, pagar con tarjeta cuesta ' + esc(ars(Math.abs(d))) + (d > 0 ? ' más' : d < 0 ? ' menos' : ' lo mismo') + ' que comprar los dólares al MEP.</p>';
    if (city) h += '<p class="meta">En ' + esc(city[0]) + ' se paga en ' + esc(city[1]) + '. Si tu presupuesto está en otra moneda, pasalo a dólares antes con el <a href="/es/convertidor-de-moneda.html">convertidor de moneda</a>.</p>';
    out.innerHTML = h;
    var url = window.FormURL && link(days);
    if (url) { // los números van solo en el enlace compartido, nunca en la dirección de la página
      $('share').setAttribute('data-share-url', url);
      $('share-row').hidden = false;
    }
  }

  var form = $('pv-form');
  form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
  form.addEventListener('input', run);
  run();

  // Autoprueba (silenciosa si todo está bien).
  console.assert(Math.abs(calc(100, 1000, 30, 1100, 10).rows.tarjeta - 130000) < 1e-6, 'tarjeta');
  console.assert(calc(100, 0, 30, 1100, 10) === null, 'oficial inválido');
})();
