// Computers only: a QR of this exact link (#desk) replaces the store badges, so a phone opens the same trip or match.
// Needs vendor/qrcode-generator. Load with defer: the page script first hides #desk for a broken link.
(function () {
  var box = document.getElementById('desk'), ua = navigator.userAgent;
  // An iPad can report itself as a Mac, but has touch.
  if (!box || box.style.display === 'none' || /Android|iPhone|iPad|iPod|Mobile/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)) return;
  var qr = qrcode(0, 'M');
  qr.addData(location.href);
  qr.make();
  var img = box.querySelector('img');
  img.src = qr.createDataURL(4, 16);
  img.setAttribute('data-link-qr', '');
  [].forEach.call(document.querySelectorAll('.pair, .ns-ask__get'), function (el) { el.style.display = 'none'; });
  box.hidden = false;
})();

// Android, trip or match link: both store badges go to Play with the nsshare/nsmatch referrer, and a tap adds one to the
// first-party aggregate count (netlify/lib/ns-count.js). The link is not rewritten through /go, so the token cannot be lost or sent.
(function () {
  var play = document.getElementById('play'), ios = document.getElementById('ios');
  var m = play && /(nsshare|nsmatch)%3D/.exec(play.href || '');
  if (!m || !/Android/.test(navigator.userAgent)) return;
  ios.href = play.href;  // no App Store on Android, and /go/ios would send it to Play without the referrer
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  var key = 'sb_publishable_UyBnWalImBRPccaDZ0i__A_V9RBSA-P';  // public by design, same as ns-count.js
  function tap() {
    fetch('https://ysmejdqyteqmjbtljwnh.supabase.co/rest/v1/rpc/ns_count', { method: 'POST', keepalive: true,
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_slug: 'share', p_what: m[1] === 'nsshare' ? 'trip' : 'match', p_device: 'android' }) }).catch(function () {});
  }
  play.addEventListener('click', tap);
  ios.addEventListener('click', tap);
})();
