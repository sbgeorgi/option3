// Android has no webcal handler: show each Google Calendar link before its webcal twin.
(function () {
  if (!/Android/.test(navigator.userAgent)) return;
  [].forEach.call(document.querySelectorAll('a[href^="webcal://"]'), function (w) {
    var g = document.querySelector('a[href="https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(w.getAttribute('href')) + '"]');
    if (!g) return;
    var mark = document.createTextNode('');
    w.replaceWith(mark);
    g.replaceWith(w);
    mark.replaceWith(g);
  });
})();
