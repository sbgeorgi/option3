/* Send-to-phone form (B7a92b2): under each visible "email myself the link" mailto link, an inline form that POSTs /api/handoff and shows the answer.
   The mailto link and the WhatsApp link stay as they are (and are the whole feature without JS). Loaded by cta.js (guides) and get.html / index.html. */
(function () {
  return; // off until Netlify has RESEND_API_KEY: /api/handoff answers 503 without it, and the mailto link still works (Bd7e585).
  // Turn on: delete these two lines, then one POST to delivered@resend.dev must return 200.
  var d = document, M = { 200: "Sent. Check your inbox.", 400: "That address does not look right.", 429: "Too many tries. Try again later." };
  if (!window.fetch) return;
  var p = location.pathname, src = p === "/" || p === "/index.html" ? "home" : /^\/get/.test(p) ? "get" : "guide";
  if (!d.getElementById("ns-hf-css")) {
    var st = d.createElement("style"); st.id = "ns-hf-css";
    st.textContent = ".ns-hf{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0;font:500 14px/1.35 Inter,system-ui,sans-serif}.ns-hf label{flex:1 0 100%}.ns-hf input{flex:1 1 180px;min-height:44px;padding:0 12px;font:inherit;border:1px solid #8a857b;border-radius:8px}.ns-hf button{min-height:44px;padding:0 16px;font:inherit;font-weight:600;border:0;border-radius:8px;background:#20201E;color:#fff;cursor:pointer}.ns-hf output{flex:1 0 100%;min-height:1.35em}";
    d.head.appendChild(st);
  }
  [].forEach.call(d.querySelectorAll('a[data-handoff="email"],#handoff'), function (a, i) {
    if (!a.offsetParent || a.hasAttribute("data-hf")) return; // hidden on this screen size (phones use the store button), or done
    a.setAttribute("data-hf", "");
    var f = d.createElement("form"), id = "ns-hf-" + i;
    f.className = "ns-hf"; f.noValidate = false;
    f.innerHTML = '<label for="' + id + '">Or have us email the link to your phone</label><input id="' + id + '" type="email" name="email" required autocomplete="email" maxlength="254" placeholder="you@example.com"><button type="submit">Send link</button><output role="status" aria-live="polite"></output>';
    (a.closest(".ns-desk") || a).insertAdjacentElement("afterend", f);
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var out = f.querySelector("output"), go = f.querySelector("button");
      go.disabled = true; out.textContent = "Sending...";
      fetch("/api/handoff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: f.email.value, src: src, city: a.getAttribute("data-city") || "" }) })
        .then(function (r) { out.textContent = M[r.status] || "That did not go through. Use the email link above instead."; if (r.ok) f.email.value = ""; })
        .catch(function () { out.textContent = "That did not go through. Use the email link above instead."; })
        .then(function () { go.disabled = false; });
    });
  });
})();
