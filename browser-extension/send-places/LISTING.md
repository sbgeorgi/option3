# Store listing: Send places to NomadSwipe

For Firefox Add-ons (AMO) and Microsoft Edge Add-ons (both free). Chrome Web Store excluded (paid).
Package: `web-ext-artifacts/send_places_to_nomadswipe-1.0.0.zip`. Ship the site's `#text=` prefill (branch `brain/addon-Bb1fcb3`) before submitting.

## Name
Send places to NomadSwipe

## Summary (AMO, max 250; 174 used)
Select place names on any page, or use the places a page declares, and see them on a map in one click. Free KML and CSV downloads for Google My Maps. No account, no tracking.

## Short description (Edge, max 132; 88 used)
Send selected place names to a map in one click, with KML and CSV downloads. No account.

## Description
Found a list of places in a blog post, a ChatGPT plan or a travel note? Select the place names, right-click and choose "Send places to NomadSwipe map". NomadSwipe opens in a new tab with your places already filled in, finds them on a map and gives you a KML file for Google My Maps and a CSV.

No selection? Click the toolbar icon and the extension uses the places the page itself declares (schema.org Place and TouristAttraction markup), which many travel sites include.

How it works
- Select place names (one per line works best), then right-click and pick "Send places to NomadSwipe map", or click the toolbar icon.
- A NomadSwipe tab opens and places up to 40 lines on a map.
- Download the KML or CSV, or open the places in the NomadSwipe app.

What it does not do
- No account, no sign-in, no analytics, no ads, no stored data.
- Reads nothing until you click. It never sends your browsing history or cookies.

Get the app: NomadSwipe is a free trip-planning app. Swipe places for a city, keep the ones you like and see your trip on one map. Get it on Google Play: https://play.google.com/store/apps/details?id=com.gchertkov.SwipeNomad&utm_source=addon&utm_medium=listing&utm_campaign=send-places&referrer=utm_source%3Daddon%26utm_medium%3Dlisting%26utm_campaign%3Dsend-places

## Privacy note
Send places to NomadSwipe collects no personal data, stores nothing and has no analytics, telemetry or remote code.

When you click, the extension reads the text you selected (or, with no selection, the names of schema.org places in the page's JSON-LD) and opens https://nomadswipe.com/itinerary-to-map.html in a new tab with that text in the address after "#". The part after "#" is never sent to a server; the page reads it in your browser and sends only the place names to the Open-Meteo geocoding service to find coordinates. That is the only information that leaves your browser, and only because you clicked. NomadSwipe's privacy policy: https://nomadswipe.com/privacypolicy.html

Permissions: `contextMenus` adds the right-click item; `activeTab` and `scripting` read the selection or page markup of the current tab only when you click the item or the icon. No host permissions.

## Category
Travel (AMO: "Travel"; Edge: "Productivity" if Travel is not offered)

## Support
Support: https://nomadswipe.com/support.html
Homepage: https://nomadswipe.com/itinerary-to-map.html

## Reviewer notes (AMO "Notes to reviewer")
No build step; the zip is the source (`npx web-ext build` from the folder). background.js is the whole extension. It opens only https://nomadswipe.com/itinerary-to-map.html. `background.service_worker` is for Edge/Chrome and ignored by Firefox (the one web-ext lint warning). data_collection_permissions declares websiteContent because selected text is passed to nomadswipe.com on the user's click.

## Submission steps
- AMO: https://addons.mozilla.org/developers/addon/submit/ (sign in with a Firefox Account), listed on AMO, upload the zip, paste the fields above.
- Edge: https://partner.microsoft.com/dashboard/microsoftedge/ (Microsoft account, free registration), upload the same zip.
