/* "Remind me Friday" opt-in web push (B23c2f7). Android Chrome only. Inert until the two constants below are set:
   nothing is shown while VAPID_PUBLIC_KEY is the placeholder, so the page is unchanged until the owner goes live.
   Tag: <script defer src="/static/push-remind.js" data-target="#result"></script> (data-target = the result container; optional data-when = selector that must be inside it). */
(function () {
  // The public key comes from GET <function>/key (workers/push-reminder/README.md). The private key stays in Supabase Vault.
  var VAPID_PUBLIC_KEY = "BO1ImBO9ztIore0uz5g8CuappXoFekMtu6ylWVjqTEXY93kjUbLaE2sZPqiGv-EAQ0vM2Zi1nor8v8Dpys_zFx0";
  var PUSH_ENDPOINT = "https://xthxuinnbudldwklxlyr.supabase.co/functions/v1/push-remind/subscribe";

  // Android Chrome proper: Android WebView, Samsung Internet, Edge, Opera, Firefox and UC all carry a Chrome/ token too.
  function isAndroidChrome(ua) {
    return /Android/.test(ua) && /Chrome\/\d/.test(ua) && !/(; wv\)|Version\/\d|EdgA|OPR\/|SamsungBrowser|Firefox|UCBrowser|YaBrowser)/.test(ua);
  }
  // env = { ua, hasPush, hasSW, hasNotification, key } (all plain values so the gate is testable in node)
  function shouldShow(env) {
    return !!(env.hasPush && env.hasSW && env.hasNotification && isAndroidChrome(env.ua || "") &&
      env.key && env.key.indexOf("REPLACE") !== 0);
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { isAndroidChrome: isAndroidChrome, shouldShow: shouldShow };
    return;
  }

  var sc = document.currentScript;
  var root = sc && document.querySelector(sc.getAttribute("data-target") || "");
  if (!root || !shouldShow({
    ua: navigator.userAgent, hasPush: "PushManager" in window, hasSW: "serviceWorker" in navigator,
    hasNotification: "Notification" in window, key: VAPID_PUBLIC_KEY
  })) return;

  function track(name, p) {
    try {
      if (window.NS && window.NS.ev) window.NS.ev(name, p);
      else if (typeof window.gtag === "function") window.gtag("event", name, p || {});
    } catch (e) {}
  }
  var when = sc.getAttribute("data-when"); // optional selector the container must hold first (quiz: only on the result card)
  var shown = false, done = false; // done: the reader tapped Play or subscribed, so stop offering

  // The Play link the page already shows (quiz: direct URL, tools: /go/play/result/<slug>); else the tools' own /go path.
  function playUrl() {
    var a = root.querySelector('a[href*="play.google.com"],a[href^="/go/play/"]');
    var slug = (window.NS && window.NS.slug) || location.pathname.replace(/^.*\//, "").replace(/\.html$/, "") || "home";
    return new URL(a ? a.getAttribute("href") : "/go/play/result/" + slug, location.origin).href;
  }
  function b64ToBytes(s) {
    var b = atob((s + "===".slice((s.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(b, function (c) { return c.charCodeAt(0); });
  }

  function subscribe(btn, note) {
    btn.disabled = true;
    Notification.requestPermission().then(function (perm) {
      if (perm !== "granted") throw new Error("denied");
      return navigator.serviceWorker.register("/sw.js").then(function () { return navigator.serviceWorker.ready; });
    }).then(function (reg) {
      var opt = { userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC_KEY) };
      return reg.pushManager.subscribe(opt).catch(function (e) {
        if (e.name !== "InvalidStateError") throw e; // subscribed under an older key: drop that one and retry
        return reg.pushManager.getSubscription().then(function (old) { return old && old.unsubscribe(); })
          .then(function () { return reg.pushManager.subscribe(opt); });
      });
    }).then(function (sub) {
      return fetch(PUSH_ENDPOINT, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON(), url: playUrl(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone })
      }).then(function (r) { if (!r.ok) throw new Error("save " + r.status); });
    }).then(function () {
      done = true;
      track("push_subscribed");
      note.textContent = "Done. We will remind you on Friday evening.";
      btn.remove();
    }).catch(function (e) {
      btn.disabled = false;
      var m = String(e && e.message);
      note.textContent = m === "save 429" ? "Too many reminders right now. Please try again in an hour."
        : m.indexOf("save ") === 0 ? "Could not save the reminder. Please try again later."
        : "Could not set the reminder. Notifications may be blocked for this site.";
    });
  }

  function offer() {
    if (done || root.querySelector(".push-remind") || !root.firstElementChild || root.querySelector(".err")) return;
    if (when && !root.querySelector(when)) return;
    var p = document.createElement("p"), btn = document.createElement("button"), note = document.createElement("span");
    p.className = "push-remind";
    btn.type = "button";
    btn.className = "btn sec";
    btn.textContent = "Remind me Friday to open this on my phone";
    btn.addEventListener("click", function () { subscribe(btn, note); });
    note.setAttribute("role", "status");
    p.appendChild(btn); p.appendChild(document.createTextNode(" ")); p.appendChild(note);
    root.appendChild(p);
    if (!shown) { shown = true; track("push_optin_shown"); }
  }

  // A tap on any Play link means the reader is already going to the store.
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest('a[href*="play.google.com"],a[href^="/go/play/"]')) {
      done = true;
      var p = root.querySelector(".push-remind");
      if (p) p.remove();
    }
  });
  // Results re-render the container, which drops the button: offer it again after each render (it is a no-op when present).
  new MutationObserver(offer).observe(root, { childList: true });
  offer();
})();
