// Lista de mala por cidade, mês e número de noites (pt-BR twin of packing-list.js; same rule table).
// Clima da API de arquivo gratuita do Open-Meteo (sem chave).
(function () {
  'use strict';
  var CITIES = {
    'buenos-aires': ['Buenos Aires', -34.60, -58.38], santiago: ['Santiago', -33.45, -70.67], montevideo: ['Montevidéu', -34.90, -56.16],
    lisbon: ['Lisboa', 38.72, -9.14], porto: ['Porto', 41.15, -8.61], miami: ['Miami', 25.76, -80.19], orlando: ['Orlando', 28.54, -81.38],
    'new-york': ['Nova York', 40.71, -74.01], cancun: ['Cancún', 21.16, -86.85], 'punta-cana': ['Punta Cana', 18.58, -68.40],
    paris: ['Paris', 48.86, 2.35], madrid: ['Madri', 40.42, -3.70], barcelona: ['Barcelona', 41.39, 2.17], rome: ['Roma', 41.90, 12.50],
    london: ['Londres', 51.51, -0.13], valencia: ['Valência', 39.47, -0.38], amsterdam: ['Amsterdã', 52.37, 4.90], berlin: ['Berlim', 52.52, 13.40],
    prague: ['Praga', 50.08, 14.44], budapest: ['Budapeste', 47.50, 19.04], vienna: ['Viena', 48.21, 16.37], athens: ['Atenas', 37.98, 23.73],
    istanbul: ['Istambul', 41.01, 28.98], tbilisi: ['Tbilisi', 41.72, 44.79], dubai: ['Dubai', 25.20, 55.27], 'cape-town': ['Cidade do Cabo', -33.92, 18.42],
    marrakech: ['Marrakech', 31.63, -8.01], bangkok: ['Bangkok', 13.76, 100.50], 'chiang-mai': ['Chiang Mai', 18.79, 98.98],
    bali: ['Bali (Canggu)', -8.65, 115.14], hanoi: ['Hanói', 21.03, 105.85], 'ho-chi-minh-city': ['Cidade de Ho Chi Minh', 10.82, 106.63],
    'kuala-lumpur': ['Kuala Lumpur', 3.14, 101.69], singapore: ['Singapura', 1.35, 103.82], tokyo: ['Tóquio', 35.68, 139.69],
    seoul: ['Seul', 37.57, 126.98], 'mexico-city': ['Cidade do México', 19.43, -99.13], medellin: ['Medellín', 6.24, -75.58],
    sydney: ['Sydney', -33.87, 151.21]
  };
  var MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function buildList(climate, nights) {
    var days = nights + 1, wash = days > 7, n = Math.min(days, 7);
    var g = [];
    g.push(['Documentos e dinheiro', ['Passaporte (confira se vale por mais de 6 meses após a volta)', 'Visto ou autorização de entrada, se o seu roteiro exigir',
      'Cartão do banco e um cartão reserva guardado separado', 'Dados do seguro-viagem', 'Reservas salvas para ver offline']]);
    var clothes = [n + ' camisetas ou blusas', (n + 1) + ' conjuntos de roupa íntima e meias', Math.max(1, Math.ceil(n / 3)) + ' calças, bermudas ou saias',
      'Roupa de dormir', 'Tênis ou sapato confortável para andar'];
    if (wash) clothes.push('Saco para roupa suja e sabão de viagem (você vai lavar uma vez por semana)');
    g.push(['Roupas para ' + nights + (nights === 1 ? ' noite' : ' noites'), clothes]);
    if (climate) {
      var w = [];
      if (climate.hi >= 27) w.push('Protetor solar FPS 30 ou mais', 'Chapéu ou boné e óculos de sol', 'Roupas leves e frescas', 'Garrafa de água reutilizável');
      else if (climate.hi >= 18) w.push('Roupas leves em camadas para os dias quentes', 'Óculos de sol', 'Casaco leve ou moletom para a noite');
      if (climate.hi < 18) w.push('Calça comprida', 'Suéter ou fleece quente');
      if (climate.hi < 18 && climate.lo >= 5) w.push('Jaqueta leve');
      if (climate.lo < 5) w.push('Casaco grosso e térmico', 'Gorro, cachecol e luvas', 'Segunda pele (roupa térmica)');
      if (climate.rainShare >= 0.3) w.push('Capa ou jaqueta impermeável', 'Guarda-chuva compacto', 'Calçado que seca rápido');
      else if (climate.rainShare >= 0.15) w.push('Guarda-chuva compacto');
      g.push(['Para o clima', w]);
    }
    g.push(['Eletrônicos', ['Celular e carregador', 'Adaptador de tomada para o destino (o Brasil usa o padrão N)', 'Power bank na bagagem de mão', 'Fones de ouvido']]);
    g.push(['Saúde e higiene', ['Remédios de uso contínuo (o suficiente para a viagem mais 3 dias)', 'Kit básico de primeiros socorros e analgésico',
      'Escova, pasta de dente e itens de higiene em tamanho de viagem']]);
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

  // The last list made on this device: {city, month, nights}, or null after 120 days. Own key: the English page clears its list with the trip.
  function lastList() {
    var l = null;
    try { l = JSON.parse(window.localStorage.getItem('ns_pack_last_pt')); } catch (e) { /* no storage */ }
    l = l && l.at + 120 * 864e5 > Date.now() && Object.prototype.hasOwnProperty.call(CITIES, l.city) ? { city: l.city, month: l.month, nights: l.nights } : null;
    return l;
  }

  if (typeof module !== 'undefined') { module.exports = { mergeTicks: mergeTicks, readTicks: readTicks, writeTicks: writeTicks, buildList: buildList, climateFor: climateFor, CITIES: CITIES }; return; }

  var $ = function (id) { return document.getElementById(id); };
  var form = $('pk-form'), out = $('result'), citySel = $('pk-city'), monthSel = $('pk-month'), nightsIn = $('pk-nights');
  Object.keys(CITIES).forEach(function (k) { citySel.add(new Option(CITIES[k][0], k)); });
  MONTHS.forEach(function (m, i) { monthSel.add(new Option(m.charAt(0).toUpperCase() + m.slice(1), String(i + 1))); });
  var q = new URLSearchParams(location.search);
  // A bare visit reopens the last list; a link that names a city, month or nights wins.
  if (!q.has('city') && !q.has('month') && !q.has('nights')) q = new URLSearchParams(lastList() || {});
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
    h += '<p class="pk-act"><button type="button" class="btn sec" id="pk-print">Imprimir</button> <button type="button" class="btn sec" id="pk-share" data-share data-page-type="tool" data-share-line="' + esc(line) + '" data-copied="Link copiado">Compartilhar esta lista</button></p>';
    var picked = key.split(':')[1];
    if (chose) h += '<p><a class="btn" href="/go/app/result/pt-lista-de-mala" rel="nofollow">' + (window.NSDest && NSDest.slug(picked) ? 'Veja o que fazer em ' + esc(CITIES[picked][0]) + ' no NomadSwipe' : 'Veja o que fazer lá no NomadSwipe') + '</a></p>';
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
    var tickKey = 'ns_pack_pt:' + key + ':' + month + ':' + nights;
    var head = 'Lista de mala: ' + c[0] + ', ' + nights + (nights === 1 ? ' noite' : ' noites') + ' em ' + MONTHS[month - 1];
    if (window.NSResultQR) window.NSResultQR(null);
    out.innerHTML = '<p data-no-result>Lendo o clima de ' + esc(c[0]) + '…</p>';
    var y = new Date().getFullYear();
    var url = 'https://archive-api.open-meteo.com/v1/archive?latitude=' + c[1] + '&longitude=' + c[2] + '&start_date=' + (y - 3) +
      '-01-01&end_date=' + (y - 1) + '-12-31&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto';
    var mine = ++asked; // only the newest answer may draw: a slow one for the month before came last and won
    fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      if (mine !== asked) return;
      var cl = climateFor(d.daily, month);
      if (!cl) throw new Error('no days');
      render(buildList(cl, nights), c[0] + ', ' + MONTHS[month - 1] + ', média de ' + (y - 3) + '–' + (y - 1) + ': máximas de ' + Math.round(cl.hi) +
        ' °C, mínimas de ' + Math.round(cl.lo) + ' °C, chuva em ' + Math.round(cl.rainShare * 100) + '% dos dias.', tickKey, '', head + ' (médias: máximas de ' + Math.round(cl.hi) + ' °C, mínimas de ' + Math.round(cl.lo) + ' °C, chuva em ' + Math.round(cl.rainShare * 100) + '% dos dias)');
    }).catch(function () {
      if (mine !== asked) return;
      render(buildList(null, nights), 'A fonte de clima não respondeu, então esta lista não tem itens de clima. Tente de novo em um minuto.', tickKey, 'hint', head);
    });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault(); chose = true; run();
    try { window.localStorage.setItem('ns_pack_last_pt', JSON.stringify({ city: citySel.value, month: monthSel.value, nights: nightsIn.value, at: Date.now() })); } catch (err) { /* no storage */ }
    keptRow();
  });
  run();
  var kept;
  keptRow();
  // Says the list is kept, with a button that forgets it (static/ns/trip-memory.js does this on the English pages).
  function keptRow() {
    if (kept) kept.remove();
    if (!lastList()) return;
    var p = kept = document.createElement('p'); p.id = 'pk-kept'; p.className = 'meta pk-act';
    p.innerHTML = 'Sua última lista fica só neste aparelho. <button type="button" class="btn sec">Apagar</button>';
    p.lastChild.onclick = function () {
      try { window.localStorage.removeItem('ns_pack_last_pt'); } catch (e) { /* no storage */ }
      p.remove();
      var sh = out.querySelector('[data-share]');
      if (sh && !sh.getAttribute('data-share-url')) sh.setAttribute('data-share-url', location.href); // Share still sends the plan on screen
      history.replaceState(null, '', location.pathname);
      out.tabIndex = -1; out.focus({ preventScroll: true });
    };
    out.after(p);
  }
})();
