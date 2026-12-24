# push-reminder (B23c2f7)

Sender for the "Remind me Friday to open this on my phone" button (`static/push-remind.js`): `index.js` is the Supabase edge function `push-remind` in project `xthxuinnbudldwklxlyr`.
It replaces the Cloudflare Worker that was here and `nomadswipe-growth/workers/webpush-reminder`.

- `GET /key`: the VAPID public key (made on first call).
- `POST /subscribe` `{subscription, url, tz}`: nomadswipe.com origin, body at most 4 KB, known browser push hosts only, a `/go/play/` or Play listing link, a real zone. New reminders: 5 per caller per hour, 100 per hour in total, 500 waiting. One row per endpoint.
- `POST /unsubscribe` `{endpoint}`: deletes the row.
- `POST /send`: pg_cron only (`x-cron-secret`, compared inside the database). Sends each due row once and deletes it. 429/5xx is retried once, then kept for the next run; a timeout counts as sent.
- Due time is Friday 17:00 local; cron `7 */6 * * *` (about 122 runs a month) deletes rows 7 h past due, purges IP hashes, and calls the function only when a row is due. The push leaves between 17:00 and about 23:00.
- Table, cron job and SQL functions come from the `web_push_reminders` migration, kept outside this repo because the repo root is published.

## Caller IP

The per-caller cap reads `cf-connecting-ip` (fallback: last `x-forwarded-for` entry) and stores only SHA-256 of the service key plus the address; the cron job nulls it within 7 hours.
Cloudflare sets `cf-connecting-ip` itself and replaces what a caller sends, as long as every request passes through Cloudflare. No Supabase document found on 2026-12-24 states this for Edge Functions: **confirm on the deployed function** (send 6 sign-ups with a different forged `cf-connecting-ip` and `x-forwarded-for` each; the sixth must answer 429; then one sign-up from a second network must answer 204, else all visitors share one value and one cap). IPv6 callers are capped per /64. The Origin check does not stop scripts, and a caller with many addresses can still fill the global caps.

## Keys and deploy

Nobody handles a secret: the migration makes the cron secret in Vault, the function makes the VAPID pair in Vault.

1. Apply the migration.
2. Deploy `index.js` as `push-remind` with JWT verification off (`verify_jwt: false`): browsers call it without a key.
3. Put the key from `GET <function>/key` in `VAPID_PUBLIC_KEY` in `static/push-remind.js`. The button stays hidden until then.

Deleting `push_vapid` from Vault orphans every existing browser subscription; the next call makes a new pair, which must be baked into the site again.

Tests: `node --test tests/push-reminder-function.test.mjs tests/push-remind.test.js`.
