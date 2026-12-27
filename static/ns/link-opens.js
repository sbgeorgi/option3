/* "Show opens" for a venue link (B552493): the 28 day opens of one link, from ns_slug_taps. On pt/estabelecimentos.html, es/locales.html and find-us-here.html.
   Same box as the inline copy in for-hosts.js, with its words in the page's language (html lang). Only the last part of the link is sent. */
(function () {
  "use strict";
  var TEXT = {
    en: { bad: "Paste the whole link. It has /go/app/venue/ in it.", wait: "Looking it up.", one: "Opened 1 time in the last 28 days.", many: "Opened {n} times in the last 28 days.", fail: "The number did not load. Try again later." },
    pt: { bad: "Preencha a cidade acima ou cole o link inteiro, com /go/app/venue/.", wait: "Procurando.", one: "Aberto 1 vez nos últimos 28 dias.", many: "Aberto {n} vezes nos últimos 28 dias.", fail: "O número não carregou. Tente de novo mais tarde." },
    es: { bad: "Escribe la ciudad arriba o pega el enlace entero, con /go/app/venue/.", wait: "Buscando.", one: "Abierto 1 vez en los últimos 28 días.", many: "Abierto {n} veces en los últimos 28 días.", fail: "El número no cargó. Inténtalo de nuevo más tarde." }
  };
  function linkSlug(s) {
    var m = /\/go\/(?:app|play)\/venue\/([a-z0-9-]{1,80})(?![a-z0-9-])/.exec(String(s || "").trim().toLowerCase());
    return m ? m[1] : "";
  }
  if (typeof module !== "undefined") { module.exports = { linkSlug: linkSlug }; return; }
  var form = document.getElementById("tc-form"), out = document.getElementById("tc-out");
  if (!form) return;
  var key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh0aHh1aW5uYnVkbGR3a2x4bHlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzMxNzEzMDIsImV4cCI6MjA0ODc0NzMwMn0.N0cETuqoMl0GGiEKdwpb-R2zXxU1wLE5BVoa0zocMuU"; // anon key, public by design (netlify/lib/ns-count.js)
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var t = TEXT[document.documentElement.lang.slice(0, 2)] || TEXT.en, slug = linkSlug(document.getElementById("tc-link").value);
    if (!slug) { out.textContent = t.bad; return; }
    out.textContent = t.wait;
    return fetch("https://xthxuinnbudldwklxlyr.supabase.co/rest/v1/rpc/ns_slug_taps", { method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ p_slug: slug }) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (n) { if (typeof n !== "number") throw 0; if (linkSlug(document.getElementById("tc-link").value) === slug) out.textContent = n === 1 ? t.one : t.many.replace("{n}", n); })
      .catch(function () { out.textContent = t.fail; });
  });
})();
