# push-reminder (B23c2f7)

Sender for the "Remind me Friday to open this on my phone" button (`static/push-remind.js`). Code only: nothing here is deployed.

## Go live (owner)

1. Make the VAPID pair: `npx web-push generate-vapid-keys --json` (publicKey, privateKey, both base64url). Keep the private key out of git.
2. In `workers/push-reminder/`: `npx wrangler kv namespace create SUBS`, then paste the id into `wrangler.toml`.
3. Secrets: `npx wrangler secret put VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` (e.g. `mailto:you@georgichertkov.com`).
4. `npx wrangler deploy` (registers the hourly Cron Trigger too). Note the `*.workers.dev` URL (or bind a route).
5. In `static/push-remind.js` set `VAPID_PUBLIC_KEY` (the public key) and `PUSH_ENDPOINT` (`https://<worker host>/subscribe`). Until then the button never shows.
6. Ship the site (the pages, `static/push-remind.js` and `sw.js` with the push handlers go out together).
7. Test on an Android Chrome phone: tap the button on a tool result, then fire the cron once from the Cloudflare dashboard (Triggers > Cron) on a Friday 18:xx in that phone's zone, or temporarily change `isFridayEvening`.
8. GA4: `push_optin_shown` and `push_subscribed` arrive through the existing gtag helper; mark them as events in GA4 if you want them as conversions.

## Behaviour

- `POST /subscribe` `{subscription, url, tz}`: accepts only Chrome's push host (`fcm.googleapis.com`), a nomadswipe.com `/go/play/` link or the NomadSwipe Play listing link, and a real IANA zone. Origin must be nomadswipe.com. Body max 4 KB. Stored 14 days, keyed by a hash of the endpoint (a second tap overwrites).
- Cron `0 * * * *`: for each subscription, if it is Friday 18:00 or later in its zone, send one encrypted push (at most 40 per run, the rest on the next hourly run), then delete it. A failed send is retried by later runs until the key expires; a 404/410 deletes it.
- Tests: `node --test tests/push-reminder-worker.test.mjs tests/push-remind.test.js`.
- `workers/` is inside the Netlify publish root, so the source is served as static files. It holds no secrets; add a `_redirects` 404 for `/workers/*` if that is unwanted.
