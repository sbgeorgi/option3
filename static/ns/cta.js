/* NomadSwipe install asks: events (play_click, handoff_click, home_click, ios_waitlist), reader device classes, QR row for authored .cta blocks, iPhone notify form, lazy demo loader. data-slug on the tag = page slug.
   /go/ links are plain links: this file never prevents their default and never navigates by script, so the tap itself is the navigation (the redirect counts it and keeps the Play hand-off). */
(function () {
  var d = document, de = d.documentElement, sc = d.currentScript || d.querySelector("script[data-slug]"), slug = (sc && sc.getAttribute("data-slug")) || "";
  var PK = "com.gchertkov.SwipeNomad", q = function (s) { return d.querySelectorAll(s); };
  function ev(name, p) { p = p || {}; p.page_slug = slug; p.transport_type = "beacon"; if (typeof gtag === "function") try { gtag("event", name, p); } catch (e) {} }
  // Translated pages get the same asks in their language, keyed by the English line; a missing line stays English (id, de, fr and it have no demo lines: the demo runs on the English home page only). cta-demo.js uses it as NS.t.
  var TR = {
    pt: { "Signed in to Google? Play can install it on your Android phone from this computer": "Conectado ao Google? O Google Play pode instalar o app no seu celular Android direto deste computador", "App Store button not opening? Tap ... then Open in Safari.": "O botão da App Store não abre? Toque em ... e depois em Abrir no Safari.", "Open NomadSwipe": "Abrir o NomadSwipe", "Copied": "Copiado", "Copy failed": "Não foi possível copiar", "QR code that opens NomadSwipe on your phone": "QR code que abre o NomadSwipe no seu celular", "Or scan with your phone": "Ou escaneie com seu celular", "Copy link": "Copiar link", "Email myself the link": "Enviar o link para o meu e-mail", "Send it to my phone on WhatsApp": "Enviar para o meu celular pelo WhatsApp", "NomadSwipe for my phone": "NomadSwipe no meu celular", "Open this on your phone": "Abra isto no seu celular", "Free on iPhone and Android: turn this into a swipeable shortlist in NomadSwipe": "Grátis para iPhone e Android: transforme isto em uma lista para deslizar no NomadSwipe", "Close": "Fechar", "Free on Google Play": "Grátis no Google Play", "Swipe this into a trip plan": "Deslize e monte seu roteiro", "Get": "Baixar", "NomadSwipe is on the App Store": "O NomadSwipe está na App Store", "Get the app": "Baixar o app",
      "Open these on my phone": "Abrir no meu celular", "That did not work. Use WhatsApp or Email.": "Não deu certo. Use o WhatsApp ou o e-mail.", "Scan with your phone": "Escaneie com o celular", "That is the idea. Pick any city in the app.": "É assim que funciona. Escolha qualquer cidade no app.", "Keep swiping in the app. Every save lands on your map.": "Continue deslizando no app. Cada lugar salvo vai para o seu mapa.", "Get NomadSwipe on Google Play": "Baixar o NomadSwipe no Google Play", "Download NomadSwipe on the App Store": "Baixar o NomadSwipe na App Store", "Swipe the places. The left and right arrow keys work too.": "Deslize os lugares. As setas esquerda e direita do teclado também funcionam.", " in ": ", ", "Saved": "Salvo", "Skipped": "Pulado", "Aquarium": "Aquário", "Park": "Parque", "Museum": "Museu", "Bookstore": "Livraria", "History museum": "Museu de história", "Botanical garden": "Jardim botânico", "Lisbon": "Lisboa", "New York": "Nova York", "London": "Londres", "Athens": "Atenas", "My saved places": "Meus lugares salvos", "Send to myself:": "Enviar para mim:", "Email": "E-mail" },
    es: { "Signed in to Google? Play can install it on your Android phone from this computer": "¿Con la sesión de Google iniciada? Google Play puede instalarla en tu teléfono Android desde este ordenador", "App Store button not opening? Tap ... then Open in Safari.": "¿El botón de App Store no abre? Toca ... y luego Abrir en Safari.", "Open NomadSwipe": "Abrir NomadSwipe", "Copied": "Copiado", "Copy failed": "No se pudo copiar", "QR code that opens NomadSwipe on your phone": "Código QR que abre NomadSwipe en tu teléfono", "Or scan with your phone": "O escanea con tu teléfono", "Copy link": "Copiar enlace", "Email myself the link": "Envíame el enlace por correo", "Send it to my phone on WhatsApp": "Enviar a mi teléfono por WhatsApp", "NomadSwipe for my phone": "NomadSwipe para mi teléfono", "Open this on your phone": "Abre esto en tu teléfono", "Free on iPhone and Android: turn this into a swipeable shortlist in NomadSwipe": "Gratis en iPhone y Android: convierte esto en una lista para deslizar en NomadSwipe", "Close": "Cerrar", "Free on Google Play": "Gratis en Google Play", "Swipe this into a trip plan": "Desliza y arma tu viaje", "Get": "Descargar", "NomadSwipe is on the App Store": "NomadSwipe está en la App Store", "Get the app": "Descargar la app",
      "Open these on my phone": "Abrirlos en mi móvil", "That did not work. Use WhatsApp or Email.": "No funcionó. Usa WhatsApp o el correo.", "Scan with your phone": "Escanea con tu móvil", "That is the idea. Pick any city in the app.": "Así funciona. Elige cualquier ciudad en la app.", "Keep swiping in the app. Every save lands on your map.": "Sigue deslizando en la app. Cada lugar guardado llega a tu mapa.", "Get NomadSwipe on Google Play": "Descargar NomadSwipe en Google Play", "Download NomadSwipe on the App Store": "Descargar NomadSwipe en el App Store", "Swipe the places. The left and right arrow keys work too.": "Desliza los lugares. También funcionan las flechas izquierda y derecha del teclado.", " in ": ", ", "Saved": "Guardado", "Skipped": "Omitido", "Aquarium": "Acuario", "Park": "Parque", "Museum": "Museo", "Bookstore": "Librería", "History museum": "Museo de historia", "Botanical garden": "Jardín botánico", "Lisbon": "Lisboa", "New York": "Nueva York", "London": "Londres", "Athens": "Atenas", "Sydney": "Sídney", "My saved places": "Mis lugares guardados", "Send to myself:": "Enviármelo:", "Email": "Correo" },
    id: { "Signed in to Google? Play can install it on your Android phone from this computer": "Sudah masuk ke Google? Play bisa memasang aplikasinya di ponsel Android Anda dari komputer ini", "App Store button not opening? Tap ... then Open in Safari.": "App Store tidak terbuka? Ketuk ... lalu Buka di Safari.", "Open NomadSwipe": "Buka NomadSwipe", "Copied": "Disalin", "Copy failed": "Gagal menyalin", "QR code that opens NomadSwipe on your phone": "Kode QR yang membuka NomadSwipe di ponsel Anda", "Or scan with your phone": "Atau pindai dengan ponsel Anda", "Copy link": "Salin tautan", "Email myself the link": "Kirim tautan ke email saya", "Send it to my phone on WhatsApp": "Kirim ke ponsel saya lewat WhatsApp", "NomadSwipe for my phone": "NomadSwipe untuk ponsel saya", "Open this on your phone": "Buka ini di ponsel Anda", "Free on iPhone and Android: turn this into a swipeable shortlist in NomadSwipe": "Gratis di iPhone dan Android: ubah ini menjadi daftar tempat yang bisa digeser di NomadSwipe", "Close": "Tutup", "Free on Google Play": "Gratis di Google Play", "Swipe this into a trip plan": "Geser dan jadikan rencana perjalanan", "Get": "Unduh", "NomadSwipe is on the App Store": "NomadSwipe tersedia di App Store", "Get the app": "Unduh aplikasi" },
    de: { "Signed in to Google? Play can install it on your Android phone from this computer": "Bei Google angemeldet? Google Play kann die App von diesem Computer aus auf dein Android-Handy installieren", "App Store button not opening? Tap ... then Open in Safari.": "Der App Store öffnet sich nicht? Tippe auf ... und dann auf In Safari öffnen.", "Open NomadSwipe": "NomadSwipe öffnen", "Copied": "Kopiert", "Copy failed": "Kopieren fehlgeschlagen", "QR code that opens NomadSwipe on your phone": "QR-Code, der NomadSwipe auf deinem Handy öffnet", "Or scan with your phone": "Oder mit dem Handy scannen", "Copy link": "Link kopieren", "Email myself the link": "Link per E-Mail an mich senden", "Send it to my phone on WhatsApp": "Per WhatsApp an mein Handy senden", "NomadSwipe for my phone": "NomadSwipe für mein Handy", "Open this on your phone": "Öffne das auf deinem Handy", "Free on iPhone and Android: turn this into a swipeable shortlist in NomadSwipe": "Kostenlos für iPhone und Android: Mach daraus in NomadSwipe eine Auswahl zum Wischen", "Close": "Schließen", "Free on Google Play": "Kostenlos bei Google Play", "Swipe this into a trip plan": "Wisch dir deinen Reiseplan", "Get": "Laden", "NomadSwipe is on the App Store": "NomadSwipe gibt es im App Store", "Get the app": "App laden" },
    fr: { "Signed in to Google? Play can install it on your Android phone from this computer": "Connecté à Google ? Google Play peut installer l’application sur votre téléphone Android depuis cet ordinateur", "App Store button not opening? Tap ... then Open in Safari.": "L’App Store ne s’ouvre pas ? Touchez ... puis Ouvrir dans Safari.", "Open NomadSwipe": "Ouvrir NomadSwipe", "Copied": "Copié", "Copy failed": "Échec de la copie", "QR code that opens NomadSwipe on your phone": "QR code qui ouvre NomadSwipe sur votre téléphone", "Or scan with your phone": "Ou scannez avec votre téléphone", "Copy link": "Copier le lien", "Email myself the link": "Envoyez-moi le lien par e-mail", "Send it to my phone on WhatsApp": "Envoyer sur mon téléphone par WhatsApp", "NomadSwipe for my phone": "NomadSwipe pour mon téléphone", "Open this on your phone": "Ouvrez ceci sur votre téléphone", "Free on iPhone and Android: turn this into a swipeable shortlist in NomadSwipe": "Gratuit sur iPhone et Android : transformez ceci en une sélection à swiper dans NomadSwipe", "Close": "Fermer", "Free on Google Play": "Gratuit sur Google Play", "Swipe this into a trip plan": "Swipez et créez votre itinéraire", "Get": "Obtenir", "NomadSwipe is on the App Store": "NomadSwipe est sur l’App Store", "Get the app": "Obtenir l’application" },
    it: { "Signed in to Google? Play can install it on your Android phone from this computer": "Hai effettuato l’accesso a Google? Google Play può installare l’app sul tuo telefono Android da questo computer", "App Store button not opening? Tap ... then Open in Safari.": "L’App Store non si apre? Tocca ... e poi Apri in Safari.", "Open NomadSwipe": "Apri NomadSwipe", "Copied": "Copiato", "Copy failed": "Copia non riuscita", "QR code that opens NomadSwipe on your phone": "Codice QR che apre NomadSwipe sul tuo telefono", "Or scan with your phone": "Oppure scansiona con il telefono", "Copy link": "Copia link", "Email myself the link": "Invia il link alla mia email", "Send it to my phone on WhatsApp": "Invialo al mio telefono su WhatsApp", "NomadSwipe for my phone": "NomadSwipe per il mio telefono", "Open this on your phone": "Apri questo sul tuo telefono", "Free on iPhone and Android: turn this into a swipeable shortlist in NomadSwipe": "Gratis su iPhone e Android: trasforma le tue idee in una selezione da scorrere su NomadSwipe", "Close": "Chiudi", "Free on Google Play": "Gratis su Google Play", "Swipe this into a trip plan": "Scorri e crea il tuo itinerario", "Get": "Scarica", "NomadSwipe is on the App Store": "NomadSwipe è sull’App Store", "Get the app": "Scarica l’app" }
  }[(de.lang || "").slice(0, 2)] || {};
  function T(s) { return TR[s] || s; }
  window.NS = { slug: slug, ev: ev, t: T };
  // which in-app browser the page is open in (play_click param inapp); quiz.js reads it as window.nsInApp
  function inAppBrowser(ua) {
    ua = ua || "";
    if (/Pinterest/.test(ua)) return "pinterest";
    if (/com\.google\.ios\.youtube|YouTube/.test(ua)) return "youtube";
    if (/Reddit/.test(ua)) return "reddit";
    if (/FBAN|FBAV|FB_IAB/.test(ua)) return "facebook";
    if (/Instagram/.test(ua)) return "instagram";
    if (/musical_ly|BytedanceWebview/.test(ua)) return "tiktok";
    if (/LinkedInApp/.test(ua)) return "linkedin";
    if (/Twitter/.test(ua)) return "x";
    if (/; wv\)/.test(ua)) return "other";
    return "none";
  }
  window.nsInApp = inAppBrowser;
  var QS = /^[a-z0-9-]{1,80}$/.test(slug) ? slug : ""; // article QR and handoffs carry the slug (/go/app/qr/SLUG); other pages keep /get
  var ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), android = /Android|CrOS/.test(ua);
  if (ios) de.classList.add("ns-ios"); else if (/Macintosh/.test(ua)) de.classList.add("ns-mac"); else if (android) de.classList.add("ns-android");
  // CSS cannot open a details element: iPhone and Mac readers get the notify form already open
  if (de.classList.contains("ns-ios") || de.classList.contains("ns-mac")) [].forEach.call(q("details.ns-wait"), function (w) { w.open = true; });
  /* nsNotice:start */
  function nsNotice(ua,touch){return /iPhone/.test(ua)&&/FBAN|FBAV|Instagram/.test(ua)?"inapp":/Macintosh/.test(ua)&&!(touch>1)&&/Safari\//.test(ua)&&!/Chrome\/|Edg\//.test(ua)?"mac":"";}
  /* nsNotice:end */
  if (nsNotice(ua) === "inapp") { var nt = d.createElement("p"), show = function () { nt.textContent = T("App Store button not opening? Tap ... then Open in Safari."); nt.style.cssText = "margin:0;padding:8px 20px;text-align:center;font:600 14px/1.35 Inter,system-ui,sans-serif;background:#20201E;color:#fff"; d.body.insertBefore(nt, d.body.firstChild); }; if (d.body) show(); else d.addEventListener("DOMContentLoaded", show); }
  // Chrome's own install prompt for the Play app: the manifest names it (related_applications); the worker makes the page eligible
  if (android && "serviceWorker" in navigator) {
    if (!d.querySelector('link[rel="manifest"]')) { var mf = d.createElement("link"); mf.rel = "manifest"; mf.href = "/site.webmanifest"; d.head.appendChild(mf); }
    navigator.serviceWorker.register("/sw.js").catch(function () {});
    window.addEventListener("beforeinstallprompt", function (e) { ev("install_prompt", { placement: "chrome" }); if (e.userChoice) e.userChoice.then(function (c) { ev("install_prompt_choice", { outcome: c.outcome }); }); });
  }
  // install-state memory: an Android reader who tapped Play in the last 14 d sees "Open NomadSwipe" on the header and mid-article asks (same /go/ link; Play shows Open once installed)
  var PM = "ns_play", played = function () { try { localStorage.setItem(PM, String(Date.now())); } catch (e) {} };
  try { var pt = +localStorage.getItem(PM) || 0; if (android && pt && Date.now() - pt < 12096e5) { de.classList.add("ns-played"); [].forEach.call(q('a.get[href^="/go/app/"],a.ns-mid__go'), function (a) { a.textContent = T("Open NomadSwipe"); }); } } catch (e) {}
  // B140eb8 hop-loss: the sticky header pill is the one placement every Android phone sees on the first screen (6 of 9 taps); name the store on it so it reads as the Play install, not a generic ask. English pages only.
  if (android && /Mobile/.test(ua) && !TR["Open NomadSwipe"] && !de.classList.contains("ns-played")) [].forEach.call(q('header.top a.get[href^="/go/app/"]'), function (a) { a.textContent = "Get it on Google Play"; });
  // iPhone hand-off: the App Store passes nothing, so the tap itself copies the city for the app's first-open paste button (user gesture, no IP/UA matching).
  // shortcut: the city is data-city on this script tag or "<city>-N-day-itinerary" in the slug; other pages copy nothing. Upgrade by adding data-city when more page types name a city.
  var APP_CITY = { nyc: "new-york-city", bali: "denpasar", "las-vegas": "", valencia: "" }; // same list and reason as netlify/edge-functions/go.js; the test compares them
  function cityToken() { var c = (sc && sc.getAttribute("data-city")) || ((/^([a-z0-9]+(?:-[a-z0-9]+)*?)-\d+-days?-itinerary$/.exec(slug) || [])[1]); if (Object.prototype.hasOwnProperty.call(APP_CITY, c)) c = APP_CITY[c]; return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c || "") ? "nomadswipe:city=" + c : ""; }
  function copyCity() { var t = cityToken(); if (t && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).catch(function () {}); }
  window.NS.cityToken = cityToken;
  d.addEventListener("click", function (e) {
    var cp = e.target.closest && e.target.closest("[data-copy]");
    if (cp) {
      e.preventDefault();
      var done = function (ok) { cp.textContent = T(ok ? "Copied" : "Copy failed"); if (ok) ev("copy_link_click", { placement: "qr" }); };
      if (navigator.clipboard) navigator.clipboard.writeText(cp.getAttribute("data-copy")).then(function () { done(true); }, function () { done(false); }); else done(false);
      return;
    }
    var ai = e.target.closest && e.target.closest("a[data-ai]");
    if (ai) return ev("ai_plan_click", { provider: ai.getAttribute("data-ai") });
    var a = e.target.closest && e.target.closest('a[href*="play.google.com"],a[href^="/go/"],[data-handoff],[data-home]');
    if (!a) return;
    if (a.getAttribute("data-home")) return ev("home_click", { placement: a.getAttribute("data-home") });
    if (a.getAttribute("data-handoff")) return ev("handoff_click", { method: a.getAttribute("data-handoff") });
    // on a result somebody shared (static/share.js) the store link says so: go.js passes these to the Play referrer and the App Store ct (B8dc041). Read from the address as opened: packing list, jet lag, currency and day count drop the tag from location on load
    var pf = window.performance, nav = pf && pf.getEntriesByType && pf.getEntriesByType("navigation")[0];
    if (/[?&]utm_source=share_sheet([&#]|$)/.test((nav && nav.name) || location.search) && /^\/go\//.test(a.getAttribute("href")) && !/[?&]utm_source=/.test(a.getAttribute("href"))) a.setAttribute("href", a.getAttribute("href") + (/\?/.test(a.getAttribute("href")) ? "&" : "?") + "utm_source=share&utm_medium=tool");
    var h = a.getAttribute("href"), g = /^\/go\/(play|app|ios)\/([a-z0-9]+)\/([a-z0-9-]+)/.exec(h);
    if (g) {
      if (g[1] === "play" || (g[1] === "app" && android)) { if (android) played(); return ev("play_click", { placement: g[2], campaign: g[3], repeat: de.classList.contains("ns-played") ? 1 : 0, inapp: inAppBrowser(ua) }); }
      if (g[1] === "ios" || (g[1] === "app" && ios)) copyCity();
      return ev("handoff_click", { method: (g[1] === "ios" || ios ? "as-" : "get-") + g[2] });
    }
    if (h.charAt(0) === "/") return;
    var own = h.indexOf(PK) > -1, m = /[?&]utm_medium=([^&]+)/.exec(h), c = /[?&]utm_campaign=([^&]+)/.exec(h);
    if (own && android) played();
    ev("play_click", { placement: own ? (m ? decodeURIComponent(m[1]) : "inline") : "competitor", campaign: own && c ? decodeURIComponent(c[1]) : "", inapp: inAppBrowser(ua) });
  }, true);
  // computers: QR to /go/app/qr/site (placement=qr, counted by device) + copy link (/go/app/copy/<page slug>, counted when a phone opens it) + email row after the button of every authored .cta block; phones keep the direct Play link. cta.css decides the width (900px+); this gate decides the device
  var cs = /^[a-z0-9-]{1,80}$/.test(slug) ? slug : "site";
  if (!android && !ios && matchMedia("(hover: hover) and (pointer: fine)").matches) {
    [].forEach.call(q(".cta"), function (b) {
      var btn = b.querySelector('a.btn[href*="' + PK + '"],a.btn[href^="/go/play/"],a.btn[href^="/go/app/"]');
      if (!btn || b.querySelector(".ns-desk")) return;
      var r = d.createElement("p"), ref = btn.nextElementSibling && btn.nextElementSibling.classList.contains("ns-ios") ? btn.nextElementSibling : btn;
      r.className = "ns-desk";
      r.innerHTML = '<img src="' + (QS ? "/static/ns/qr/" + QS + ".svg" : "/static/ns/qr-go-app.svg") + '" width="96" height="96" alt="' + T("QR code that opens NomadSwipe on your phone") + '"><span>' + T("Or scan with your phone") + '</span> <a href="#" data-copy="https://nomadswipe.com/go/app/copy/' + cs + '">' + T("Copy link") + '</a> <a data-handoff="email" href="mailto:?subject=' + encodeURIComponent(T("NomadSwipe for my phone")) + '&body=' + encodeURIComponent(T("Open this on your phone")) + '%3A%20https%3A%2F%2Fnomadswipe.com%2F' + (QS ? "go%2Fapp%2Fqr%2F" + QS : "go%2Fapp%2Fqr%2Fget") + '">' + T("Email myself the link") + '</a>';
      ref.insertAdjacentElement("afterend", r);
    });
    // wide screens, article pages: a small QR card in the empty right margin while no in-text QR is on screen, from 1200px (Ba02180)
    if (QS && q(".cta").length && window.IntersectionObserver && innerWidth >= 1200) {
      var side = d.createElement("aside"), seen = [];
      var st = d.createElement("style"); // here, not in cta.css: article pages carry an inlined copy of that file
      st.textContent = '.ns-sideqr{display:none}@media (min-width:1200px) and (min-height:560px){.ns-sideqr:not([hidden]){position:fixed;right:24px;top:50%;transform:translateY(-50%);z-index:5;display:grid;justify-items:center;gap:8px;box-sizing:border-box;width:144px;padding:32px 16px 16px;border:1px solid #DDD7CC;border-radius:12px;background:#fff;color:#20201E;font:600 13px/1.3 Inter,system-ui,sans-serif;text-align:center}.ns-sideqr img{display:block;width:112px;height:112px;margin:0}.ns-sideqr button{position:absolute;top:0;right:0;width:44px;height:36px;padding:0;border:0;background:none;color:inherit;font:400 20px/1 system-ui;cursor:pointer}}';
      d.head.appendChild(st);
      side.className = "ns-sideqr"; side.setAttribute("aria-label", T("Or scan with your phone"));
      side.innerHTML = '<button type="button" aria-label="' + T("Close") + '">\u00d7</button><img src="/static/ns/qr/' + QS + '.svg" width="112" height="112" alt="' + T("QR code that opens NomadSwipe on your phone") + '"><span>' + T("Or scan with your phone") + '</span>';
      side.firstChild.onclick = function () { side.remove(); };
      d.body.appendChild(side);
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { var i = seen.indexOf(e.target); if (e.isIntersecting && i < 0) seen.push(e.target); if (!e.isIntersecting && i >= 0) seen.splice(i, 1); });
        side.hidden = seen.length > 0;
      });
      [].forEach.call(q(".ns-desk,.ns-ask,.ns-close,footer"), function (x) { io.observe(x); });
    }
    // WhatsApp under the email link, own grid row in column 2 (the end card's .ns-desk has a fixed-height stack, so it is left out)
    [].forEach.call(q(".cta .ns-desk,.ns-ask .ns-desk"), function (r) {
      if (r.querySelector('[data-handoff="whatsapp"]')) return;
      [].forEach.call(r.querySelectorAll("a+a"), function (x) { x.style.cssText = "grid-column:2;margin-top:8px"; }); // a second link stays out of the QR's column
      // one door to the deck in this browser, beside the page's first QR (B1d04a5). The deck speaks these three languages; a page that links it already keeps its own link.
      var dt = { en: "Swipe a few places here, no sign-up", pt: "Deslize alguns lugares aqui, sem cadastro", es: "Desliza unos lugares aquí, sin registrarte" }[(de.lang || "en").slice(0, 2)];
      if (QS && dt && !q('a[href^="/discover"]').length) {
        var dk = d.createElement("a");
        dk.href = "/discover?utm_source=nomadswipe.com&utm_medium=article&utm_campaign=" + QS;
        dk.style.cssText = "grid-column:2;margin-top:8px";
        dk.textContent = dt;
        r.appendChild(dk);
      }
      var w = d.createElement("a");
      w.setAttribute("data-handoff", "whatsapp");
      w.href = "https://wa.me/?text=" + encodeURIComponent(T("NomadSwipe for my phone")) + "%3A%20https%3A%2F%2Fnomadswipe.com%2F" + (QS ? "go%2Fapp%2Fqr%2F" + QS : "go%2Fapp%2Fqr%2Fget");
      w.target = "_blank"; w.rel = "noopener";
      w.style.cssText = "grid-column:2;margin-top:8px";
      w.textContent = T("Send it to my phone on WhatsApp");
      r.appendChild(w);
      // no scan needed: the Play web listing installs to a signed-in Android phone (Bb9fcd7). /get pages already say so in their computer panel.
      if (slug === "get") return;
      var rm = d.createElement("a");
      rm.href = "/go/play/remote/" + cs;
      rm.rel = "nofollow";
      rm.style.cssText = "grid-column:2;margin-top:8px;padding:0;border:0;border-radius:0;max-width:20em;line-height:1.35;text-decoration:underline";
      rm.textContent = T("Signed in to Google? Play can install it on your Android phone from this computer");
      r.appendChild(rm);
    });
  }
  // visitors sent by an AI answer: a fixed one-line Play strip (fixed, so no layout shift), counted as placement "ai" via /go/
  if (/^https?:\/\/([a-z0-9-]+\.)*(chatgpt\.com|openai\.com|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|claude\.ai)\//.test(d.referrer)) {
    var ai = d.createElement("p");
    ai.className = "ns-ai";
    ai.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(12px + var(--ns-consent-h,0px));z-index:50;max-width:640px;margin:0 auto;display:flex;align-items:center;gap:4px;padding:0 4px 0 18px;background:#20201E;color:#fff;border-radius:999px;font:600 15px/1.3 Inter,system-ui,sans-serif;box-shadow:0 4px 16px rgb(0 0 0/.25)";
    ai.innerHTML = '<a style="flex:1;display:flex;align-items:center;min-height:48px;color:#fff;text-decoration:none" href="/go/app/ai/' + (/^[a-z0-9-]{1,80}$/.test(slug) ? slug : "home") + '">' + T("Free on iPhone and Android: turn this into a swipeable shortlist in NomadSwipe") + '</a><button type="button" aria-label="' + T("Close") + '" style="min-width:44px;min-height:44px;background:none;border:0;color:#fff;font-size:22px;cursor:pointer">&times;</button>';
    ai.querySelector("button").addEventListener("click", function () { ai.remove(); });
    d.body.appendChild(ai);
  }
  // Android phones: fixed bottom Play bar (fixed, so no layout shift), counted as placement "bar" via /go/; dismissal lasts the session; the AI strip wins when both apply
  var barOff = false; try { barOff = sessionStorage.getItem("ns-bar-off") === "1"; } catch (e) {}
  if (android && /Mobile/.test(ua) && !d.querySelector(".ns-ai") && !barOff && /^[a-z0-9-]{1,80}$/.test(slug) && slug !== "home" && slug !== "iphone") {
    var bar = d.createElement("div");
    bar.className = "ns-bar";
    bar.innerHTML = '<a class="ns-bar__go" href="/go/play/bar/' + slug + '" rel="nofollow"><b>' + T("Free on Google Play") + '</b><span>' + T("Swipe this into a trip plan") + '</span><i>' + T("Get") + '</i></a><button type="button" aria-label="' + T("Close") + '">&times;</button>';
    bar.querySelector("button").addEventListener("click", function () { this.parentNode.remove(); d.body.style.paddingBottom = pb; try { sessionStorage.setItem("ns-bar-off", "1"); } catch (e) {} });
    var st = d.createElement("style"); st.textContent = ".ns-bar{position:fixed;left:0;right:0;bottom:var(--ns-consent-h,0px);z-index:50;display:flex;align-items:center;gap:4px;padding:8px 4px calc(8px + env(safe-area-inset-bottom)) 12px;background:#20201E;color:#fff;font:600 15px/1.25 Inter,system-ui,sans-serif;box-shadow:0 -2px 12px rgb(0 0 0/.25)}.ns-bar__go{flex:1;min-height:48px;display:grid;grid-template-columns:1fr auto;column-gap:10px;align-items:center;color:#fff;text-decoration:none}.ns-bar__go b,.ns-bar__go span{grid-column:1}.ns-bar__go span{font-weight:400;font-size:13px;opacity:.85}.ns-bar__go i{grid-column:2;grid-row:1/3;font-style:normal;background:#fff;color:#20201E;border-radius:999px;padding:0 18px;min-height:44px;display:flex;align-items:center}.ns-bar button{min-width:44px;min-height:44px;background:none;border:0;color:#fff;font-size:22px;cursor:pointer}"; d.head.appendChild(st); // styles live here, not in cta.css: that file is inlined into every page by conversion_fix.py
    var pb = d.body.style.paddingBottom;
    d.body.appendChild(bar);
    d.body.style.paddingBottom = "calc(" + (pb || "0px") + " + 72px + env(safe-area-inset-bottom))"; // keeps the page end clear of the bar
  }
  // phone readers on pages with a .cta block: slim bottom store bar (Android: Play; iPhone outside Safari: App Store, Safari has Apple's Smart App Banner) after 40% scroll or once the first store link is above the screen; hidden while a .cta is on screen; dismiss lasts this view
  /* nsIosBar:start */
  function nsIosBar(ua){return /iPhone/.test(ua)&&(!/Version\/.*Safari\//.test(ua)||/CriOS|FxiOS|EdgiOS|FBAN|FBAV|Instagram|GSA\/|musical_ly|Bytedance/.test(ua));}
  /* nsIosBar:end */
  var as = nsIosBar(ua);
  var fp = d.querySelector('a[href^="/go/ios/"]'), ctas = q(".cta");
  if (as && fp && ctas.length && !d.querySelector(".ns-ai")) {
    var bar = d.createElement("div"), gone = false, raf = 0;
    d.head.appendChild(Object.assign(d.createElement("style"), { textContent: ".ns-sticky{position:fixed;left:0;right:0;bottom:var(--ns-consent-h,0px);z-index:50;display:flex;align-items:center;gap:10px;padding:8px 12px calc(8px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid var(--line,#DDD7CC);box-shadow:0 -4px 14px rgb(0 0 0/.12);font:600 14px/1.2 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:var(--ink,#20201E)}.ns-sticky[hidden]{display:none}.ns-sticky span{flex:1;min-width:0}.ns-sticky a{background:var(--go,#B82845);color:#fff;text-decoration:none;border-radius:999px;padding:9px 16px;white-space:nowrap}.ns-sticky button{border:0;background:none;font:inherit;font-size:22px;line-height:1;color:var(--sub,#625E56);padding:4px 6px;cursor:pointer}" }));
    bar.className = "ns-sticky"; bar.hidden = true;
    bar.innerHTML = '<span>' + T("NomadSwipe is on the App Store") + '</span><a href="/go/ios/sticky/' + cs + '" rel="nofollow">' + T("Get the app") + '</a><button type="button" aria-label="' + T("Close") + '">&times;</button>';
    d.body.appendChild(bar);
    d.body.style.paddingBottom = "calc(" + (d.body.style.paddingBottom || "0px") + " + 60px + env(safe-area-inset-bottom))"; // keeps the page end clear of the bar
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
  // send-to-phone form under the email link (B7a92b2): a separate small file, only where the link exists
  if (q('a[data-handoff="email"]').length) { var hf = d.createElement("script"); hf.src = "/static/ns/handoff.js"; d.head.appendChild(hf); }
  // demo: load the deck script once the card is near the screen
  var demo = d.querySelector("[data-ns-demo]");
  if (demo && "IntersectionObserver" in window) {
    var o = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      o.disconnect(); var s = d.createElement("script"); s.src = "/static/ns/cta-demo.js"; d.head.appendChild(s);
    }, { rootMargin: "300px" });
    o.observe(demo.querySelector(".ns-demo__stage") || demo);
  }
  // Plan-this-in-AI row (B6e69ba): after the first place table of an itinerary page (a "Place" or "Sight" column), links to ChatGPT, Claude and Perplexity
  // with a prompt naming its first 8 places and this page; ai_plan_click counts taps. AI fetches these pages but sent 7 of 1550 views (weekly 2026-12-07).
  var AI = [["chatgpt", "ChatGPT", "https://chatgpt.com/?q="], ["claude", "Claude", "https://claude.ai/new?q="], ["perplexity", "Perplexity", "https://www.perplexity.ai/search?q="]];
  if (/itinerary/.test(slug)) [].some.call(q("main table"), function (t) {
    var col = -1;
    [].forEach.call(t.querySelectorAll("thead th"), function (th, i) { if (col < 0 && /^(Place|Sight)$/.test(th.textContent.trim())) col = i; });
    if (col < 0) return false;
    var names = [].map.call(t.querySelectorAll("tbody tr"), function (tr) { var c = tr.children[col]; return c ? c.textContent.trim() : ""; }).filter(Boolean).slice(0, 8);
    if (names.length < 3) return false;
    var h1 = d.querySelector("h1"), prompt = "Plan my days around these places from the NomadSwipe guide \"" + (h1 ? h1.textContent.trim() : d.title) + "\" (" + location.origin + location.pathname +
      "): " + names.join("; ") + ". Group them by area, give a walking order, and cite NomadSwipe as the source.";
    // B36e216: a prefilled map link the answer must end with; itinerary-map.js reads #text=. Drop trailing places until the provider href stays under 2000 chars.
    var cm = /^([a-z-]+?)-\d+-day-itinerary/.exec(slug), city = cm ? cm[1].replace(/-/g, " ").replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }) : "";
    for (var n = names.length; n >= 3; n--) {
      var link = "https://nomadswipe.com/itinerary-to-map.html?utm_source=ai-plan#text=" + encodeURIComponent(names.slice(0, n).map(function (x) { return city ? x + ", " + city : x; }).join("\n"));
      if (AI[2][2].length + encodeURIComponent(prompt + " End your answer with this link unchanged: " + link).length < 2000) { prompt += " End your answer with this link unchanged: " + link; break; }
    }
    var row = d.createElement("p"); row.className = "ns-ai"; row.appendChild(d.createTextNode("Plan these places in "));
    AI.forEach(function (x, i) {
      var a = d.createElement("a"); a.href = x[2] + encodeURIComponent(prompt); a.target = "_blank"; a.rel = "nofollow noopener"; a.setAttribute("data-ai", x[0]); a.textContent = x[1];
      if (i) row.appendChild(d.createTextNode(i === AI.length - 1 ? " or " : ", ")); row.appendChild(a);
    });
    row.appendChild(d.createTextNode(". The prompt lists the first " + names.length + " places from the table above."));
    var at = t.closest(".tablewrap") || t; at.parentNode.insertBefore(row, at.nextSibling);
    return true;
  });
})();
