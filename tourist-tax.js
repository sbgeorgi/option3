// Tourist tax by city. Every rate below was read from the linked official page on 2026-12-14 (AS_OF; Florence, Prague and Venice 2026-12-24; Amsterdam 2027: city ordinance https://lokaleregelgeving.overheid.nl/CVDR703815/2, read 2026-12-24; Venice from April 2027: https://www.comune.venezia.it/sites/comune.venezia.it/files/documenti/Tributi/ids/TARIFFE%20IDS%20in%20vigore%20dal%2001.04.2027.pdf, read 2026-12-31); none is from memory.
// Money is integer cents; percentages are basis points (1250 = 12.5%). Per night = total / nights entered.
(function () {
  var AS_OF = "2026-12-14";

  // kind: "pct" = share of the stay price, "person" = per taxed guest per night, "room" = per room per night.
  // cap = most nights taxed per stay. Texts are shown on the page and in the raw-HTML rules table.
  var CITIES = {
    amsterdam: {
      name: "Amsterdam", kind: "pct", asOf: "2026-12-24", priceLabel: "Price per night for the whole booking, excl. VAT (EUR)",
      periods: [
        { id: "p1", label: "Nights to 31 December 2026 (12.5%)", bp: 1250 },
        { id: "p2", label: "Nights from 1 January 2027 (16%)", bp: 1600, from: "2027-01-01" }
      ],
      rule: "12.5% of the overnight price for stays to 31 December 2026, 16% from 1 January 2027, both excluding VAT, whatever the number of guests.",
      notes: ["The 16% is in the city's published tourist tax ordinance, valid from 1 January 2027 (article text in Dutch)."],
      source: "https://www.amsterdam.nl/en/municipal-taxes/tourist-tax/", sourceLabel: "City of Amsterdam: Tourist tax"
    },
    barcelona: {
      name: "Barcelona", kind: "person", cap: 7, guestsLabel: "Guests",
      bands: [
        { id: "h5", label: "5-star or luxury hotel", cents: 1200 },
        { id: "h4", label: "4-star or 4-star superior hotel", cents: 840 },
        { id: "tu", label: "Tourist-use dwelling", cents: 950 },
        { id: "hostel", label: "Youth hostel", cents: 600 },
        { id: "other", label: "Other campsite or establishment", cents: 700 }
      ],
      rule: "Per person per night (day or part of a day): the Catalan tax plus the Barcelona city surcharge, for up to 7 nights in a row in the same accommodation. Rates for stays from 1 April 2026 to 31 March 2027.",
      notes: ["From 1 April 2027 to 31 March 2028 the city surcharge is 6.00 for every type of accommodation (Barcelona ordinance 2.2). The Catalan Tax Agency page does not give the 2027-28 general rate, so this calculator covers stays up to 31 March 2027.", "Exemptions are not covered here; check the Catalan Tax Agency."],
      source: "https://atc.gencat.cat/web/.content/atc_tributs/ieet/documents/IEET-info-rates-en.pdf", sourceLabel: "Catalan Tax Agency: rates from 1 April 2026"
    },
    brussels: {
      name: "Brussels", kind: "room", exemptOverNights: 90,
      bands: [
        { id: "std", label: "Hotel or other standard establishment", cents: 500 },
        { id: "home", label: "Homestay", cents: 400 }
      ],
      rule: "Per accommodation unit (a bedroom or a space arranged for sleeping) per overnight stay, municipal surcharges included, from tax year 2026. The tax is on the unit, not on the number of guests.",
      notes: ["No tax is due for stays of more than 90 days.", "Campsites are left out: the two official pages disagree on their 2026 rate."],
      source: "https://be.brussels/en/taxes-finances/taxes/taxes-businesses-and-professional-activities/regional-tax-tourist-accommodation-establishments", sourceLabel: "Brussels-Capital Region: Regional tax on tourist accommodation establishments"
    },
    florence: {
      name: "Florence", kind: "person", cap: 7, asOf: "2026-12-24", guestsLabel: "Guests aged 12 and over",
      bands: [
        { id: "h1", label: "1-star hotel or tourist residence", cents: 350 },
        { id: "h2", label: "2-star hotel or tourist residence", cents: 450 },
        { id: "h3", label: "3-star hotel or tourist residence", cents: 600 },
        { id: "h4", label: "4-star hotel or tourist residence", cents: 700 },
        { id: "h5", label: "5-star hotel or tourist residence", cents: 800 },
        { id: "rent", label: "B&B, guest house, holiday apartment or short tourist rental", cents: 600 },
        { id: "historic", label: "Historic residence", cents: 700 },
        { id: "hostel", label: "Hostel", cents: 400 },
        { id: "camp", label: "Campsite", cents: 350 }
      ],
      rule: "Per person per night, up to 7 consecutive nights, at the rates in force from 1 February 2025: 1-star hotel or tourist residence 3.50; 2-star 4.50; 3-star 6.00; 4-star 7.00; 5-star 8.00; B&B, guest house, holiday apartment or short tourist rental 6.00; historic residence 7.00; hostel 4.00; campsite 3.50. Children under 12 are exempt.",
      notes: ["Residents of Florence do not pay. Other exemptions and reductions are on the city page.", "Aparthotel (residence) and farm stay rates are not offered here."],
      source: "https://www.comune.firenze.it/imposta-di-soggiorno-informati", sourceLabel: "Comune di Firenze: Imposta di soggiorno (in Italian)"
    },
    lisbon: {
      name: "Lisbon", kind: "person", cap: 7, cents: 400, guestsLabel: "Guests over 13",
      rule: "4.00 per guest over the age of 13 per overnight stay, for up to 7 nights per stay. In force from 1 September 2024.",
      notes: ["The city notice states no 2027 change."],
      source: "https://www.lisboa.pt/en/cidade-informa/news/detail/tourist-tax-on-overnight-stays-rises-to-4-euros", sourceLabel: "Lisbon City Council: Tourist tax on overnight stays rises to 4 euros"
    },
    paris: {
      name: "Paris", kind: "person", guestsLabel: "Adults (18 and over)",
      bands: [
        { id: "palace", label: "Palace", cents: 1593 },
        { id: "s5", label: "5 stars", cents: 1170 },
        { id: "s4", label: "4 stars", cents: 845 },
        { id: "s3", label: "3 stars", cents: 553 },
        { id: "s2", label: "2 stars", cents: 325 },
        { id: "s1", label: "1 star (also holiday villages, B&B, hostels)", cents: 260 },
        { id: "unclass", label: "Unclassified or awaiting classification", pctBp: 1625, capCents: 1593 }
      ],
      priceLabel: "Price per night for the whole booking, excl. VAT (EUR)",
      rule: "Per adult per night, all parts included (city, department, Grand Paris, Ile-de-France Mobilites). Unclassified lodging: 5% of the per-person nightly price plus the additional parts (16.25% in all), capped at 15.93.",
      notes: ["Unclassified: the per-person price is the booking price divided by all travellers, children included. Here it is divided by the adults you enter, so with children the result can run high.", "The City of Paris states that the 2027 grid is identical to 2026, subject to later legislation."],
      source: "https://taxedesejour.paris.fr/includes/download/rv3R1V-Les-tarifs-en-vigueur-a-partir-du-1er-janvier-2026.pdf?lang=en", sourceLabel: "Ville de Paris: rates from 1 January 2026"
    },
    porto: {
      name: "Porto", kind: "person", cap: 7, cents: 300, guestsLabel: "Guests aged 13 and over",
      rule: "3.00 per guest per night, up to 7 consecutive nights (21 at most). Guests aged 12 and under are exempt.",
      notes: ["Further exemptions (medical stays, disability of 60% or more and others) need proof; see the city page."],
      source: "https://atividadeseconomicas.cm-porto.pt/alojamento-local/taxa-municipal-turistica-do-porto", sourceLabel: "Porto City Council: Taxa Municipal Turistica"
    },
    prague: {
      name: "Prague", kind: "person", cents: 5000, currency: "CZK", exemptOverNights: 60, asOf: "2026-12-24", guestsLabel: "Guests aged 18 and over",
      rule: "50 CZK per person per night (each day of the stay except the day of arrival), from 1 January 2022. Guests under 18 are exempt. A stay of more than 60 nights with one provider is not taxed.",
      notes: ["The law and the city ordinance also exempt some other guests; see the page."],
      source: "https://www.praha7.cz/potrebuji-zaridit/mistni-poplatky/mistni-poplatek-z-pobytu/", sourceLabel: "Prague 7 city district: local fee for stays (in Czech)"
    },
    rome: {
      name: "Rome", kind: "person", cap: 10, guestsLabel: "Guests aged 10 and over",
      bands: [
        { id: "h1", label: "1-star hotel", cents: 400 },
        { id: "h2", label: "2-star hotel", cents: 500 },
        { id: "h3", label: "3-star hotel", cents: 600 },
        { id: "h4", label: "4-star hotel", cents: 750 },
        { id: "h5", label: "5-star hotel", cents: 1000 },
        { id: "bb", label: "Bed and breakfast", cents: 600 },
        { id: "rent", label: "Short-term rental (locazione breve)", cents: 600 },
        { id: "hostel", label: "Hostel", cents: 350 }
      ],
      rule: "Per person per night by type of lodging, for up to 10 nights. Tariff table of the Giunta Capitolina decision of 17 July 2023, in force since 1 October 2023. Children under 10 are exempt.",
      notes: ["The tariff table counts 10 consecutive nights in the calendar year in the same property; the 2024 regulation says up to 10 nights in all in a calendar year.", "Other lodging types (farm stays, guest houses, campsites) are not offered here."],
      source: "https://www.comune.roma.it/web-resources/cms/documents/Nuove_tariffe_contributo_di_soggiorno_dal_01.10.2023_logo.pdf", sourceLabel: "Roma Capitale: new tariffs from 1 October 2023"
    },
    venice: {
      name: "Venice", kind: "person", cap: 5, asOf: "2026-12-24", guestsLabel: "Guests aged 17 and over", halfLabel: "Children aged 10 to 16 (reduced rate)",
      periods: [
        { id: "high", label: "Nights to 31 March 2027, except January" },
        { id: "low", label: "Nights in January 2027 (low season)", month: "01" },
        { id: "apr27", label: "Nights from 1 April 2027 (historic centre, Giudecca and islands only)", from: "2027-04-01", asOf: "2026-12-31" }
      ],
      bands: [
        { id: "h1", label: "1-star hotel, historic centre", cents: 100, halfCents: 50, lowCents: 70, lowHalfCents: 30, aprCents: 400, aprHalfCents: 200 },
        { id: "h2", label: "2-star hotel, historic centre", cents: 200, halfCents: 100, lowCents: 140, lowHalfCents: 70, aprCents: 500, aprHalfCents: 250 },
        { id: "h3", label: "3-star hotel, historic centre", cents: 350, halfCents: 170, lowCents: 240, lowHalfCents: 120, aprCents: 700, aprHalfCents: 350 },
        { id: "h4", label: "4-star hotel, historic centre", cents: 450, halfCents: 220, lowCents: 310, lowHalfCents: 160, aprCents: 800, aprHalfCents: 400 },
        { id: "h5", label: "5-star hotel, historic centre", cents: 500, halfCents: 250, lowCents: 350, lowHalfCents: 170, aprCents: 950, aprHalfCents: 470 },
        { id: "r1", label: "Tourist rental, cadastral category A/1, A/8, A/9", cents: 500, halfCents: 250, lowCents: 350, lowHalfCents: 170, aprCents: 750, aprHalfCents: 370 },
        { id: "r2", label: "Tourist rental, A/2, A/3, A/6, A/7, A/11", cents: 400, halfCents: 200, lowCents: 280, lowHalfCents: 140, aprCents: 750, aprHalfCents: 370 },
        { id: "r3", label: "Tourist rental, A/4, A/5", cents: 300, halfCents: 150, lowCents: 210, lowHalfCents: 100, aprCents: 750, aprHalfCents: 370 }
      ],
      rule: "Overnight tax per person per night, for up to 5 consecutive nights. Hotels in the historic centre, Giudecca and the main hotel islands. Stays to 31 March 2027, January excepted: 1 star 1.00; 2 stars 2.00; 3 stars 3.50; 4 stars 4.50; 5 stars 5.00; tourist rentals anywhere in the municipality 5.00, 4.00 or 3.00 by cadastral category; January rates are lower. From 1 April 2027: 1 star 4.00; 2 stars 5.00; 3 stars 7.00; 4 stars 8.00; 5 stars 9.50; tourist rentals in the historic centre, Giudecca and the islands 7.50, whatever the category. Children under 10 are exempt and those aged 10 to 16 pay a reduced rate.",
      notes: ["The city's day-visitor access fee is a different charge and is not calculated here.", "Other lodging types and the lower rates for the mainland and for the Lido and other lagoon islands (from April 2027 in October to March) are not offered here.", "A stay that crosses 31 December 2026, 1 February 2027 or 1 April 2027 has nights in two periods: work out each part on its own, and count at most 5 nights in all."],
      source: "https://www.comune.venezia.it/it/content/tariffe-ids-dal-19052020", sourceLabel: "Comune di Venezia: Tariffe IDS (in Italian)"
    },
    vienna: {
      name: "Vienna", kind: "pct", priceLabel: "Price per night for the whole booking, excl. VAT and breakfast (EUR)",
      periods: [
        { id: "p1", label: "Stay from 1 July 2026 to 30 June 2027 (5%)", bp: 500 },
        { id: "p2", label: "Stay from 1 July 2027 (8%)", bp: 800, from: "2027-07-01" }
      ],
      rule: "5% of the stay price for stays from 1 July 2026 to 30 June 2027, 8% from 1 July 2027, both excluding VAT and breakfast. The 11% lump-sum deduction of the old 3.2% rate no longer applies.",
      notes: ["Exempt: minors on school trips, in vocational training or in youth hostels; students at Vienna universities; people living in the lodging for more than 3 months without a break."],
      source: "https://www.wien.gv.at/amtswege/ortstaxe", sourceLabel: "City of Vienna: Ortstaxe"
    }
  };

  function whole(n, label, min, max) {
    if (typeof n !== "number" || !isFinite(n) || Math.floor(n) !== n || n < min || n > max) throw new Error(label + " must be a whole number from " + min + " to " + max + ".");
    return n;
  }

  // calc("paris", { nights: 3, guests: 2, band: "s4" }) -> { totalCents, perNightCents, taxedNights, detail }
  function calc(id, o) {
    var c = CITIES[id];
    if (!c) throw new Error("Choose a city.");
    var nights = whole(o.nights, "Nights", 1, 365), total, taxed = nights, detail, band;
    if (c.kind === "pct") {
      var p = c.periods ? c.periods.filter(function (x) { return x.id === o.period; })[0] || c.periods[0] : null, bp = p ? p.bp : c.bp;
      var price = Math.round(o.priceCents);
      if (!isFinite(price) || price < 0) throw new Error("Enter the nightly price as a number, 0 or more.");
      total = Math.round(price * nights * bp / 10000);
      detail = (bp / 100) + "% of " + eur(price * nights);
    } else {
      band = c.bands ? c.bands.filter(function (x) { return x.id === o.band; })[0] : null;
      if (c.bands && !band) throw new Error("Choose the type of lodging.");
      var unit = c.kind === "room" ? whole(o.rooms, "Rooms", 1, 50) : whole(o.guests, "Guests", 1, 50);
      if (c.exemptOverNights && nights > c.exemptOverNights) { taxed = 0; total = 0; detail = "stays of more than " + c.exemptOverNights + " nights pay no tax"; }
      else {
        if (c.cap) taxed = Math.min(nights, c.cap);
        var low = !!c.periods && o.period === "low", apr = !!c.periods && o.period === "apr27"; // Venice; the hidden select keeps its value across cities
        var per = band ? (apr ? band.aprCents : low ? band.lowCents : band.cents) : c.cents;
        if (band && band.pctBp) {
          var pp = Math.round(o.priceCents);
          if (!isFinite(pp) || pp < 0) throw new Error("Enter the nightly price as a number, 0 or more.");
          per = Math.min(band.capCents, Math.round(pp / unit * band.pctBp / 10000));
        }
        total = per * unit * taxed;
        detail = unit + (c.kind === "room" ? " room" : " guest") + (unit > 1 ? "s" : "") + " x " + taxed + " night" + (taxed > 1 ? "s" : "") + " x " + eur(per, c.currency);
        var half = c.halfLabel && o.half ? whole(o.half, "Children", 0, 50) : 0;
        if (half) {
          var perHalf = apr ? band.aprHalfCents : low ? band.lowHalfCents : band.halfCents;
          total += perHalf * half * taxed;
          detail += " + " + half + " at the reduced rate x " + taxed + " night" + (taxed > 1 ? "s" : "") + " x " + eur(perHalf);
        }
      }
    }
    return { totalCents: total, perNightCents: Math.round(total / nights), taxedNights: taxed, detail: detail };
  }

  // the period in force on a day ("2027-01-01"); the page starts on today's
  // the visitor's own calendar day, not the UTC one
  function dayOf(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function periodOn(id, day) { return CITIES[id].periods.filter(function (p) { return p.month ? day.slice(5, 7) === p.month : !p.from || p.from <= day; }).pop().id; }

  // euros unless the city taxes in its own currency (no conversion)
  function eur(cents, currency) { return currency ? (cents / 100).toFixed(2) + " " + currency : "€" + (cents / 100).toFixed(2); }

  var api = { AS_OF: AS_OF, CITIES: CITIES, calc: calc, eur: eur, periodOn: periodOn, dayOf: dayOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      var $ = function (i) { return document.getElementById(i); };
      var city = $("city"), nights = $("nights"), guests = $("guests"), rooms = $("rooms"), price = $("price"), half = $("half"), band = $("band"), period = $("period"), out = $("result");
      var order = Object.keys(CITIES);
      city.innerHTML = order.map(function (k) { return '<option value="' + k + '">' + CITIES[k].name + "</option>"; }).join("");

      function show(el, on) { el.closest("label").hidden = !on; }
      function sync() {
        var c = CITIES[city.value];
        show(band, !!c.bands); show(period, !!c.periods); show(rooms, c.kind === "room"); show(guests, c.kind === "person");
        show(half, !!c.halfLabel);
        show(price, c.kind === "pct" || (c.bands || []).some(function (b) { return b.pctBp; }));
        if (c.bands) band.innerHTML = c.bands.map(function (b) { return '<option value="' + b.id + '">' + b.label + "</option>"; }).join("");
        if (c.periods) { period.innerHTML = c.periods.map(function (b) { return '<option value="' + b.id + '">' + b.label + "</option>"; }).join(""); period.value = periodOn(city.value, dayOf(new Date())); }
        guests.closest("label").firstChild.nodeValue = (c.guestsLabel || "Guests") + " ";
        price.closest("label").firstChild.nodeValue = (c.priceLabel || "Price per night (EUR)") + " ";
        update();
      }
      function shareLine(t) { var b = $("share"); if (b && b.setAttribute) b.setAttribute("data-share-line", t); }
      function update() {
        var c = CITIES[city.value];
        out.innerHTML = "";
        shareLine(""); // no stale line after a bad entry
        if (window.NSResultQR) NSResultQR(null);
        var p = document.createElement("p");
        try {
          var needPrice = c.kind === "pct" || (c.bands && c.bands.some(function (b) { return b.id === band.value && b.pctBp; }));
          var r = calc(city.value, { nights: +nights.value, guests: +guests.value, half: +half.value, rooms: +rooms.value, band: band.value, period: period.value, priceCents: needPrice ? Math.round(parseFloat(price.value) * 100) : 0 });
          p.className = "ok";
          p.textContent = "Total tourist tax: " + eur(r.totalCents, c.currency) + ". Per night: " + eur(r.perNightCents, c.currency) + " (total divided by the " + (+nights.value) + " nights entered).";
          out.appendChild(p);
          shareLine("Tourist tax in " + c.name + ": " + eur(r.totalCents, c.currency) + " (" + r.detail + ")");
          var d = document.createElement("p"); d.className = "meta"; d.textContent = r.detail + ". Rates as of " + ((c.periods && c.periods.filter(function (x) { return x.id === period.value; })[0] || {}).asOf || c.asOf || AS_OF) + "."; out.appendChild(d);
          if (chose) {
            var a = document.createElement("a");
            a.className = "btn"; a.href = "/go/app/result/tourist-tax"; a.rel = "nofollow";
            a.textContent = "See what to do in " + c.name + " in NomadSwipe";
            out.appendChild(a);
          }
          if (window.NSResultQR) NSResultQR(window.FormURL ? FormURL.url(Object.assign({ city: city }, rest)) : location.href);
        } catch (e) { p.className = "err"; p.textContent = e.message; p.setAttribute("data-no-result", ""); out.appendChild(p); }
        window.NSDest && NSDest.apply(chose ? city.value : ""); // ?d= on the store links
      }
      [nights, guests, half, rooms, price, band, period].forEach(function (el) { el.addEventListener("input", update); });
      var chose = false; // the first city in the list is not a pick
      city.addEventListener("change", function () { chose = true; city.unpicked = false; sync(); });
      var F = window.FormURL, rest = { nights: nights, guests: guests, half: half, rooms: rooms, price: price, band: band, period: period };
      if (F) chose = F.restore({ city: city });
      city.unpicked = !chose; // keeps the default city out of the address, so a reload or the QR does not count it as picked
      sync(); // builds this city's lodging and period options
      if (F) { if (F.restore(rest)) update(); F.keep(Object.assign({ city: city }, rest)); }
    });
  }
})();
