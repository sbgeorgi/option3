/* "Remind me Friday" opt-in web push (B23c2f7). Android Chrome only; iPhone and computers get a calendar file instead (B9110ce). Inert until the two constants below are set:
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

  // The calendar file is for iPhone and computers. In-app browsers on iPhone cannot save a file; holidays and jet lag export their own.
  function shouldOfferFile(ua, path) {
    return !!ua && !/Android/.test(ua) && !(/iPhone|iPad|iPod/.test(ua) && (!/Safari\//.test(ua) || /FBAN|FBAV|Instagram|Snapchat|Line\/|GSA\//.test(ua))) &&
      !/\/(holidays|jet-lag)(\.html)?$/.test(path || "");
  }
  // One event next Friday 17:00 in the reader's own time (on a Friday: a week later), alert at the start. Same shape as reminderIcs in for-hosts.js.
  function fridayIcs(url, now) {
    function two(n) { return (n < 10 ? "0" : "") + n; }
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((5 - now.getDay() + 7) % 7 || 7)), day = "" + d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate());
    var stamp = now.toISOString().replace(/[-:]|\.\d+/g, ""), title = "Open NomadSwipe on my phone";
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NomadSwipe//Friday reminder//EN", "BEGIN:VEVENT", "UID:" + stamp + "-friday@nomadswipe.com", "DTSTAMP:" + stamp,
      "DTSTART:" + day + "T170000", "DTEND:" + day + "T171500", "SUMMARY:" + title, "DESCRIPTION:Swipe real places for your trip: " + url, "URL:" + url,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + title, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""]
      .map(function (l) { return l.replace(/.{70}(?=.)/g, "$&\r\n "); }).join("\r\n"); // ASCII only, so 70 characters are 70 bytes
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { isAndroidChrome: isAndroidChrome, shouldShow: shouldShow, shouldOfferFile: shouldOfferFile, fridayIcs: fridayIcs };
    return;
  }

  var sc = document.currentScript;
  var root = sc && document.querySelector(sc.getAttribute("data-target") || "");
  var push = shouldShow({
    ua: navigator.userAgent, hasPush: "PushManager" in window, hasSW: "serviceWorker" in navigator,
    hasNotification: "Notification" in window, key: VAPID_PUBLIC_KEY
  });
  if (!root || !(push || shouldOfferFile(navigator.userAgent, location.pathname))) return;

  function track(name, p) {
    try {
      if (window.NS && window.NS.ev) window.NS.ev(name, p);
      else if (typeof window.gtag === "function") window.gtag("event", name, p || {});
    } catch (e) {}
  }
  var when = sc.getAttribute("data-when"); // optional selector the container must hold first (quiz: only on the result card)
  var shown = false, done = false; // done: the reader tapped Play or subscribed, so stop offering

  // The Play link the page already shows (quiz: direct URL, tools: /go/play/result/<slug>); else the tools' own /go path.
  function pageSlug() { return (window.NS && window.NS.slug) || location.pathname.replace(/^.*\//, "").replace(/\.html$/, "") || "home"; }
  function playUrl() {
    var a = root.querySelector('a[href*="play.google.com"],a[href^="/go/play/"]');
    return new URL(a ? a.getAttribute("href") : "/go/play/result/" + pageSlug(), location.origin).href;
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

  // /go/app/ and not /go/play/: the event may open on an iPhone, which needs the App Store.
  function saveFile(btn, note) {
    var a = document.createElement("a"), url = URL.createObjectURL(new Blob([fridayIcs(location.origin + "/go/app/result/" + pageSlug(), new Date())], { type: "text/calendar;charset=utf-8" }));
    a.href = url; a.download = "nomadswipe-friday.ics"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    track("calendar_reminder_saved");
    note.textContent = "Calendar file saved. Open it to add the reminder for Friday at 17:00.";
  }

  function offer() {
    if (done || root.querySelector(".push-remind") || !root.firstElementChild || root.querySelector(".err")) return;
    if (when && !root.querySelector(when)) return;
    var p = document.createElement("p"), btn = document.createElement("button"), note = document.createElement("span");
    p.className = "push-remind";
    btn.type = "button";
    btn.className = "btn sec";
    btn.textContent = push ? "Remind me Friday to open this on my phone" : "Remind me Friday (calendar file)";
    btn.addEventListener("click", function () { (push ? subscribe : saveFile)(btn, note); });
    note.setAttribute("role", "status");
    p.appendChild(btn); p.appendChild(document.createTextNode(" ")); p.appendChild(note);
    root.appendChild(p);
    if (!shown) { shown = true; if (push) track("push_optin_shown"); }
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
