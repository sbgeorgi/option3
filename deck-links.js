// Copy and QR buttons for the browser deck links on the partner pages. The city name opens the deck uncounted; data-link is the counted link to hand out.
(function () {
  "use strict";
  function png(link) { // same drawing as for-guides.js: a canvas, so the download is a real PNG
    var qr = qrcode(0, "M"); qr.addData(link); qr.make();
    var cell = 8, m = 4, n = qr.getModuleCount(), c = document.createElement("canvas"); c.width = c.height = (n + 2 * m) * cell;
    var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#000";
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + m) * cell, (y + m) * cell, cell, cell);
    return c.toDataURL("image/png");
  }
  function button(text, label, act) {
    var b = document.createElement("button"); b.type = "button"; b.textContent = text; b.setAttribute("aria-label", label);
    b.style.cssText = "min-height:44px;margin:4px 0 4px 8px;padding:0 14px;border:2px solid #20201E;border-radius:2px;background:#F5F3EF;color:#20201E;font-size:16px;font-weight:600;font-family:inherit;cursor:pointer";
    b.addEventListener("click", act); return b;
  }
  document.querySelectorAll("#deck-links a[data-link]").forEach(function (a) {
    var link = a.dataset.link, city = a.textContent, li = a.parentNode, box;
    var copy = button("Copy", "Copy link for " + city, function () {
      (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(
        function () { copy.textContent = "Copied"; setTimeout(function () { copy.textContent = "Copy"; }, 1500); },
        function () { window.prompt("Copy this link", link); });
    });
    var qrBtn = button("QR", "QR code for " + city, function () {
      if (!box) {
        var img = document.createElement("img"), dl = document.createElement("a");
        img.src = dl.href = png(link); img.width = img.height = 200; img.alt = "QR code that opens the " + city + " deck";
        dl.download = "nomadswipe-" + city.toLowerCase().replace(/ /g, "-") + "-deck-qr.png"; dl.textContent = "Download PNG";
        box = document.createElement("p"); box.hidden = true; box.append(img, document.createElement("br"), dl); li.appendChild(box);
      }
      box.hidden = !box.hidden; qrBtn.setAttribute("aria-expanded", String(!box.hidden));
    });
    qrBtn.setAttribute("aria-expanded", "false");
    li.append(copy, qrBtn);
  });
})();
