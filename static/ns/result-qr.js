// Computers only: the QR below a calculator result opens that result (Bf55b2d). No result, or a link too long to scan,
// keeps the page's own code (it opens /get). The tool script calls NSResultQR(url), or NSResultQR(null) without a result.
// A url holding dates of stays comes with dated = true: NSResultQR(url, true).
(function () {
  var SRC = '/static/vendor/qrcode-generator-2.0.4.js', want = null, dated = false, loading = false;
  var lang = document.documentElement.lang;
  var T = /^pt/.test(lang)
    ? ['Escaneie para guardar no celular', 'QR code que abre este resultado no seu celular']
    : /^es/.test(lang)
      ? ['Escanea para guardarlo en tu celular', 'Código QR que abre este resultado en tu celular']
      : ['Scan to keep this on your phone', 'QR code that opens this result on your phone'];

  // The image is 112px wide: past 53 modules (version 9) a module is under 2px and phones struggle.
  function code(url) {
    if (!url || !window.qrcode) return null;
    try {
      var qr = window.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      return qr.getModuleCount() <= 53 ? qr.createDataURL(4, 8) : null;
    } catch (e) { return null; }
  }

  // Ad and campaign parameters say nothing about the result and can push the code past the size limit.
  function bare(url) {
    try {
      var u = new URL(url);
      Array.from(u.searchParams.keys()).forEach(function (k) { if (/^utm_|clk?id$|^(gbraid|wbraid)$/.test(k)) u.searchParams.delete(k); });
      return u.href;
    } catch (e) { return url; }
  }

  // The "copy", "email" and "WhatsApp" links go to the same result through their /go/app/ address, so the visit is still counted (go.js ?to=).
  // The hash stays outside ?to=: browsers carry it over the redirect and the server never sees it.
  function point(link, u) {
    var to = '?to=' + encodeURIComponent(u.pathname + u.search) + u.hash;
    return link.indexOf('https://nomadswipe.com/') === 0 ? link + to : link.replace(/https%3A%2F%2Fnomadswipe\.com%2Fgo%2Fapp%2F[^&]*/, function (m) { return m + encodeURIComponent(to); });
  }

  function draw() {
    var result = document.getElementById('result') || document.getElementById('card'), data = code(want);
    if (!result) return;
    [].forEach.call(document.querySelectorAll('.ns-desk'), function (p) {
      var img = p.querySelector('img'), span = p.querySelector('span');
      if (!img || !span || !(result.compareDocumentPosition(p) & 4)) return; // 4: p comes after the result
      var was = p.nsWas || (p.nsWas = [img.getAttribute('src'), img.getAttribute('alt'), span.textContent]);
      img.setAttribute('src', data || was[0]);
      img.setAttribute('alt', data ? T[1] : was[1]);
      span.textContent = data ? T[0] : was[2];
      [].forEach.call(p.querySelectorAll('a[data-copy],a[data-handoff]'), function (a) {
        var key = a.getAttribute('data-copy') ? 'data-copy' : 'href', old = a.nsWas || (a.nsWas = a.getAttribute(key));
        var to = data ? point(old, new URL(want)) : old, hide = !!data && dated && key === 'href';
        // Google Analytics reports a clicked link's href by itself, so stay dates never go into one: the click opens the result instead.
        a.setAttribute(key, hide ? old : to);
        if (key === 'href') a.onclick = hide ? function (e) {
          e.preventDefault();
          if (a.getAttribute('target') === '_blank') window.open(to, '_blank', 'noopener'); else window.location.href = to;
        } : null;
      });
    });
  }

  // cta.js adds its codes after the page scripts have run: draw again once they are there.
  if (document.addEventListener) document.addEventListener('DOMContentLoaded', function () { if (want && window.qrcode) draw(); });

  window.NSResultQR = function (url, holdsStayDates) {
    // The same test that shows .ns-desk in cta.css.
    if (!window.matchMedia('(min-width:900px) and (hover:hover) and (pointer:fine)').matches) return;
    want = url ? bare(url) : null;
    dated = !!holdsStayDates;
    if (!want || window.qrcode) return draw();
    if (loading) return;
    loading = true;
    var s = document.createElement('script');
    s.src = SRC;
    s.onload = draw;
    s.onerror = function () { loading = false; };
    document.head.appendChild(s);
  };
})();
