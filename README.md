# Weight Tracker

A private weight-tracking app built with TanStack Start, Prisma, Better Auth, and
an S3-compatible photo store. Track weight in kg or lb, set a goal, follow a
trend chart, and keep progress photos next to your entries.

**[Try the live demo](https://nimmio.github.io/tanstack-weight-tracker/)** with
sample data. It runs entirely in your browser.

[![The dashboard on a phone and on a desktop](src/demo/preview.png)](https://nimmio.github.io/tanstack-weight-tracker/)

## Stack

- TanStack Start, Router, Query, Form, and Table
- React 19, Tailwind CSS 4, shadcn/ui, Recharts
- Prisma 7 with PostgreSQL
- Better Auth (email + password)
- S3-compatible storage (Garage) with presigned uploads and downloads
- Vitest + React Testing Library, Playwright
- Paraglide i18n (English and German)
- Biome

## Requirements

- Node.js 24+ and npm
- Docker with Compose
- A Chromium browser for Playwright (`npx playwright install chromium`)

## Setup

```bash
npm install
cp .env.example .env.local
# Fill BETTER_AUTH_SECRET: npx -y @better-auth/cli secret
npm run infra:up
npm run db:migrate
npm run dev
```

The app runs at http://localhost:3000. `infra:up` starts PostgreSQL on port
`5433`, Garage (S3-compatible storage) on port `3900` (admin API and web UI on
`3903`), creates the private `weight-tracker-photos` bucket, applies its CORS
rules, and creates the test database. Stop everything with `npm run infra:down`.

The Garage web UI is at http://localhost:3903. Log in with the
`GARAGE_ADMIN_TOKEN` from `docker-compose.yml` (`dev-admin-token` by default).

The Compose file is for development only. It uses default credentials and binds
every port to `127.0.0.1`, so the services are not reachable from other machines.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string for the app and Prisma. |
| `TEST_DATABASE_URL` | Separate database used by integration tests. |
| `BETTER_AUTH_URL` | Public app URL, for example `http://localhost:3000`. |
| `BETTER_AUTH_SECRET` | Session signing secret. |
| `S3_ENDPOINT` | Browser-facing S3 endpoint (`http://localhost:3900` for Garage). Presigned URLs target this host and the image CSP is built from it. |
| `S3_INTERNAL_ENDPOINT` | Optional endpoint for server-side S3 commands. Defaults to `S3_ENDPOINT`; set it in Kubernetes to the in-cluster Garage URL. |
| `S3_REGION` | Bucket region (`garage` for the bundled Garage config). |
| `S3_BUCKET` | Private photo bucket. |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | Upload credentials. |
| `S3_FORCE_PATH_STYLE` | `true` for Garage and MinIO, `false` for AWS S3. |
| `ALLOW_SIGNUP` | Set `false` to close registration after creating accounts. |
| `TRUSTED_PROXY_HEADER` | Header a trusted reverse proxy overwrites; unset otherwise. |
| `TRUSTED_ORIGINS` | Extra allowed browser origins, comma separated. |
| `DISABLE_PWNED_CHECK` | Skip the outbound HaveIBeenPwned check. |
| `EMAIL_ENABLED` | Master switch for outbound email; default `false`. |
| `EMAIL_DEBUG_LOG` | Log redacted delivery hints; token URLs are never logged. |
| `SMTP_URL` | SMTP connection URL for outbound mail; required when email is enabled. |
| `EMAIL_FROM` | Sender address for outbound mail; required when `SMTP_URL` is set. |
| `CRON_SECRET` | Shared secret for the reminder worker endpoint (`x-cron-secret`). |
| `REQUIRE_EMAIL_VERIFICATION` | Require email verification before sign-in when email is enabled (default `true`). |

Validation lives in `src/env.ts`, so missing or malformed values fail fast.
Production also rejects low-entropy secrets, short S3 secrets, and empty
database passwords.

## Email delivery

Outbound email is optional and disabled by default (`EMAIL_ENABLED=false`).
Set `EMAIL_ENABLED=true` together with `SMTP_URL` and `EMAIL_FROM` to enable
password-reset, verification, change-email, reminder, and weekly-summary emails:

```bash
EMAIL_ENABLED=true
# STARTTLS on port 587
SMTP_URL="smtp://user:password@smtp.example.com:587"
# Implicit TLS on port 465
# SMTP_URL="smtps://user:password@smtp.example.com:465"
EMAIL_FROM="Weight Tracker <noreply@example.com>"
```

With these values set, the forgot-password screen offers to send a reset link
and the link arrives by email. With email disabled, sign-up signs in immediately
without verification, and email-dependent screens explain that email is off.
`REQUIRE_EMAIL_VERIFICATION` only applies while `EMAIL_ENABLED=true`. A send
failure does not change the forgot-password response, so it does not reveal
whether an account exists. Reset and verification links are bearer credentials
and are never written to the application log; `EMAIL_DEBUG_LOG=true` only logs a
redacted delivery hint.

Configure SPF and DKIM for the sending domain at your mail provider so reset
messages do not land in spam. On the bundled Unraid compose stack, pass
`SMTP_URL` and `EMAIL_FROM` through `.env` (see `.env.unraid.example`).

## Reminders

Users can opt into daily email reminders on the Settings page: choose a time
and weekdays in their own timezone. Reminders are email-only today and are
skipped when the user has already logged a weight for their local day or when a
reminder was already sent that day. Every reminder includes a signed
unsubscribe link. If email is not configured, the Settings card explains that
nothing will be sent until SMTP is set up.

The worker runs on demand from a protected endpoint. Set `CRON_SECRET` (for
example `openssl rand -base64 32`) and call the endpoint every 5 minutes from
cron, a systemd timer, or a scheduler. Leave `CRON_SECRET` unset to disable it.

```bash
curl -fsS -X POST \
  -H "x-cron-secret: $CRON_SECRET" \
  https://tracker.example.com/api/cron/reminders
```

Example crontab entry:

```cron
*/5 * * * * curl -fsS -X POST -H "x-cron-secret: $CRON_SECRET" https://tracker.example.com/api/cron/reminders >/dev/null
```

The endpoint returns JSON counts `{ "sent", "skipped", "failed" }` plus
`weeklySummaries` counts for the weekly summary emails sent to opted-in users on
their local Monday. Sends are claimed atomically before delivery so overlapping
scheduler runs cannot send twice; a failed send releases the claim for the next
run. Weekly summary emails are off by default and include their own signed
unsubscribe link.

## Full data export

Settings → Export data → Download all my data downloads a ZIP archive with
`weight-tracker.json` (account profile, settings, goal, weights, reminder
settings, and photo metadata), `weights.csv`, and the user's progress photos.
The archive is streamed from `GET /api/export`, fetching photos from S3 one at a
time, with a 500 MB size cap and a rate limit of one export per hour in
production.

Settings → Restore a backup reads that ZIP in the browser and sends only the
validated weights, goals, measurements, and settings to the server. Only missing
records are added: days with an entry and the current goal stay as they are.
Missing photos are then uploaded one by one through the normal upload flow; the
same backup can be restored again to continue after an interruption. Reminders,
the weekly email, and the language are not restored.

## Installable PWA and offline behavior

The app ships a web manifest (`public/manifest.webmanifest` with an SVG icon,
192/512 px PNG icons, and a maskable icon), an offline fallback page
(`public/offline.html`), and two `theme-color` metas for light and dark system
themes. The service worker (`public/sw.js`) is registered in production builds
only.

- **Install:** on Android/Chrome use the browser's Install app action; on iOS
  use Share → Add to Home Screen. Installation requires HTTPS (or localhost).
- **Cache rules:** only content-hashed build assets under `/assets/*` and the
  icons are cached cache-first. `/manifest.webmanifest` and `/offline.html` are
  network-first with a cached fallback. Navigations are network-first and are
  never stored in the cache, so signed-in and signed-out users cannot see each
  other's pages; when a navigation fails offline, the service worker returns
  `/offline.html`. `/sw.js`, `/api/*`, `/_serverFn/*`, signed photo URLs
  (`X-Amz-*`), and `/users/` photo paths are never cached.
- **Deploying an update:** no manual `CACHE_NAME` bump is needed. Hashed asset
  URLs change with each build, and the worker always calls `skipWaiting()` and
  `clients.claim()` and deletes old cache buckets on `activate`.
- **Rollback:** ship a `public/sw.js` that calls
  `self.registration.unregister()` (and clears caches), then deploy.
- **Non-goal:** offline data access, offline editing, and background sync are
  not supported. Without a connection the app shows only the offline fallback
  page; all data requires the server.

## Demo

`npm run build:demo` builds the app as static files into `dist-demo/`. They run
in any folder of any static host, without a server, database, or storage. The
visitor gets a sample person with generated data; changes stay in
`sessionStorage` of the browser tab, and uploaded photos only until the next
reload.

`vite.demo.config.ts` uses the normal routes and components. A file in
`src/demo/overrides/` replaces the file with the same path in `src/`, mainly the
server functions. The overrides are typed against the originals, and a unit test
fails when a server function has no counterpart. The build stops when server code
would end up in the demo. Page addresses are behind a `#`, and the language comes
from the browser instead of the address. There is no service worker.

To publish it on GitHub Pages, set the Pages source to "GitHub Actions" and the
repository variable `DEMO_PAGES` to `true`. `.github/workflows/demo.yml` then
deploys every push to `main`. Link previews need a full address for their image;
it is set as `demoUrl` in `vite.demo.config.ts`.

## Admin recovery

This is the fallback when no outbound email provider is configured, or when a
user cannot receive email. Password-reset links are bearer credentials and are
never written to the log.

To recover an account, an administrator can generate a one-time reset link on
the host:

1. Open a shell where the app's environment variables are available (for a
   container deployment, use `docker compose exec app sh` or the equivalent for
   your setup).
2. Run:

   ```bash
   npm run user:reset-link -- user@example.com
   ```

3. Copy the printed `/reset-password?token=...` URL. It is valid for 60 minutes
   and can be used once.
4. Send the link to the account owner over a trusted channel. Ask them to open
   it, choose a new password, and then sign in.
5. Do not paste the link into logs, chat history, or issue trackers; anyone with
   the link can reset that account's password until it expires.

## Scripts

```bash
npm run dev             # Vite dev server
npm run build           # production build
npm run dev:demo        # demo without a server on port 3100
npm run build:demo      # demo as static files in dist-demo/
npm run test:demo       # smoke test of the built demo
npm run check           # Biome lint + format check
npm test                # unit, component, and integration tests
npm run test:watch      # Vitest watch mode
npm run test:e2e        # Playwright suite (starts the dev server)
npm run db:generate     # regenerate the Prisma client
npm run db:migrate      # create/apply a development migration
npm run db:studio       # Prisma Studio
npm run infra:up        # Docker services and one-shot bucket setup
npm run infra:down      # stop Docker services
npm run photos:cleanup  # delete unconfirmed S3 objects older than 24 hours
npm run photos:backfill-thumbs  # create thumbnails for photos without one
```

Integration tests push the Prisma schema to `TEST_DATABASE_URL` before running
and reset tables between tests.

The S3 unit tests mock the SDK. To run the opt-in integration test against a real
S3-compatible endpoint (for example the development Garage stack):

```bash
S3_INTEGRATION=true npm test -- src/lib/s3.integration.test.ts
```

It creates objects under a throwaway `users/s3-integration-*` prefix and deletes
them afterwards.

`npm run photos:cleanup` removes objects under `users/` that are older than 24
hours and are not referenced by a `photo` row as original or thumbnail, covering
uploads that were started but never confirmed. In production, run it from cron
(for example nightly):
`ORPHAN_PHOTO_MAX_AGE_HOURS=24 npm run photos:cleanup`.

### Photo uploads

The browser asks the server for a presigned PUT, uploads straight to S3, and
then asks the server to confirm. Each requested upload takes one of five slots
and counts towards the storage quota until it is confirmed or 15 minutes have
passed. When an upload fails or is cancelled before confirming, the browser sends
its key as `reuseKey` with the next request, and the server renews that slot
instead of using another one. After a page reload the key is forgotten and the
slot expires by itself.

Uploads have no total time limit. They stop after 30 seconds without progress, or
60 seconds after the last byte without an answer. Requesting and confirming stop
after 30 seconds.

On confirmation the server checks type and size, copies the object to a new key
that no upload URL can reach, and checks the size of the copy again.

### Photo thumbnails

When an upload is confirmed, the server renders a WebP thumbnail (at most
480x640, upright, without metadata) with `sharp` and stores it next to the
original as `users/{userId}/photos/{uuid}.thumb.webp`. This is best effort: if it
fails, the error is logged and the photo is shown with its original. This is the
expected result for HEIC files: according to the `sharp` documentation they need
a custom libvips build. Thumbnails do not count towards the storage quota and are not part of the data export.

Photos uploaded before this feature, or whose thumbnail failed, are handled by
`npm run photos:backfill-thumbs`. Run it once after deploying the
`photo_thumb_key` migration. It processes one photo at a time, skips photos that
already have a thumbnail, and can be stopped and started again at any time.
Photos that fail are logged and counted in the summary, and the exit code is 1
if there were any. Do not run it at the same time as `photos:cleanup`.

Deploy this version before the next scheduled `photos:cleanup`: older versions of
that script do not know thumbnails and delete them as orphans.

## Releases

The footer shows the app version from `package.json` (for example `v0.2.0`),
injected at build time, with a link to the matching GitHub release tag;
development and test runs without that constant show `dev`. Before a release,
bump `version` in `package.json`, then create and push the matching tag
`v<version>` so the tag and the version shown in the app agree.

## Architecture

```
src/
  features/
    auth/        login/signup forms and sign-out
    weights/     entry schemas, repo, server functions, queries, form, table
    goal/        goal schema, repo, server functions, form/dialog
    progress/    pure progress calculations and stats cards
    photos/      S3 upload flow, gallery, photo server functions
    chart/       chart series builder, trend chart, photo-day dialog
    settings/    unit preference schema, repo, server functions, queries
  lib/           units, dates, session, S3, image compression
  routes/        thin route composition, public auth routes, _authed layout
  test/          DB reset/user factory, global setup, jsdom setup
prisma/          schema and migrations
e2e/             Playwright tests
```

Feature flow: **schema → repo → server function → query hook → component →
route**. All database access lives in `server/*.repo.ts` files and takes the
authenticated `userId` as its first argument.

## Data model

- `User`, `Session`, `Account`, `Verification` — Better Auth tables (session and
  verification rows also carry an `expiresAt` index for cleanup).
- `UserSettings` — per-user `weightUnit` (`KG` or `LB`, default `KG`), optional
  height, weekly-summary preference, and which optional sections (BMI, streak,
  last week, body measurements) are shown.
- `WeightEntry` — `date` (`@db.Date`), `weightKg` (`Decimal(5,2)`), note, unique
  per user and date.
- `Goal` — goal phases per user (type, status, band and target weights,
  optional target date), with at most one active phase.
- `Photo` — private S3 key, optional thumbnail key, `takenOn` date, angle/note,
  optional link to a weight entry (indexed by `weightEntryId`).
- `Measurement` — waist/chest/hip/neck/body-fat readings, unique per user, date
  and type.
- `PendingUpload`, `ReminderSetting`, `RateLimit` — unfinished uploads,
  reminder preferences, and Better Auth rate-limit buckets.

The database always stores kilograms. Conversion happens only in
`src/lib/units.ts` at the UI edge.

## Security model

- Every server function starts with `requireUser()`; no function accepts a
  `userId` from the client.
- Every query is scoped by `userId`. Updates and deletes use `updateMany` /
  `deleteMany` with `{ id, userId }` and verify the affected count.
- S3 keys are built server-side as `users/{userId}/photos/{uuid}.{ext}`. The
  bucket is private. Uploads get a short-lived presigned PUT; downloads get a
  short-lived presigned GET only after a scoped database lookup. Delete checks
  ownership before removing the object.
- TanStack Query keys include the user ID, and the cache is cleared on sign-in
  and sign-out.
- Better Auth rate limits are stored in PostgreSQL. In production, sign-in is
  limited to 5 attempts per minute per IP and sign-up/password-reset to 5 and 3
  requests per hour. Development and e2e runs use higher limits.
- Integration tests create users A and B and verify that B cannot read, update,
  delete, or sign URLs for A's rows. Playwright repeats this with two browser
  contexts.

For a home NAS such as Unraid (LAN / Tailscale, Docker Compose), use
[docker-compose.unraid.yml](docker-compose.unraid.yml) with
[.env.unraid.example](.env.unraid.example). For a Tailscale-only Kubernetes
(k3s) deployment, including the split browser/server S3 endpoints, see
[docs/kubernetes.md](docs/kubernetes.md).

## Deployment notes

- Set all environment variables from `.env.example` in the host environment.
- Use a private S3 bucket, `S3_FORCE_PATH_STYLE=false` (except for
  Garage/MinIO), and CORS rules whose `AllowedOrigins` is the app origin and
  whose `ExposeHeaders` includes `ETag`. See the S3 CORS section of
  [docs/kubernetes.md](docs/kubernetes.md) for an example.
- Run `npm run db:migrate` (or `prisma migrate deploy`) before starting the app.
  The container entrypoint applies migrations automatically when
  `RUN_MIGRATIONS=true` (the default).
- Garage is used for local development and the self-hosted stack. Any
  S3-compatible service works; the S3 code uses the standard AWS SDK.
- Switching from another S3-compatible store such as MinIO is a configuration
  change (endpoint, region, credentials, CORS); there is no built-in data
  migration tool.
