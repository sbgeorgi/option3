// Computers only: a QR of this exact link, or of #desk's data-link, replaces the store badges, so a phone opens the same trip, match or place.
// Needs vendor/qrcode-generator. Load with defer: the page script first hides #desk for a broken link.
(function () {
  var box = document.getElementById('desk'), ua = navigator.userAgent;
  // An iPad can report itself as a Mac, but has touch.
  if (!box || box.style.display === 'none' || /Android|iPhone|iPad|iPod|Mobile/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)) return;
  var qr = qrcode(0, 'M');
  var link = (box.dataset && box.dataset.link) || location.href;
  if (/^\/t\//.test(location.pathname)) {  // shared trip: mark the link so a scan can be counted (below)
    var u = new URL(link);
    u.searchParams.set('src', 't-desk-qr');
    link = u.toString();
  }
  qr.addData(link);
  qr.make();
  var img = box.querySelector('img');
  img.src = qr.createDataURL(4, 16);
  img.setAttribute('data-link-qr', '');
  [].forEach.call(document.querySelectorAll('.pair, .ns-ask__get'), function (el) { el.style.display = 'none'; });
  box.hidden = false;
})();

// Phone, trip page opened from the computer's QR: count the scan once, then drop the mark, so a reload or "Share this trip" is not counted again.
// A phone with the app installed opens the app directly and is not counted.
(function () {
  var ua = navigator.userAgent, ipad = /Mac/.test(ua) && navigator.maxTouchPoints > 1;
  if (!(ipad || /Android|iPhone|iPad|iPod|Mobile/.test(ua)) || !/^\/t\//.test(location.pathname) || !/[?&]src=t-desk-qr(&|$)/.test(location.search)) return;
  var u = new URL(location.href);
  u.searchParams.delete('src');
  history.replaceState(null, '', u.toString());
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  var device = /Android/.test(ua) ? 'android' : ipad || /iPhone|iPad|iPod/.test(ua) ? 'ios' : 'other';
  var key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU';  // public by design, same as ns-count.js
  fetch('https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/ns_count', { method: 'POST', keepalive: true,
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_slug: 'share', p_what: 'deskqr', p_device: device }) }).catch(function () {});
})();

// Android, trip or match link: both store badges go to Play with the nsshare/nsmatch referrer, and a tap adds one to the
// first-party aggregate count (netlify/lib/ns-count.js). The link is not rewritten through /go, so the token cannot be lost or sent.
(function () {
  var play = document.getElementById('play'), ios = document.getElementById('ios');
  var m = play && /(nsshare|nsmatch)%3D/.exec(play.href || '');
  if (!m || !/Android/.test(navigator.userAgent)) return;
  ios.href = play.href;  // no App Store on Android, and /go/ios would send it to Play without the referrer
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  var key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU';  // public by design, same as ns-count.js
  function tap() {
    fetch('https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/ns_count', { method: 'POST', keepalive: true,
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_slug: 'share', p_what: m[1] === 'nsshare' ? 'trip' : 'match', p_device: 'android' }) }).catch(function () {});
  }
  play.addEventListener('click', tap);
  ios.addEventListener('click', tap);
})();

// Trip link: one count per tap on "Copy the list" (share.js does the copying), any device.
(function () {
  var btn = document.getElementById('copy-list'), ua = navigator.userAgent;
  if (!btn || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  var device = /Android/.test(ua) ? 'android' : /iPhone|iPad|iPod/.test(ua) ? 'ios' : /Macintosh/.test(ua) ? 'mac' : /Windows/.test(ua) ? 'windows' : /Linux|CrOS/.test(ua) ? 'linux' : 'other';
  var key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU';  // public by design, same as ns-count.js
  btn.addEventListener('click', function () {
    fetch('https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/ns_count', { method: 'POST', keepalive: true,
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_slug: 'share', p_what: 'copy-list', p_device: device }) }).catch(function () {});
  });
})();
