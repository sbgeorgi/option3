# site-1212 merge manifest

Base: main 91f8827. Each branch merged with `--no-ff` in order listed. Files = files changed vs main at the branch tip.

Wave 1 = edits existing pages or adds noindex pages only. Wave 2 = adds new indexable pages (or a new indexable URL).

| branch | sha | files | wave | what |
|---|---|---|---|---|
| brain/android-for-ios-apps | 079bebd | 2 | 2 | Plotline for Android page (new indexable alternatives page) |
| brain/creator-codes | 70a60d9 | 6 | 2 | creators.html request page (indexable), thanks page noindex |
| brain/ios-city-handoff | edbfcac | 2 | 1 | iPhone Get-the-app tap carries city slug in cta.js |
| brain/llms-full | d69497f | 2 | 2 | new llms-full.txt (new indexable URL), linked from llms.txt |
| brain/planner-chooser | c7ba86b | 2 | 2 | which-trip-planner-fits-you chooser (new indexable page) |
| brain/schengen-embed | 01959a7 | 4 | 1 | embed/schengen.html (noindex) plus frame-ancestors header and calculator edits |
| brain/schengen-share | 8c81b1c | 4 | 1 | share result card on schengen-calculator, static og png |
| brain/stats-changelog | 0677ee4 | 1 | 1 | statistics page changelog entry |
| brain/stats-refresh | 5e00c1e | 1 | 1 | no new commits: already contained in stats-changelog (merge was a no-op) |
| brain/tools-jsonld | 4711ab6 | 1 | 1 | itinerary-template operatingSystem Any in JSON-LD |
| brain/trip-data-note | 6ee2307 | 1 | 1 | statistics page trip data note |
| brain/visa-tracker | 936520e | 4 | 2 | digital-nomad-visas data page and CSV (new indexable page) |
| brain/wanderlog-export | ceae41f | 7 | 2 | wanderlog-export-to-google-maps page (new indexable page) |
| site/add-place | 656f31b | 10 | 1 | add-place request form on city guides, thanks-add-place.html (noindex); 4 pages re-run through conversion_fix to pass the template check |

Skipped (merge conflict, not merged): brain/play-tap-inapp (static/ns/cta.js, after earlier merges), brain/weekend-finder (_redirects, sitemap.xml, after earlier merges), brain/city-md (llms.txt, vs main), brain/mkt-carnaval-2027 (sitemap.xml, vs main), brain/takeout-import (16 files vs main, incl. _redirects, sitemap.xml, static/ns/cta.js).
