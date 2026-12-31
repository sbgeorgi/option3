#!/usr/bin/env python3
"""Rebuild the pt-BR and es-419 twins of data/long-weekends-2027.html from data/long-weekends-2027.csv.

Run after long_weekends_2027.py (it writes the CSV this reads; no network, stdlib only):
  python data/long_weekends_twins.py
  pt/data/feriados-prolongados-2027.html  (BR rows)      es/data/puentes-2027.html  (MX, CO, CL, PE, AR rows)
Numbers and dates come only from the CSV rows; this script adds the translated words around them.
"""
import csv, html, json, re
from datetime import date, timedelta
from urllib.parse import quote
import long_weekends_2027 as lw

ROOT = lw.DATA.parent
EN = "https://nomadswipe.com/data/long-weekends-2027.html"
PLAY = "https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad"
CSV_ICS = ('<a href="/data/long-weekends-2027.csv">CSV</a>', '<a href="/data/long-weekends-2027.ics">ICS</a>')
EN_LINK = '<a href="/data/long-weekends-2027.html" hreflang="en" lang="en">Long Weekends and Bridge Days 2027</a>'

LANG = {
    "pt": dict(
        home="/pt/", out="pt/data/feriados-prolongados-2027.html", html="pt-BR", hl="pt_BR", slug="feriados-2027", and_="e", to="a",
        codes=["BR"], names={"BR": "Brasil"},
        wd="seg ter qua qui sex sáb dom".split(), mon="jan fev mar abr mai jun jul ago set out nov dez".split(),
        title="Feriados prolongados e emendas 2027 no Brasil",
        h1="Feriados prolongados e emendas em 2027: Brasil", crumb="Feriados prolongados 2027",
        desc="Feriados nacionais de 2027 de segunda a sexta no Brasil, com o dia de folga a tirar nas emendas. Carnaval e Corpus Christi aparecem como ponto facultativo, não como feriado. CSV e ICS gratuitos, CC BY 4.0.",
        skip="Ir para o conteúdo", trail="Trilha de navegação", guides="Guias", app="Baixar o app", cookies="Cookies",
        support="Suporte", support_url="/pt/suporte.html", privacy="Privacidade", terms="Termos",
        twin=f"Versão em inglês, com 13 países: {EN_LINK}.",
        intro=("Todo feriado nacional de 2027 que cai de segunda a sexta no Brasil. Feriado na segunda ou na sexta dá um fim de semana de 3 dias sem usar folga. "
               f"Feriado na terça ou na quinta dá 4 dias seguidos se você tirar o dia do meio (a emenda). Baixe a tabela em {CSV_ICS[0]} "
               f"ou adicione ao calendário em {CSV_ICS[1]} (os dois arquivos estão em inglês e trazem todos os países)."),
        carn=('Carnaval não é feriado nacional: é ponto facultativo, e a folga em 8 e 9 de fevereiro depende do empregador ou do órgão público. '
              'Corpus Christi (27 de maio) também é ponto facultativo e só é feriado onde a lei do estado ou do município manda. As linhas de Carnaval e Corpus Christi contam esses dias como folga; confira o seu caso. Detalhes em <a href="/pt/carnaval-2027.html">Carnaval 2027</a>.'),
        th=["Data", "Feriado", "Tipo", "Dias seguidos", "Folga a tirar", "Período"],
        t_long="Feriado prolongado (sem tirar folga)", t_bridge="Emenda (1 dia de folga)", t_opt="Ponto facultativo",
        take="tire", glance="Resumo", nlong=("feriado prolongado", "feriados prolongados"), nbr=("emenda", "emendas"),
        dated="Atualizado em {today}. {n} feriados prolongados e emendas em {k} país.",
        method="Método e fonte",
        method_p=('Fonte: API de feriados <a href="https://date.nager.at/">Nager.Date</a>, consultada em {today}. Entram só os feriados nacionais; feriados de estados ou municípios ficam de fora. '
                  'Feriados em quarta, sábado ou domingo não aparecem. O período conta os fins de semana e outros feriados nacionais ao lado, e usa só feriados de 2027, então uma janela no início ou no fim do ano pode ser maior do que a mostrada. '
                  'As datas seguem a API; confira com o decreto oficial antes de comprar passagem.'),
        lic="Licença e reuso",
        lic_p='Uso livre sob <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>: cite "NomadSwipe" com um link para esta página. Dados dos feriados: Nager.Date.',
        corr="Correções",
        corr_p='Viu uma data errada? Escreva para <a href="mailto:support@nomadswipe.com?subject=Feriados%20prolongados%202027">support@nomadswipe.com</a> com a fonte oficial. Corrigimos os erros confirmados.',
        cta='Planeje as emendas no mapa: <a href="{play}" rel="nofollow">Baixar o NomadSwipe</a>.'),
    "es": dict(
        home="/", out="es/data/puentes-2027.html", html="es-419", hl="es_419", slug="puentes-2027", and_="y", to="al",
        codes=["MX", "CO", "CL", "PE", "AR"], names={"MX": "México", "CO": "Colombia", "CL": "Chile", "PE": "Perú", "AR": "Argentina"},
        wd="lun mar mié jue vie sáb dom".split(), mon="ene feb mar abr may jun jul ago sep oct nov dic".split(),
        title="Puentes 2027: México, Colombia, Chile, Perú y Argentina",
        h1="Puentes y fines de semana largos 2027: 5 países de Latinoamérica", crumb="Puentes 2027",
        desc="Feriados nacionales de 2027 de lunes a viernes en México, Colombia, Chile, Perú y Argentina, con el día a pedir en los puentes. CSV e ICS gratis, CC BY 4.0.",
        press=' <a href="/press.html#es">Prensa</a>',
        skip="Ir al contenido", trail="Ruta de navegación", guides="Guías", app="Descargar la app", cookies="Cookies",
        support="Soporte", support_url="/support.html", privacy="Privacidad", terms="Términos",
        twin=f"Versión en inglés, con 13 países: {EN_LINK}.",
        intro=("Todos los feriados nacionales de 2027 que caen de lunes a viernes en México, Colombia, Chile, Perú y Argentina. Un feriado en lunes o viernes da un fin de semana de 3 días sin pedir permiso. "
               f"Un feriado en martes o jueves da 4 días seguidos si pides el día del medio (el puente). Descarga las tablas en {CSV_ICS[0]} "
               f"o agrégalas a tu calendario en {CSV_ICS[1]} (los dos archivos están en inglés e incluyen todos los países)."),
        carn=('En Argentina el número de fines de semana largos puede cambiar: al 23 de diciembre de 2026 no se habían publicado los días no laborables con fines turísticos de 2027 (hasta tres), y el feriado del sábado 20 de noviembre todavía puede trasladarse '
              '(<a href="https://www.ambito.com/informacion-general/feriados-2027-argentina-calendario-completo-traslados-y-fines-semana-largos-n6358724" rel="noopener">Ámbito</a>). El Jueves Santo (25 de marzo) es allí día no laborable, no feriado, y no está en la tabla.'),
        th=["Fecha", "Feriado", "Tipo", "Días seguidos", "Días a pedir", "Periodo"],
        t_long="Fin de semana largo (sin pedir día)", t_bridge="Puente (1 día a pedir)", t_opt="",
        take="pide", glance="Resumen", nlong=("fin de semana largo", "fines de semana largos"), nbr=("puente", "puentes"),
        dated="Actualizado el {today}. {n} fines de semana largos y puentes en {k} países.",
        method="Método y fuente",
        method_p=('Fuente: API de feriados <a href="https://date.nager.at/">Nager.Date</a>, consultada el {today}. Solo entran los feriados nacionales; los feriados de algunas regiones o estados quedan fuera. '
                  'Los feriados en miércoles, sábado o domingo no aparecen. El periodo cuenta los fines de semana y otros feriados nacionales contiguos, y usa solo feriados de 2027, así que una ventana a inicios o fines de año puede ser más larga que la mostrada. '
                  'Las fechas siguen la API; algunos países mueven feriados al lunes por ley, así que confirma con la fuente oficial antes de comprar pasajes. En México, el Jueves y el Viernes Santo no están en la tabla porque la ley no los marca como descanso obligatorio, y el Día del Trabajo queda en sábado 1 de mayo.'),
        lic="Licencia y reuso",
        lic_p='Uso libre bajo <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>: cita "NomadSwipe" con un enlace a esta página. Datos de feriados: Nager.Date.</p>\n  <p>Para saber qué días pedir y sumar más días libres en España, México o Argentina: <a href="/pto-stretcher.html" lang="en">PTO stretcher</a> (en inglés).',
        corr="Correcciones",
        corr_p='¿Viste una fecha equivocada? Escribe a <a href="mailto:support@nomadswipe.com?subject=Puentes%202027">support@nomadswipe.com</a> con la fuente oficial. Corregimos los errores confirmados.',
        cta='Planea tus puentes en el mapa: <a href="{play}" rel="nofollow">Descarga NomadSwipe</a>.'),
}


