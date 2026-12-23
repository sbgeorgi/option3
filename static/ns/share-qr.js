// Computers only: a QR of this exact link (#desk), so a phone opens the same trip or match. Needs vendor/qrcode-generator.
(function () {
  var box = document.getElementById('desk'), ua = navigator.userAgent;
  // An iPad can report itself as a Mac, but has touch.
  if (!box || /Android|iPhone|iPad|iPod|Mobile/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)) return;
  var qr = qrcode(0, 'M');
  qr.addData(location.href);
  qr.make();
  box.querySelector('img').src = qr.createDataURL(4, 16);
  box.hidden = false;
})();
