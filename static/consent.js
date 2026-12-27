/* NomadSwipe analytics consent. Google Analytics loads only after the visitor clicks Accept. */
(function () {
  if (window.nsConsent) return;
  var ID = 'G-H8B30WDTWF', KEY = 'ns_consent', loaded = false, box = null, ro = null, root = document.documentElement;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  var gtag = window.gtag;
  gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });

  function get() { try { var v = localStorage.getItem(KEY); return v === 'granted' || v === 'denied' ? v : null; } catch (e) { return null; } }
  function put(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  // Trip links: the page address and the store links carry the private trip token, and GA reports clicked links by itself.
  var NO_GA = /^\/(?:(?:pt|es)\/)?t(?:\/|$)/.test(location.pathname);

  // GA must never see sign-in tokens or one-time codes (web diary redirects): B14c294.
  var SECRET = /^(access_token|refresh_token|provider_token|provider_refresh_token|id_token|token|token_hash|code|join)$/;
  // Travel dates and typed amounts sit in these pages' addresses: only the campaign tags go to GA, as the address or as the next page's referrer.
  var INPUTS = /^\/(day-count|holidays|jet-lag|packing-list|daylight|pt\/lista-de-mala|pt\/calculadora-iof-viagem|es\/presupuesto-viaje-dolar-tarjeta)(\.html)?\/?$/;
  function cleanUrl(u) {
    try {
      var x = new URL(u), dirty = false, inputs = INPUTS.test(x.pathname);
      if (inputs && x.hash) { x.hash = ''; dirty = true; }
      Array.from(x.searchParams.keys()).forEach(function (k) { if (SECRET.test(k) || (k === 'city' && /^\/travel-diary(\.html)?\/?$/.test(x.pathname)) /* can be typed text */ || (inputs && !/^(utm_|gclid$)/.test(k))) { x.searchParams.delete(k); dirty = true; } });
      var path = x.pathname.replace(/^((?:\/(?:pt|es))?\/[tm]\/)[^\/]+\/?/, '$1'); // private trip token, match code
      if (path !== x.pathname) { x.pathname = path; dirty = true; }
      if (/(^#|&)(access_token|refresh_token|provider_token|id_token|code)=/.test(x.hash)) { x.hash = ''; dirty = true; }
      return dirty ? x.href : u;
    } catch (e) { return u.split(/[?#]/)[0]; }
  }

  function load() {
    if (loaded || NO_GA) return;
    loaded = true;
    gtag('consent', 'update', { analytics_storage: 'granted' });
    gtag('js', new Date());
    var cfg = { anonymize_ip: true };
    // INPUTS pages set it even when the address is clean now, so a later replaceState cannot put dates or amounts into page_location.
    if (INPUTS.test(location.pathname) || cleanUrl(location.href) !== location.href) cfg.page_location = cleanUrl(location.href);
    if (cleanUrl(document.referrer) !== document.referrer) cfg.page_referrer = cleanUrl(document.referrer);
    gtag('config', ID, cfg);
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
    document.head.appendChild(s);
  }

  // Pages offset themselves by --ns-consent-h while the strip is up (class ns-consent-on).
  function sync() { if (box) root.style.setProperty('--ns-consent-h', box.offsetHeight + 'px'); }
  if (!window.ResizeObserver) window.addEventListener('resize', sync);

  function hide() {
    if (ro) ro.disconnect();
    if (box && box.parentNode) box.parentNode.removeChild(box);
    box = ro = null;
    root.style.removeProperty('--ns-consent-h');
    root.classList.remove('ns-consent-on');
  }

  // Withdrawal must also remove what GA already stored: _ga and _ga_<id> on this host and the parent domain.
  function clearGa() {
    var host = location.hostname, doms = ['', host, '.' + host.replace(/^www\./, '')];
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].replace(/^\s+/, '');
      if (n !== '_ga' && n.indexOf('_ga_') !== 0) return;
      for (var i = 0; i < doms.length; i++) document.cookie = n + '=; Max-Age=0; path=/' + (doms[i] ? '; domain=' + doms[i] : '');
    });
  }

  function choose(v) {
    var was = get();
    put(v);
    hide();
    if (v === 'granted') load();
    else if (was === 'granted' || loaded) { clearGa(); location.reload(); }
  }

  function css() {
    var s = document.createElement('style');
    s.id = 'ns-consent-style';
    s.textContent = '.ns-consent{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 16px;padding:4px 8px calc(4px + env(safe-area-inset-bottom));background:#F5F3EF;border-top:1px solid #DDD7CC;color:#20201E;font:15px/1.35 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-sizing:border-box}' +
      '.ns-consent p{margin:0;flex:1 1 100%;max-width:960px}.ns-consent a{color:#20201E;text-decoration:underline;text-underline-offset:3px}' +
      '.ns-consent-row{display:flex;gap:8px;flex:1 1 100%;max-width:960px}' +
      '.ns-consent-btn{flex:1 1 0;min-width:88px;min-height:44px;padding:0 14px;background:#20201E;color:#fff;border:0;border-radius:999px;font:inherit;font-weight:600;cursor:pointer}' +
      '.ns-consent-btn:focus-visible,.ns-consent a:focus-visible{outline:3px solid #20201E;outline-offset:2px}' +
      '.ns-consent-short{display:none}' +
      '@media print{.ns-consent{display:none!important}}' +
      '@media(min-width:601px){.ns-consent p,.ns-consent-row{flex:0 1 auto}.ns-consent-btn{flex:0 0 auto;min-height:40px}}' +
      // phone: one row, text left, equal buttons right; the long sentence stays for screen readers only
      '@media(max-width:600px){.ns-consent{flex-wrap:nowrap;justify-content:space-between;gap:8px;font-size:14px;line-height:1.2}' +
      '.ns-consent p{flex:1 1 auto;min-width:0}.ns-consent-short{display:block}' +
      '.ns-consent-long{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
      '.ns-consent a{display:block;padding:2px 0}' +
      '.ns-consent-row{flex:0 0 auto}.ns-consent-btn{flex:0 0 auto;min-width:72px;padding:0 10px}}';
    document.head.appendChild(s);
  }

  function btn(label, v) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'ns-consent-btn';
    b.textContent = label;
    b.onclick = function () { choose(v); };
    return b;
  }

  // The strip speaks the page's language; a language that is not here reads English.
  var COPY = {
    en: { label: 'Cookie consent', long: 'Cookies for Google Analytics, only if you allow it. ', short: 'Google Analytics cookies?', more: 'Learn more', href: '/privacypolicy.html#cookies', no: 'Reject', yes: 'Accept' },
    pt: { label: 'Consentimento de cookies', long: 'Cookies do Google Analytics, só se você permitir. ', short: 'Cookies do Google Analytics?', more: 'Saiba mais', href: '/pt/privacidade.html#cookies', no: 'Rejeitar', yes: 'Aceitar' },
    es: { label: 'Consentimiento de cookies', long: 'Cookies de Google Analytics, solo si lo permites. ', short: '¿Cookies de Analytics?', more: 'Más información', href: '/privacypolicy.html#cookies', no: 'Rechazar', yes: 'Aceptar' },
    id: { label: 'Persetujuan cookie', long: 'Cookie Google Analytics, hanya jika Anda mengizinkan. ', short: 'Cookie Google Analytics?', more: 'Pelajari lebih lanjut', href: '/privacypolicy.html#cookies', no: 'Tolak', yes: 'Terima' }
  };

  function show() {
    if (box || !document.body) return;
    var c = COPY[(root.lang || '').slice(0, 2).toLowerCase()] || COPY.en;
    if (!document.getElementById('ns-consent-style')) css();
    box = document.createElement('div');
    box.className = 'ns-consent';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', c.label);
    var p = document.createElement('p');
    var long = document.createElement('span');
    long.className = 'ns-consent-long';
    long.textContent = c.long;
    var short = document.createElement('span');
    short.className = 'ns-consent-short';
    short.setAttribute('aria-hidden', 'true');
    short.textContent = c.short;
    p.appendChild(long);
    p.appendChild(short);
    var a = document.createElement('a');
    a.href = c.href;
    a.textContent = c.more;
    p.appendChild(a);
    var row = document.createElement('div');
    row.className = 'ns-consent-row';
    var reject = btn(c.no, 'denied');
    row.appendChild(reject);
    row.appendChild(btn(c.yes, 'granted'));
    box.appendChild(p);
    box.appendChild(row);
    document.body.appendChild(box);
    root.classList.add('ns-consent-on');
    sync();
    if (window.ResizeObserver) (ro = new ResizeObserver(sync)).observe(box);
    return reject;
  }

  window.nsConsent = { open: function () { hide(); var b = show(); if (b) b.focus(); } };

  // Portuguese/Spanish-browser visitors on other pages get one dismissible line to that page's twin (hreflang alternate), else the language's app page; it sits in normal flow at the top of body.
  var LANGS = [
    { code: 'pt', key: 'ns_pt_bar', label: 'Portuguese version', hub: '/pt/get.html?from=banner', text: 'Ver em portugu\u00eas - baixar o app' },
    { code: 'es', key: 'ns_es_bar', label: 'Spanish version', hub: '/es/get.html?from=banner', text: 'Ver en espa\u00f1ol - descargar la app' }
  ];
  function twin(code) {
    var links = document.querySelectorAll('link[rel="alternate"][hreflang]'), re = new RegExp('^' + code + '(-|$)', 'i');
    for (var i = 0; i < links.length; i++) {
      var h = links[i].getAttribute('href') || '';
      if (re.test(links[i].getAttribute('hreflang') || '') && h) return h.replace(/^https?:\/\/[^\/]+/i, '') || '/'; // same-site path only
    }
    return null;
  }
  function langBar() {
    var lang = (navigator.language || '').toLowerCase(), c = null;
    for (var i = 0; i < LANGS.length; i++) if (lang.indexOf(LANGS[i].code) === 0) c = LANGS[i];
    if (/[?&]embed=1(&|$)/.test(location.search || '')) return; // framed on another site: the link's page refuses to open in a frame
    if (/^\/(travel-diary|cards$|home$|map$)/.test(location.pathname)) return; // the diary is the app and picks its own language
    if (!c || location.pathname.indexOf('/' + c.code + '/') === 0) return;
    if ((document.documentElement && document.documentElement.lang || '').toLowerCase().indexOf(c.code) === 0) return; // the page is already in this language (confirmed.html translates itself)
    try { if (localStorage.getItem(c.key)) return; } catch (e) {}
    var bar = document.createElement('div'), a = document.createElement('a'), x = document.createElement('button');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', c.label);
    bar.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:12px;position:relative;padding:8px 48px;background:#20201E;color:#fff;font:600 14px/1.35 Inter,system-ui,sans-serif;text-align:center;box-sizing:border-box';
    a.href = twin(c.code) || c.hub;
    a.textContent = c.text;
    a.style.cssText = 'color:#fff;text-decoration:underline;text-underline-offset:3px';
    x.type = 'button';
    x.setAttribute('aria-label', 'Dismiss');
    x.textContent = '\u00d7';
    x.style.cssText = 'position:absolute;right:4px;top:50%;transform:translateY(-50%);min-width:44px;min-height:44px;padding:0;background:none;border:0;color:#fff;font:inherit;font-size:22px;cursor:pointer';
    x.onclick = function () { try { localStorage.setItem(c.key, '1'); } catch (e) {} if (bar.parentNode) bar.parentNode.removeChild(bar); };
    bar.appendChild(a);
    bar.appendChild(x);
    document.body.insertBefore(bar, document.body.firstChild);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', langBar);
  else langBar();

  // Android in-app browsers open https Play links as a web page; intent:// opens the Play app (same rule as netlify/edge-functions/go.js, Babd7df).
  function playHref(href, ua) {
    return /Android/.test(ua) && /; wv\)|FBAN|FBAV|Instagram|GSA\/|Line\//.test(ua) && href.indexOf('https://play.google.com/store/apps/details?') === 0
      ? 'intent://details?' + href.split('?')[1] + '#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=' + encodeURIComponent(href) + ';end' : href;
  }
  window.nsPlayHref = playHref;
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href^="https://play.google.com/"]');
    if (a) a.href = playHref(a.href, navigator.userAgent);
  }, true);

  var stored = get();
  if (stored === 'granted') load();
  else if (!stored && !NO_GA && navigator.globalPrivacyControl !== true) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show);
    else show();
  }
})();
