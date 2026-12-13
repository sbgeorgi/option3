// Minimal worker: it only makes pages eligible for Chrome's install prompt (site.webmanifest names the Play app). It caches nothing and never answers a request. It also shows the one opt-in Friday reminder (workers/push-reminder) and opens its link.
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", function () {});
// Friday reminder (B23c2f7): payload is {title, body, url}; only an https nomadswipe.com or Play link is ever opened.
self.addEventListener("push", function (e) {
  var d = {}; try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.title || "NomadSwipe", { body: d.body || "", icon: "/static/icon-192.png", data: { url: d.url } }));
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var u = e.notification.data && e.notification.data.url;
  if (/^https:\/\/(nomadswipe\.com\/|play\.google\.com\/store\/apps\/details\?id=com\.gchertkov\.SwipeNomad)/.test(u || "")) e.waitUntil(self.clients.openWindow(u));
});
