# push-reminder (B23c2f7)

Sender for the "Remind me Friday to open this on my phone" button (`static/push-remind.js`): `index.js` is the Supabase edge function `push-remind` in project `xthxuinnbudldwklxlyr`.
It replaces the Cloudflare Worker that was here and `nomadswipe-growth/workers/webpush-reminder`.

- `POST /subscribe` `{subscription, url, tz}`: nomadswipe.com origin, body at most 4 KB, known browser push hosts only, a `/go/play/` or Play listing link, a real zone. At most 100 new per hour and 2000 waiting. One row per endpoint.
- `POST /unsubscribe` `{endpoint}`: deletes the row.
- `POST /send`: pg_cron only (`x-cron-secret`). Sends each due row once and deletes it; rows more than 7 h past due are deleted unsent.
- Due time is Friday 17:00 local; cron `7 */6 * * 5,6` (UTC, about 35 runs a month, calls the function only when a row is due), so the push leaves between 17:00 and about 23:00.
- The table and the cron job come from a migration applied to the project (`web_push_reminders`), kept outside this repo because the repo root is published.

## Keys and deploy

1. `node workers/push-reminder/gen-vapid.mjs <file outside git>` (prints the public key).
2. Set the four values in that file as function secrets; store `PUSH_CRON_SECRET` in Vault as `push_cron_secret`.
3. Deploy with JWT verification off (`verify_jwt: false`): browsers call it without a key.
4. Put the public key in `VAPID_PUBLIC_KEY` in `static/push-remind.js`.

Tests: `node --test tests/push-reminder-function.test.mjs tests/push-remind.test.js`.
