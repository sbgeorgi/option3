/* NomadSwipe install asks: events (play_click, handoff_click, home_click, ios_waitlist), reader device classes, QR row for authored .cta blocks, iPhone notify form, lazy demo loader. data-slug on the tag = page slug.
   /go/ links are plain links: this file never prevents their default and never navigates by script, so the tap itself is the navigation (the redirect counts it and keeps the Play hand-off). */
(function () {
  var d = document, de = d.documentElement, sc = d.currentScript || d.querySelector("script[data-slug]"), slug = (sc && sc.getAttribute("data-slug")) || "";
  var PK = "com.gchertkov.SwipeNomad", q = function (s) { return d.querySelectorAll(s); };
  function ev(name, p) { p = p || {}; p.page_slug = slug; p.transport_type = "beacon"; if (typeof gtag === "function") try { gtag("event", name, p); } catch (e) {} }
  window.NS = { slug: slug, ev: ev };
  var ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  if (ios) de.classList.add("ns-ios"); else if (/Macintosh/.test(ua)) de.classList.add("ns-mac"); else if (android) de.classList.add("ns-android");
  // CSS cannot open a details element: iPhone and Mac readers get the notify form already open
  if (de.classList.contains("ns-ios") || de.classList.contains("ns-mac")) [].forEach.call(q("details.ns-wait"), function (w) { w.open = true; });
  d.addEventListener("click", function (e) {
    var cp = e.target.closest && e.target.closest("[data-copy]");
    if (cp) {
      e.preventDefault();
      var done = function (ok) { cp.textContent = ok ? "Copied" : "Copy failed"; if (ok) ev("copy_link_click", { placement: "qr" }); };
      if (navigator.clipboard) navigator.clipboard.writeText(cp.getAttribute("data-copy")).then(function () { done(true); }, function () { done(false); }); else done(false);
      return;
    }
    var a = e.target.closest && e.target.closest('a[href*="play.google.com"],a[href^="/go/"],[data-handoff],[data-home]');
    if (!a) return;
    if (a.getAttribute("data-home")) return ev("home_click", { placement: a.getAttribute("data-home") });
    if (a.getAttribute("data-handoff")) return ev("handoff_click", { method: a.getAttribute("data-handoff") });
    var h = a.getAttribute("href"), g = /^\/go\/(play|app|ios)\/([a-z0-9]+)\/([a-z0-9-]+)/.exec(h);
    if (g) {
      if (g[1] === "play" || (g[1] === "app" && android)) return ev("play_click", { placement: g[2], campaign: g[3] });
      return ev("handoff_click", { method: (g[1] === "ios" ? "as-" : ios ? "wl-" : "get-") + g[2] });
    }
    if (h.charAt(0) === "/") return;
    var own = h.indexOf(PK) > -1, m = /[?&]utm_medium=([^&]+)/.exec(h), c = /[?&]utm_campaign=([^&]+)/.exec(h);
    ev("play_click", { placement: own ? (m ? decodeURIComponent(m[1]) : "inline") : "competitor", campaign: own && c ? decodeURIComponent(c[1]) : "" });
  }, true);
  // computers: QR to /go/app/qr/site (placement=qr, counted by device) + copy link (/go/app/copy/<page slug>, counted when a phone opens it) + email row after the button of every authored .cta block; phones keep the direct Play link. cta.css decides the width (900px+); this gate decides the device
  var cs = /^[a-z0-9-]{1,80}$/.test(slug) ? slug : "site";
  if (!android && !ios && matchMedia("(hover: hover) and (pointer: fine)").matches) {
    [].forEach.call(q(".cta"), function (b) {
      var btn = b.querySelector('a.btn[href*="' + PK + '"],a.btn[href^="/go/play/"]');
      if (!btn || b.querySelector(".ns-desk")) return;
      var r = d.createElement("p"), ref = btn.nextElementSibling && btn.nextElementSibling.classList.contains("ns-ios") ? btn.nextElementSibling : btn;
      r.className = "ns-desk";
      r.innerHTML = '<img src="/static/ns/qr-go-app.svg" width="96" height="96" alt="QR code that opens NomadSwipe in Google Play on your phone"><span>Or scan with your phone</span> <a href="#" data-copy="https://nomadswipe.com/go/app/copy/' + cs + '">Copy link</a> <a data-handoff="email" href="mailto:?subject=NomadSwipe%20for%20my%20phone&body=Open%20this%20on%20your%20Android%20phone%3A%20https%3A%2F%2Fnomadswipe.com%2Fget%3Fs%3Demail">Email myself the link</a>';
      ref.insertAdjacentElement("afterend", r);
    });
  }
  // phone Android readers on pages with a .cta block: slim bottom Play bar after 40% scroll or once the first Play link is above the screen; hidden while a .cta is on screen; dismiss lasts this view
  var fp = d.querySelector('a[href*="play.google.com"],a[href^="/go/play/"]'), ctas = q(".cta");
  if (de.classList.contains("ns-android") && /Mobile/.test(ua) && fp && ctas.length) {
    var bar = d.createElement("div"), gone = false, raf = 0;
    d.head.appendChild(Object.assign(d.createElement("style"), { textContent: ".ns-sticky{position:fixed;left:0;right:0;bottom:0;z-index:50;display:flex;align-items:center;gap:10px;padding:8px 12px calc(8px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid var(--line,#DDD7CC);box-shadow:0 -4px 14px rgb(0 0 0/.12);font:600 14px/1.2 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:var(--ink,#20201E)}.ns-sticky[hidden]{display:none}.ns-sticky span{flex:1;min-width:0}.ns-sticky a{background:var(--go,#B82845);color:#fff;text-decoration:none;border-radius:999px;padding:9px 16px;white-space:nowrap}.ns-sticky button{border:0;background:none;font:inherit;font-size:22px;line-height:1;color:var(--sub,#625E56);padding:4px 6px;cursor:pointer}" }));
    bar.className = "ns-sticky"; bar.hidden = true;
    bar.innerHTML = '<span>NomadSwipe is on Google Play</span><a href="/go/play/sticky/' + cs + '" rel="nofollow">Get the app</a><button type="button" aria-label="Close Play bar">&times;</button>';
    d.body.appendChild(bar);
    var sh = function () {
      raf = 0;
      var vh = innerHeight, far = scrollY > 0 && scrollY >= (d.documentElement.scrollHeight - vh) * 0.4, past = fp.getBoundingClientRect().bottom < 0;
      var onCta = [].some.call(ctas, function (c) { var r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < vh; });
      bar.hidden = gone || onCta || !(far || past);
    };
    addEventListener("scroll", function () { if (!raf) raf = requestAnimationFrame(sh); }, { passive: true });
    addEventListener("resize", sh);
    bar.querySelector("button").addEventListener("click", function () { gone = true; sh(); });
    sh();
  }
  // iPhone notify form: /iphone.html?src=<page> tells the list where the reader came from; the fetch answer fills the status line
  var SRC = /^[a-z0-9-]{1,80}$/, MSG = {
    ok: "You are on the list. One email on launch day.", left: "Your address is removed.", invalid: "That address does not look right.",
    full: "The list is full for today. Try again tomorrow.", error: "That did not go through. Try again in a minute."
  };
  var sm = /[?&]src=([^&#]*)/.exec(location.search);
  if (sm && SRC.test(sm[1])) [].forEach.call(q('form[action="/api/ios-waitlist"] input[name=src]'), function (i) { i.value = sm[1]; });
  d.addEventListener("submit", function (e) {
    var f = e.target;
    if (!f.matches || !f.matches('form[action="/api/ios-waitlist"]') || !window.fetch || !window.URLSearchParams) return;
    e.preventDefault();
    var msg = f.querySelector(".ns-wait__msg"), go = f.querySelector('button[type=submit]'), box = f.closest("[data-wait]"), place = box ? box.getAttribute("data-wait") : "page";
    if (!msg) { msg = d.createElement("p"); msg.className = "ns-wait__msg"; msg.setAttribute("role", "status"); f.appendChild(msg); }
    if (go) go.disabled = true;
    fetch(f.getAttribute("action"), { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(new FormData(f)), credentials: "same-origin" })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.status === "live") { location.href = "/iphone.html"; return; }
        var s = j && MSG[j.status] ? j.status : "error";
        msg.textContent = MSG[s]; msg.setAttribute("data-s", s === "ok" || s === "left" ? "ok" : "bad");
        if (s === "ok" || s === "left") f.querySelector("input[type=email]").value = "";
        ev("ios_waitlist", { placement: place, status: s });
      })
      .catch(function () { HTMLFormElement.prototype.submit.call(f); })  // the call itself failed: send the form the old way, the page shows the answer
      .then(function () { if (go) go.disabled = false; });
  });
  // demo: load the deck script once the card is near the screen
  var demo = d.querySelector("[data-ns-demo]");
  if (demo && "IntersectionObserver" in window) {
    var o = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      o.disconnect(); var s = d.createElement("script"); s.src = "/static/ns/cta-demo.js"; d.head.appendChild(s);
    }, { rootMargin: "300px" });
    o.observe(demo.querySelector(".ns-demo__stage") || demo);
  }
})();
