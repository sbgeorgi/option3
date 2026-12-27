/* B503b2d: a website typed as example.com fails the browser's URL check and Send does nothing. Add the missing https://. */
document.addEventListener("change", function (e) {
  var i = e.target, v = i.type === "url" ? i.value.trim() : "";
  if (/^[^\s:/@?#]+\.[^\s/@?#]+([/?#]\S*)?$/.test(v)) i.value = "https://" + v;
});