def play_url(L, spot="inline"):
    # device-aware store route (B13b334): /go/app sends iPhone to the App Store, Android to Play
    return f"/go/app/{spot}/{L['out'].split('/')[0]}-{L['slug']}"


def build(key, rows_all, today, skin):
    L = LANG[key]
    e = html.escape
    fmt = lambda x: f"{L['wd'][x.weekday()]} {x.day} {L['mon'][x.month - 1]}"
    url = "https://nomadswipe.com/" + L["out"]
    glance, parts, n = [], [], 0
    for code in L["codes"]:
        rows = [r for r in rows_all if r["country_code"] == code]
        assert rows, code
        nl, nb = (len({(r["time_off_start"], r["time_off_end"]) for r in rows if (r["pto_days"] != "0") == pto}) for pto in (False, True))  # breaks, not rows
        n += nl + nb
        nm = L["names"][code]
        glance.append(f'<li><a href="#{code.lower()}">{nm}</a>: {nl} {L["nlong"][nl != 1]} {L["and_"]} {nb} {L["nbr"][nb != 1]}</li>')
        t = ['<div class="tablewrap"><table>', "<thead><tr>" + "".join(f'<th scope="col">{h}</th>' for h in L["th"]) + "</tr></thead>", "<tbody>"]
        for r in rows:
            day, s, en = (date.fromisoformat(r[k]) for k in ("holiday_date", "time_off_start", "time_off_end"))
            pto = int(r["pto_days"])
            win = f"{fmt(s)} {L['to']} {fmt(en)}"
            if pto:  # same rule as the EN generator: Tuesday bridges to Monday, Thursday to Friday
                win += f" ({L['take']} {fmt(day - timedelta(days=1) if day.weekday() == 1 else day + timedelta(days=1))})"
            typ = L["t_opt"] if "ponto facultativo" in r["local_name"] else L["t_bridge"] if pto else L["t_long"]
            name = e(r["local_name"])
            if key == "es" and day.month == 3 and name.endswith(" Santo"):
                name += ' (<a href="/es/semana-santa-2027.html">Semana Santa 2027</a>)'
            t.append(f'<tr><th scope="row"><time datetime="{day}">{fmt(day)}</time></th><td>{name}</td><td>{typ}</td>'
                     f'<td>{r["days_off"]}</td><td>{pto}</td><td>{win}</td></tr>')
        t += ["</tbody>", "</table></div>"]
        parts.append(f'<h2 id="{code.lower()}">{nm} ({code}) 2027</h2>\n' + "\n".join(t))
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "Dataset", "@id": url + "#dataset", "name": L["title"].split(" (")[0], "description": L["desc"], "url": url,
         "dateModified": today, "inLanguage": L["html"], "temporalCoverage": "2027-01-01/2027-12-31",
         "license": "https://creativecommons.org/licenses/by/4.0/", "isBasedOn": "https://date.nager.at/",
         "creator": {"@type": "Organization", "name": "NomadSwipe", "url": "https://nomadswipe.com/"},
         "distribution": [{"@type": "DataDownload", "encodingFormat": "text/csv", "contentUrl": lw.URL + ".csv"},
                          {"@type": "DataDownload", "encodingFormat": "text/calendar", "contentUrl": lw.URL + ".ics"}]},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "NomadSwipe", "item": "https://nomadswipe.com" + L["home"]},
            {"@type": "ListItem", "position": 2, "name": L["crumb"], "item": url}]}]}
    play = play_url(L)
    # every twin lists every twin (pt-BR, es-419): hreflang must be reciprocal
    twins = "\n".join(f'<link rel="alternate" hreflang="{T["html"]}" href="https://nomadswipe.com/{T["out"]}">' for T in LANG.values())
    carn = f"\n  <p>{L['carn']}</p>" if L["carn"] else ""
    page = f"""<!doctype html>
<html lang="{L['html']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(L['title'])} | NomadSwipe</title>
<meta name="description" content="{e(L['desc'])}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{url}">
<link rel="alternate" hreflang="x-default" href="{EN}">
<link rel="alternate" hreflang="en" href="{EN}">
{twins}
  <meta name="apple-itunes-app" content="app-id=6825559595, app-argument={url}">
<meta name="theme-color" content="#00456B">
<link rel="icon" type="image/png" sizes="192x192" href="/static/icon-192.png">
<meta property="og:type" content="article">
<meta property="og:site_name" content="NomadSwipe">
<meta property="og:locale" content="{L['hl']}">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{e(L['title'])}">
<meta property="og:description" content="{e(L['desc'])}">
<meta property="og:image" content="https://nomadswipe.com/static/og/og-{L['out'][:2]}.jpg">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">
{json.dumps(ld, ensure_ascii=False, indent=1)}
</script>
<script src="/static/consent.js"></script>
{skin}
</head>
<body class="ns-g6">
<a class="skip" href="#main">{L['skip']}</a>
<header class="top"><div class="wrap">
  <a class="brand" href="{L['home']}">NomadSwipe</a>
  <a class="all" href="/alternatives/">{L['guides']}</a>
  <a class="get" href="{play_url(L, 'top')}" rel="nofollow">{L['app']}</a>
</div></header>
<main id="main" class="wrap">
  <div class="ns-mast"><nav class="crumbs" aria-label="{L['trail']}"><a href="{L['home']}">NomadSwipe</a> &rsaquo; {L['crumb']}</nav>
  <h1>{L['h1']}</h1></div>
  <p>{L['intro']}</p>{carn}
  <p>{L['dated'].format(today=today, n=n, k=len(L['codes']))}</p>
  <h2>{L['glance']}</h2>
  <ul>
{chr(10).join(glance)}
  </ul>
{chr(10).join(parts)}
  <h2>{L['method']}</h2>
  <p>{L['method_p'].format(today=today)}</p>
  <h2>{L['lic']}</h2>
  <p>{L['lic_p']} {L['twin']}</p>
  <h2>{L['corr']}</h2>
  <p>{L['corr_p']}</p>
  <p>{L['cta'].format(play=play)}</p>
</main>

<footer><div class="wrap">
  <p class="ns-foot"><a href="{L['home']}">NomadSwipe</a> <a href="/alternatives/">{L['guides']}</a> <a href="{L['support_url']}">{L['support']}</a> <a href="/privacypolicy.html">{L['privacy']}</a> <a href="/terms.html">{L['terms']}</a>{L.get('press', '')} <a href="#" onclick="window.nsConsent&&nsConsent.open();return false">{L['cookies']}</a></p>
</div></footer>

<script defer src="/static/ns/cta.js" data-slug="{L['out'].split('/')[0]}-{L['slug']}"></script>
</body>
</html>
"""
    return page, n


def main():
    rows = list(csv.DictReader(lw.CSV.open(encoding="utf-8-sig", newline="")))
    today = re.search(r"Dated (\d{4}-\d\d-\d\d)\.", lw.PAGE.read_text(encoding="utf-8")).group(1)
    skin, _ = lw.blocks_from_existing()
    for key, L in LANG.items():
        page, n = build(key, rows, today, skin)
        out = ROOT / L["out"]
        out.parent.mkdir(exist_ok=True)
        out.write_text(page, encoding="utf-8", newline="\n")
        want = sum(1 for r in rows if r["country_code"] in L["codes"])
        assert page.count("<time datetime=") == want, (key, want)
        print(f"{L['out']}: {n} breaks in {want} rows")


if __name__ == "__main__":
    main()
