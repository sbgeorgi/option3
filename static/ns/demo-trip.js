// Bcdc06b: "Open these on my phone" under the demo's saved places (index.html, cta-demo.js). Nothing is sent or created before the tap.
// The tap sends only the place slugs to demo_trip_link, which answers with a normal /t/ trip link.
(function () {
  var API = 'https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/demo_trip_link';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU'; // public anon key, as in t/index.html
  function el(tag, text) { var n = document.createElement(tag); if (text) n.textContent = text; return n; }

  // Computers: the link as a QR code (the site's own generator), or the link alone when it cannot load.
  function show(row, token, words) {
    var url = 'https://nomadswipe.com/t/' + token, fig = el('figure'), link = el('a', url.slice(8));
    fig.style.cssText = 'margin:0;width:100%;text-align:center;font:400 12px/1.3 sans-serif';
    link.href = '/t/' + token; link.style.cssText = 'display:block;width:auto;margin-top:3px;min-height:0;padding:2px 0;border:0;color:inherit;font-weight:400;text-decoration:underline;white-space:nowrap;font-size:11px';
    fig.appendChild(link);
    row.parentNode.classList.add('has-qr');
    row.replaceWith(fig);
    link.focus({ preventScroll: true });
    function draw() {
      var q = window.qrcode(0, 'M'), img = el('img'), cap = el('figcaption', words.scan);
      q.addData(url); q.make();
      img.src = q.createDataURL(4, 16); img.alt = 'QR code'; img.width = img.height = 132;
      img.style.cssText = 'display:block;width:min(132px,48cqh);height:auto;margin:0 auto 2px';
      cap.style.paddingBottom = '4px'; // Chrome cuts the descenders of this line without it
      fig.prepend(img, cap);
    }
    if (window.qrcode) return draw();
    var s = el('script'); s.src = '/static/vendor/qrcode-generator-2.0.4.js'; s.onload = draw; document.head.appendChild(s);
  }

  window.NSDemoTrip = function (slugs, words) {
    var btn = el('button', words.open), note = el('p', words.fail);
    btn.type = 'button'; btn.className = 'ns-phone'; note.setAttribute('role', 'status');
    btn.addEventListener('click', function () {
      var row = btn.parentNode, stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, 10000);
      btn.disabled = true; btn.setAttribute('aria-busy', 'true'); note.remove();
      try { window.gtag('event', 'handoff_click', { transport_type: 'beacon', method: 'keep-phone' }); } catch (e) {}
      fetch(API, { method: 'POST', signal: stop.signal, headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_slugs: slugs }) })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (token) {
          if (!/^[\w-]{8,64}$/.test(token)) throw new Error('token');
          var ua = navigator.userAgent; // the share-qr.js test: an iPad can report itself as a Mac, but has touch
          if (!(/Android|iPhone|iPad|iPod|Mobile/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1))) return show(row, token, words);
          btn.disabled = false; // the back button brings the card back as it was
          window.NSDemoTrip.go('/t/' + token);
        })
        .catch(function () { btn.disabled = false; row.parentNode.classList.add('has-fail'); note.textContent = ''; row.after(note); btn.focus({ preventScroll: true }); setTimeout(function () { note.textContent = words.fail; }, 60); })
        .then(function () { clearTimeout(timer); btn.removeAttribute('aria-busy'); });
    });
    return btn;
  };
  window.NSDemoTrip.go = function (url) { location.assign(url); };
})();
