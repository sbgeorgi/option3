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
