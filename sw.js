// Minimal worker: it only makes pages eligible for Chrome's install prompt (site.webmanifest names the Play app). It caches nothing and never answers a request.
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", function () {});
