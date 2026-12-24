/* B161cd8: Safari erases a site's localStorage after 7 days of Safari use without a tap on it; Home Screen web apps are exempt
   (https://webkit.org/blog/10218/, 24 Mar 2020). The signed-out diary trip lives only there, so offer a file copy and take it back.
   Sits beside the Expo export: lib/guestTrip.ts in the app owns the key and the shape. ?restore shows the open button in any browser. */
(function () {
  var KEY = 'diary_guest_trip_v1', SEEN = 'diary_guest_trip_seen', LANG = 'nomadswipe_language_v1',
    SESSION = 'sb-xthxuinnbudldwklxlyr-auth-token', // signed in = the trip is on the server
    FROM_DAY = 5, MAX_STOPS = 4, // FREE_PLAN.stopsPerTrip
    NAME = 'nomadswipe-trip.json', PAGE = 'https://nomadswipe.com/travel-diary?restore';
  // [warning, download, send (computer), send (iPhone), open, replace question, bad file, note sent with the file]
  var T = {
    en: ['Your trip lives in this browser. Safari can erase it after 7 days of browsing without a tap here.', 'Download trip file', 'Send to my phone', 'Share trip file', 'Open a saved trip file', 'Replace the trip in this browser with the one in the file?', 'That file could not be opened. Your trip was not changed.', 'Open this address, then choose this file:'],
    es: ['Tu viaje está en este navegador. Safari puede borrarlo tras 7 días de navegación sin un toque aquí.', 'Descargar archivo del viaje', 'Enviar a mi teléfono', 'Compartir archivo del viaje', 'Abrir un viaje guardado', '¿Reemplazar el viaje de este navegador por el del archivo?', 'No se pudo abrir el archivo. Tu viaje no cambió.', 'Abre esta dirección y elige este archivo:'],
    pt: ['Sua viagem fica neste navegador. O Safari pode apagá-la após 7 dias de navegação sem um toque aqui.', 'Baixar arquivo da viagem', 'Enviar para meu celular', 'Compartilhar arquivo da viagem', 'Abrir uma viagem salva', 'Substituir a viagem deste navegador pela do arquivo?', 'Não foi possível abrir o arquivo. Sua viagem não mudou.', 'Abra este endereço e escolha este arquivo:'],
    fr: ['Votre voyage est dans ce navigateur. Safari peut l’effacer après 7 jours de navigation sans un toucher ici.', 'Télécharger le fichier du voyage', 'Envoyer sur mon téléphone', 'Partager le fichier du voyage', 'Ouvrir un voyage enregistré', 'Remplacer le voyage de ce navigateur par celui du fichier ?', 'Impossible d’ouvrir ce fichier. Votre voyage n’a pas changé.', 'Ouvrez cette adresse, puis choisissez ce fichier :'],
    de: ['Deine Reise liegt in diesem Browser. Safari kann sie nach 7 Surftagen ohne Antippen dieser Seite löschen.', 'Reisedatei herunterladen', 'An mein Handy senden', 'Reisedatei teilen', 'Gespeicherte Reise öffnen', 'Die Reise in diesem Browser durch die aus der Datei ersetzen?', 'Die Datei konnte nicht geöffnet werden. Deine Reise blieb unverändert.', 'Öffne diese Adresse und wähle diese Datei:'],
    it: ['Il tuo viaggio è in questo browser. Safari può cancellarlo dopo 7 giorni di navigazione senza un tocco qui.', 'Scarica il file del viaggio', 'Invia al mio telefono', 'Condividi il file del viaggio', 'Apri un viaggio salvato', 'Sostituire il viaggio di questo browser con quello del file?', 'Impossibile aprire il file. Il tuo viaggio non è cambiato.', 'Apri questo indirizzo e scegli questo file:'],
    id: ['Perjalananmu tersimpan di browser ini. Safari bisa menghapusnya setelah 7 hari menjelajah tanpa ketukan di sini.', 'Unduh file perjalanan', 'Kirim ke ponselku', 'Bagikan file perjalanan', 'Buka perjalanan tersimpan', 'Ganti perjalanan di browser ini dengan yang ada di file?', 'File tidak bisa dibuka. Perjalananmu tidak berubah.', 'Buka alamat ini, lalu pilih file ini:'],
    tr: ['Seyahatin bu tarayıcıda duruyor. Safari, 7 günlük kullanımda buraya dokunmazsan onu silebilir.', 'Seyahat dosyasını indir', 'Telefonuma gönder', 'Seyahat dosyasını paylaş', 'Kayıtlı bir seyahati aç', 'Bu tarayıcıdaki seyahat dosyadakiyle değiştirilsin mi?', 'Dosya açılamadı. Seyahatin değişmedi.', 'Bu adresi aç ve bu dosyayı seç:'],
    ru: ['Ваша поездка хранится в этом браузере. Safari может удалить её после 7 дней работы без нажатий на этом сайте.', 'Скачать файл поездки', 'Отправить на телефон', 'Поделиться файлом поездки', 'Открыть сохранённую поездку', 'Заменить поездку в этом браузере поездкой из файла?', 'Не удалось открыть файл. Ваша поездка не изменилась.', 'Откройте этот адрес и выберите этот файл:'],
    zh: ['你的行程只保存在此浏览器中。若使用 Safari 满 7 天且未点按本网站，行程可能被清除。', '下载行程文件', '发送到我的手机', '分享行程文件', '打开已保存的行程', '要用文件中的行程替换此浏览器里的行程吗？', '无法打开该文件。你的行程未更改。', '打开此网址，然后选择此文件：'],
    ja: ['旅程はこのブラウザに保存されています。Safari を7日間使う間にここをタップしないと、消去されることがあります。', '旅程ファイルをダウンロード', 'スマホに送る', '旅程ファイルを共有', '保存した旅程を開く', 'このブラウザの旅程をファイルの旅程に置き換えますか？', 'ファイルを開けませんでした。旅程は変更されていません。', 'このアドレスを開いて、このファイルを選んでください：'],
    ko: ['여행은 이 브라우저에 저장되어 있어요. Safari를 7일 사용하는 동안 여기를 누르지 않으면 삭제될 수 있어요.', '여행 파일 다운로드', '내 휴대폰으로 보내기', '여행 파일 공유', '저장한 여행 열기', '이 브라우저의 여행을 파일의 여행으로 바꿀까요?', '파일을 열 수 없어요. 여행은 그대로예요.', '이 주소를 연 다음 이 파일을 선택하세요:'],
    hi: ['आपकी यात्रा इसी ब्राउज़र में है। Safari 7 दिन के इस्तेमाल में यहाँ टैप न होने पर इसे मिटा सकता है।', 'यात्रा फ़ाइल डाउनलोड करें', 'मेरे फ़ोन पर भेजें', 'यात्रा फ़ाइल शेयर करें', 'सहेजी हुई यात्रा खोलें', 'इस ब्राउज़र की यात्रा को फ़ाइल वाली यात्रा से बदलें?', 'फ़ाइल नहीं खुल सकी। आपकी यात्रा नहीं बदली।', 'यह पता खोलें, फिर यह फ़ाइल चुनें:'],
    ar: ['رحلتك محفوظة في هذا المتصفح. قد يمسحها Safari بعد 7 أيام من الاستخدام دون أي لمسة هنا.', 'تنزيل ملف الرحلة', 'إرسال إلى هاتفي', 'مشاركة ملف الرحلة', 'فتح رحلة محفوظة', 'هل تريد استبدال الرحلة في هذا المتصفح بالرحلة التي في الملف؟', 'تعذّر فتح الملف. لم تتغير رحلتك.', 'افتح هذا العنوان ثم اختر هذا الملف:']
  };

  var d = document, nav = navigator, ua = nav.userAgent || '';
  // Real Safari only: other iOS browsers and Home Screen apps have no "Version/…Safari/", and the 7-day claim is Safari's.
  var safari = /^Apple/.test(nav.vendor || '') && /Version\/.*Safari\//.test(ua) && !nav.standalone;
  var handheld = /iPhone|iPad|iPod/.test(ua) || nav.maxTouchPoints > 1;
  var asked = /[?&]restore\b/.test(location.search);
  var bar = null, shown = '';

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lang() {
    var list = [get(LANG)].concat(nav.languages || [], nav.language);
    for (var i = 0; i < list.length; i++) {
      var code = String(list[i] || '').toLowerCase().split(/[-_]/)[0];
      if (code === 'in') code = 'id';
      if (T.hasOwnProperty(code)) return code;
    }
    return 'en';
  }
  function str(v) { return typeof v === 'string' ? v : null; }
  function stop(s) {
    if (!s || !str(s.id) || !str(s.name) || !Number.isFinite(s.latitude) || !Number.isFinite(s.longitude) || Math.abs(s.latitude) > 90 || Math.abs(s.longitude) > 180) return null;
    return { id: s.id, name: s.name, country: str(s.country), state: str(s.state), latitude: s.latitude, longitude: s.longitude,
      population: Number.isFinite(s.population) ? s.population : null };
  }
  function saved() {
    try { return JSON.parse(get(KEY)).stops.map(stop).filter(Boolean).slice(0, MAX_STOPS); } catch (e) { return []; }
  }
  // All or nothing: a file with anything wrong in it writes nothing.
  function restore(text) {
    var t = T[lang()], stops = null;
    try {
      var data = JSON.parse(text);
      if (data.app === 'nomadswipe-trip' && data.stops.length && data.stops.length <= MAX_STOPS) stops = data.stops.map(stop);
    } catch (e) { stops = null; }
    if (!stops || !stops.every(Boolean)) return alert(t[6]);
    if (saved().length && !confirm(t[5])) return;
    // Never restore save/tripId: they belong to the session that made the file.
    if (!set(KEY, JSON.stringify({ stops: stops, save: false }))) return alert(t[6]);
    set(SEEN, null);
    location.replace(location.pathname);
  }
  function file() {
    return new File([JSON.stringify({ app: 'nomadswipe-trip', v: 1, stops: saved() }, null, 1)], NAME, { type: 'application/json' });
  }
  // The tap that keeps the file also restarts Safari's 7 days, so our count restarts with it and the warning rests.
  function kept() { set(SEEN, String(Date.now())); tick(); }
  function download() {
    var a = d.createElement('a'), url = URL.createObjectURL(file());
    a.href = url; a.download = NAME;
    d.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    kept();
  }
  function send() {
    // A cancelled share sheet rejects; nothing to do.
    nav.share({ files: [file()], text: T[lang()][7] + ' ' + PAGE }).then(kept, function () {});
  }
  function canSend() {
    try { return !!(nav.share && nav.canShare && nav.canShare({ files: [file()] })); } catch (e) { return false; }
  }
  function el(tag, text, css) {
    var e = d.createElement(tag);
    if (text) e.textContent = text;
    if (css) e.style.cssText = css;
    return e;
  }
  function button(text, run, css) {
    var b = el('button', text, 'min-height:36px;padding:0 12px;font:inherit;font-weight:600;border-radius:8px;cursor:pointer;' + css);
    b.type = 'button';
    b.addEventListener('click', run);
    return b;
  }

  function render(mode) {
    var code = lang(), t = T[code], key = mode && mode + code;
    if (key !== shown) {
      if (bar) bar.remove();
      bar = null; shown = key;
      if (mode) {
        bar = el('div', '', 'display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;justify-content:center;padding:6px 12px;background:#FFF4D6;color:#20201E;font:500 13px/1.35 Inter,system-ui,sans-serif;text-align:center');
        bar.id = 'ns-backup';
        if (mode === 'open') { bar.style.padding = '2px 12px'; bar.style.background = 'transparent'; }
        bar.lang = code; bar.dir = code === 'ar' ? 'rtl' : 'ltr';
        if (mode === 'warn') {
          bar.appendChild(el('p', t[0], 'flex:1 0 100%;margin:0'));
          bar.appendChild(button(t[1], download, 'border:0;background:#20201E;color:#fff'));
          if (canSend()) bar.appendChild(button(t[handheld ? 3 : 2], send, 'border:1px solid #20201E;background:transparent;color:#20201E'));
        } else {
          var input = el('input', '', 'display:none');
          input.type = 'file'; input.accept = '.json,application/json';
          input.addEventListener('change', function () {
            var f = input.files && input.files[0];
            input.value = '';
            if (!f) return;
            if (f.size > 50000) return alert(t[6]);
            f.text().then(restore, function () { alert(t[6]); });
          });
          bar.appendChild(button(t[4], function () { input.click(); }, 'border:0;background:transparent;color:#20201E;text-decoration:underline'));
          bar.appendChild(input);
        }
        d.body.insertBefore(bar, d.body.firstChild);
      }
    }
    // The diary fills the screen: it gives up exactly the bar's height (same idea as the consent banner).
    d.documentElement.classList.toggle('ns-backup-on', !!bar);
    d.documentElement.style.setProperty('--ns-backup-h', (bar ? bar.offsetHeight : 0) + 'px');
  }

  function tick() {
    var mode = '';
    if (!get(SESSION)) {
      if (saved().length) {
        var seen = Number(get(SEEN));
        if (!seen) set(SEEN, String(seen = Date.now()));
        if (asked) mode = 'open';
        else if (safari && Date.now() - seen >= FROM_DAY * 864e5) mode = 'warn';
      } else {
        set(SEEN, null);
        if (safari || asked) mode = 'open';
      }
    }
    render(mode);
  }

  var style = el('style');
  style.textContent = 'html.ns-backup-on #root{height:calc(100% - var(--ns-consent-h,0px) - var(--ns-backup-h,0px))}';
  d.head.appendChild(style);
  tick();
  setInterval(tick, 2000); // the app adds, saves and removes the trip without telling the page
})();
