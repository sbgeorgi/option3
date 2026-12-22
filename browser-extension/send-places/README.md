# Send places to NomadSwipe (WebExtension, MV3, Firefox + Edge)

Select place names on any page and choose "Send places to NomadSwipe map" (right-click), or click the toolbar icon. With a selection, the selection is sent; with none, the names of schema.org Place / TouristAttraction (and Museum, Park, Beach, Castle, ...) entries in the page's JSON-LD are sent. A new tab opens `https://nomadswipe.com/itinerary-to-map.html#text=<places>`, which geocodes them and shows the map with KML and CSV downloads.

- Permissions: `contextMenus`, `activeTab`, `scripting`. No host permissions, no content scripts: the page is read only when the user clicks.
- The text travels in the URL hash, which browsers never send to a server. At most 4000 characters, the page uses up to 40 lines.
- No accounts, no storage, no analytics, no remote code.

## Depends on a site change

The `#text=` prefill is in the site repo `C:/HELLOWORLD/NS_LandingPage_Codex`, branch `brain/addon-Bb1fcb3` (worktree `C:/HELLOWORLD/NS-site-wt-addon-Bb1fcb3`, `static/itinerary-map.js`). Ship it before listing the extension; without it the page opens empty and the user has to paste.

## Build / check

```
node test-places.js                                        # stubbed-DOM test of the extraction
npx web-ext lint --source-dir . --ignore-files test-places.js README.md LISTING.md
npx web-ext build --overwrite-dest --ignore-files test-places.js README.md LISTING.md
```

Output: `web-ext-artifacts/send_places_to_nomadswipe-1.0.0.zip`. The only lint warning is `BACKGROUND_SERVICE_WORKER_IGNORED`: `background.service_worker` is for Edge/Chrome, Firefox uses `background.scripts`.

Listing copy and submission steps: `LISTING.md`.
