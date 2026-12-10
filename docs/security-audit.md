# Security audit: Weight Tracker (self-hosted)

Date: 2026-12-10
Scope: application source (`src/`), auth config, S3/Garage integration, Docker/compose files, env handling, CI, docs.
Threat model: a self-hosted install on a home LAN, Tailscale, or sometimes behind a reverse proxy on the internet. Stored data is health data (weights, goals, progress photos), which is sensitive.

Line numbers refer to the repository state at the time of the audit. If a line has moved, search for the quoted code.

## Summary

| ID | Severity | Title |
|----|----------|-------|
| F-01 | High | Rate limits can be bypassed by spoofing `X-Forwarded-For` when the app is not behind a proxy |
| F-02 | High | Password-reset and verification links (account-takeover tokens) are written to the logs, and the Unraid example enables this |
| F-03 | Medium | Open registration with no way to disable it |
| F-04 | Medium | Photo quota can be bypassed (only confirmed uploads count) |
| F-05 | Medium | Photo content can be swapped after validation (TOCTOU) |
| F-06 | Medium | Plain HTTP by design: session cookies and presigned URLs travel in clear text |
| F-07 | Medium | `deleteAccount` allows unlimited password guessing (no rate limit) |
| F-08 | Low | Default-credential check is a weak exact-match list; `BETTER_AUTH_SECRET` is not checked |
| F-09 | Low | Dev S3 key is committed and copied into `.env.example` |
| F-10 | Low | `trustedOrigins` is a single origin |
| F-11 | Low | Containers run with default privileges; the image ships dev dependencies; no HEALTHCHECK |
| F-12 | Low | Shell/JSON injection through `APP_URL` in the `garage-init` heredoc |
| F-13 | Low | CSP allows `script-src 'unsafe-inline'` |
| F-14 | Low | The app S3 key is the bucket owner key |
| F-15 | Low | Account enumeration on sign-up |
| F-16 | Info | Fail-open HaveIBeenPwned check and outbound call |
| F-17 | Info | Devtools are rendered in the root layout |
| F-18 | Info | Stale and misleading security documentation |
| F-19 | Info | `npm audit` and dependency notes |

What looks fine (no action needed): every server function calls `requireUser()` and scopes queries by `userId` (`src/features/*/server/*.repo.ts`). S3 keys are built server-side and checked with a strict regex (`src/lib/s3.ts:133-146`). Zod validates all inputs. Errors are sanitised (`src/lib/safe-errors.ts`). The CSV export guards formula injection (`src/lib/csv.ts:7-9`). `.env*` files are git-ignored and excluded from the Docker context. The Postgres port is not published in the Unraid compose file. `npm audit --omit=dev` reports 0 vulnerabilities.

---

## F-01 (High): Rate limit bypass through a spoofed `X-Forwarded-For`

**Where:** `src/lib/auth.ts:104-111` (`ipAddressHeaders: ["x-forwarded-for"]`). The limits themselves are at `src/lib/auth.ts:90-100`.

**Problem:** Better Auth takes the client IP from `X-Forwarded-For` and trusts it. The comment says the reverse proxy must overwrite the header. The default self-host stack (`docker-compose.unraid.yml:121-124`) publishes the app directly on `0.0.0.0:3000` with **no proxy**. Any client can then send a random `X-Forwarded-For: <random>` on each request and get a fresh rate-limit bucket. This defeats the sign-in limit (5/min), the sign-up limit (5/h), and the password-reset limit (3/h). Passwords can be brute-forced. Without a header at all, the IP may be unresolved and the limiter may skip the request.

**Fix:**
- Make the IP header configurable through an env var (for example `TRUSTED_PROXY_HEADER`, default none). With no proxy, do not trust any forwarded header. Use the socket address, or rate-limit by a coarse global key as well.
- Add a second limiter keyed on the target email (not only on the IP) for `/sign-in/email`, so spoofed IPs cannot brute-force one account.
- Document in `docs/unraid.md` that a reverse proxy that overwrites `X-Forwarded-For` is required if the app is exposed beyond a trusted LAN.
- Add a test that sends two requests with different `X-Forwarded-For` values and expects the limiter to still apply when no proxy is configured.

## F-02 (High): Reset and verification links are logged, and the example enables it

**Where:**
- `src/lib/email.ts:17-27` (prints the full message including the link when `EMAIL_DEBUG_LOG=true`, and always outside production).
- `.env.unraid.example:30-33` (`EMAIL_DEBUG_LOG=true` is the example default).
- `src/lib/auth.ts:68-76` and `src/lib/auth.ts:80-88` (the links are passed to `sendEmail`).

**Problem:** A reset link is a bearer credential. Anyone who can read the container log (Unraid users, log shippers, `docker logs`, backups of log files, a bug-report paste) can take over any account. Because the email is also printed, the log reveals which link belongs to which user. Note also that outside production, the same links are logged even without the flag.

**Fix:**
- Default `EMAIL_DEBUG_LOG` to `false` in `.env.unraid.example`. If it stays available, log only a hint (user email and "link generated") and not the token URL. Offer an alternative such as an admin CLI script (`npm run user:reset-link -- <email>`) that prints the link once to the terminal of the operator.
- Better: implement SMTP through env vars (`SMTP_URL`) so no secret needs to be logged.
- Strip the token query string from anything written to logs.

## F-03 (Medium): Open registration, no off switch

**Where:** `src/lib/auth.ts:62-77` (`emailAndPassword.enabled`, no `disableSignUp`), `src/routes/signup.tsx`, `docs/unraid.md:66-67`.

**Problem:** A self-hosted instance is usually for one person or a family. Anyone who can reach the port (LAN guest, anyone on the tailnet, anyone on the internet if exposed) can register, upload up to 200 photos / 500 MB each (`src/lib/s3.ts:18-21`), and fill the disk. With `REQUIRE_EMAIL_VERIFICATION=false` (the Unraid default) there is no gate at all.

**Fix:**
- Add `ALLOW_SIGNUP` (default `true` for first run, or better: allow sign-up only while the user table is empty). Pass `emailAndPassword.disableSignUp: !allowed`, and hide the sign-up route/link when disabled.
- Alternatively use an invite code env var (`SIGNUP_CODE`) checked in the `hooks.before` middleware (`src/lib/auth.ts:101-103`).
- Add a global storage/user cap env var.

## F-04 (Medium): Photo quota bypass

**Where:** `src/features/photos/server/photos.service.ts:40-52` and `src/features/photos/server/photos.repo.ts:61-74`.

**Problem:** `requestUploadForUser` checks the quota against rows in the `photo` table. A row exists only after `confirmUploadForUser`. A user can request many presigned URLs in a loop (each valid 300 s, 10 MB, `src/lib/s3.ts:205`) and upload to all of them without ever confirming. None of that counts against the quota. Orphans are removed only by a manually scheduled script (`scripts/cleanup-orphan-photos.ts`, 24 h grace). There is no rate limit on server functions at all (the Better Auth limiter covers only `/api/auth/*`).

**Fix:**
- Track pending uploads (a `PendingUpload` table with key, size, userId, createdAt), count them toward quota, and cap pending uploads per user (for example 5).
- Add a rate limit to the `requestPhotoUpload` server function (`src/features/photos/server/photos.ts:19-25`).
- Run the cleanup script automatically (a cron sidecar container in `docker-compose.unraid.yml`, or an in-process timer) instead of relying on the operator.

## F-05 (Medium): TOCTOU between confirm and use of the object

**Where:** `src/features/photos/server/photos.service.ts:62-111` (validation), `src/lib/s3.ts:193-207` (presigned PUT, 5 minute lifetime).

**Problem:** The type/size/magic-byte checks run once at confirm time. The presigned PUT URL stays valid for up to 5 minutes and can be reused to overwrite the object after the checks (the key is fixed and the same URL can be PUT again). The validated header (first 32 bytes) is also all that is checked: the rest of the file can be anything (for example polyglot content). The GET URL forces `ResponseContentType` (`src/lib/s3.ts:227-236`), which limits the impact. The impact is limited to the same user's own bucket data, but it breaks the "validated" guarantee.

**Fix:**
- Reduce `expiresIn` for the PUT to 60 s (`src/lib/s3.ts:205`).
- At confirm time, after validation, copy the object to a new server-only key (or delete the upload key and keep the copy) so the presigned URL can no longer overwrite it. Alternatively compare the `ETag` at confirm and on every GET.
- Optionally validate the full image by decoding it server-side (for example with `sharp`) and re-encode before storing. This also strips EXIF GPS data (see F-20 below).

## F-06 (Medium): Plain HTTP is a supported mode

**Where:** `src/env.ts:44-52, 129-137` (`ALLOW_INSECURE_HTTP`), `.env.unraid.example:28-29`, `vite.config.ts:41-43` (HSTS only in production, ignored over HTTP anyway), `docker-compose.unraid.yml:42` (Garage on `0.0.0.0:3900` over HTTP).

**Problem:** Over HTTP on LAN/Tailscale, the session cookie, passwords, weights and the presigned S3 URLs (capability tokens for photos) are visible to anyone on the same network. Better Auth sets the `Secure` flag only for HTTPS base URLs, so the session cookie also has no `Secure` flag in this mode. Tailscale encrypts traffic, but a plain LAN or Wi-Fi does not.

**Fix:**
- In `docs/unraid.md` and `.env.unraid.example`, recommend HTTPS (Tailscale `serve`/MagicDNS certificates, or a Caddy/Traefik sidecar) as the primary path and mark HTTP as "trusted network only".
- Print a prominent warning at startup in `src/env.ts` when `ALLOW_INSECURE_HTTP=true` and the host is not private/loopback/CGNAT (`100.64.0.0/10`).
- Provide a Caddy service example in `docker-compose.unraid.yml` that terminates TLS for both the app and the S3 endpoint.

## F-07 (Medium): `deleteAccount` is an unthrottled password oracle

**Where:** `src/features/settings/server/account.ts:11-29`.

**Problem:** `auth.api.verifyPassword` is called directly on the server, which bypasses the Better Auth HTTP rate limiter. With a stolen session cookie (or an unlocked browser) an attacker can try passwords without limit, and a correct guess deletes the account and all photos irreversibly. Combined with F-01 the same applies to normal login.

**Fix:**
- Add a per-user attempt counter (use the existing `rateLimit` table, key `delete-account:<userId>`, for example 5 per 15 min).
- Consider requiring the account to be older than a few minutes, or a typed confirmation string in addition to the password.

## F-08 (Low): Weak production credential checks

**Where:** `src/env.ts:88-97, 106-138`.

**Problem:** The check is an exact match against six strings. `S3_ACCESS_KEY=admin`, `S3_SECRET_KEY=password`, a `postgres:postgres` DB URL written as `postgres:postgres@db` (that one is caught), or a database user with an empty password are all accepted. `BETTER_AUTH_SECRET` only needs 32 characters (`src/env.ts:32-34`), so `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa` or the CI placeholder in `.github/workflows/ci.yml:32` passes. A weak secret lets an attacker forge sessions.

**Fix:** Reject secrets with low entropy (for example fewer than 10 distinct characters) and a denylist of known placeholders (`ci-test-secret…`, `change-me`, `your-secret`). Require `S3_SECRET_KEY` length of at least 24 in production. Also reject a `DATABASE_URL` with an empty password.

## F-09 (Low): Dev credentials committed and reused as defaults

**Where:** `docker-compose.yml:31-34, 56-57`, `.env.example:13-14`, `src/env.ts:92-93`.

**Problem:** The dev Garage key pair and the RPC secret are public in the repository. `.env.example` copies the key pair as the default `S3_ACCESS_KEY` / `S3_SECRET_KEY`, so a person who copies the example into a real install ends up with publicly known S3 credentials. The production guard (`src/env.ts:92-93`) catches the two exact values, but only when `NODE_ENV=production`. The dev compose file publishes only on `127.0.0.1`, which is good, but `GARAGE_ADMIN_TOKEN: "dev-admin-token"` is trivial.

**Fix:** Leave `S3_ACCESS_KEY` / `S3_SECRET_KEY` empty in `.env.example` with a generator comment (as `.env.unraid.example` does). Keep the dev values only in `docker-compose.yml`. Also fix the `//` comment at `.env.example:18`, which is not valid dotenv comment syntax (`#`).

## F-10 (Low): Single trusted origin

**Where:** `src/lib/auth.ts:61`.

**Problem:** `trustedOrigins` contains only `BETTER_AUTH_URL`. This is safe, but it makes users reach for workarounds (disabling checks) when they open the app through another hostname or IP (LAN IP versus MagicDNS name). Do not "fix" this by adding `*`.

**Fix:** Add an optional `TRUSTED_ORIGINS` env var (comma separated, each validated as an URL, no wildcards) and document it.

## F-11 (Low): Container hardening

**Where:** `Dockerfile:31-44`, `docker-compose.unraid.yml:89-124`, `docker/entrypoint.sh:4-7`.

**Problems:**
- The runtime image copies the whole `node_modules` (dev dependencies, compilers, Playwright and so on) at `Dockerfile:35`, to run `prisma migrate deploy`. This increases the attack surface and the image size.
- There is no `HEALTHCHECK`, no `read_only`, no `cap_drop: [ALL]`, no `security_opt: [no-new-privileges:true]`, and no resource limits in compose.
- Migrations run on every start with the same DB credentials as the app (`docker/entrypoint.sh:4-7`), so the runtime role must be the schema owner.
- Base images are tagged (`node:24-bookworm-slim`, `postgres:17-alpine`) but not pinned by digest, while Garage and aws-cli are pinned. Mixed practice.

**Fix:** Use a separate `migrate` one-shot service (or a pruned image with only the Prisma CLI), run the app with a limited DB role, and add `read_only: true` + a `tmpfs: /tmp`, `cap_drop`, `no-new-privileges`, and a `/healthz` route with a `HEALTHCHECK`. Pin base images by digest.

## F-12 (Low): Injection via `APP_URL` in the init container

**Where:** `docker-compose.unraid.yml:73-77`.

**Problem:** `APP_URL` is expanded into a shell heredoc and into JSON without escaping. A value containing `"` or `$(...)` can break the JSON or run commands in the init container (which holds the S3 root key). The source is the operator's own `.env`, so this is only exploitable through a compromised or careless config, hence Low.

**Fix:** Validate `APP_URL` (scheme, host, port only) in the script before use, or generate the file with `printf '%s'` and a quoted heredoc (`<<'EOF'`) and pass the value through `jq`.

## F-13 (Low): CSP allows inline scripts

**Where:** `vite.config.ts:26` (`script-src 'self' 'unsafe-inline'`), inline theme script at `src/routes/__root.tsx:26, 85-87`.

**Problem:** `'unsafe-inline'` removes most of CSP's XSS protection. Today there is no known XSS sink (React escapes; the only `dangerouslySetInnerHTML` uses are constants, `src/routes/__root.tsx:87`, and static chart config, `src/components/ui/chart.tsx:93`), so this is defence in depth only.

**Fix:** Serve the theme bootstrap with a per-request nonce (TanStack Start supports `ssr.nonce`) or a SHA-256 hash in the CSP, then drop `'unsafe-inline'` for scripts. Add `Cross-Origin-Resource-Policy: same-origin` and `Cross-Origin-Embedder-Policy` only if it does not break S3 images.

## F-14 (Low): The app uses the bucket owner key

**Where:** `docker-compose.unraid.yml:36-37` (the default key is also the app key), `src/lib/s3.ts:33-41`.

**Problem:** `--default-bucket` creates one key with owner rights, which the app (and `garage-init`) use. If the app is compromised, the attacker can change CORS, delete the bucket policy, or read everything. This is acceptable for a single-bucket self-host install but worth hardening.

**Fix:** After init, create a second Garage key with read/write only (no owner) for the app, and keep the owner key only for `garage-init`. Document the `garage key` / `garage bucket allow` commands.

## F-15 (Low): Account enumeration

**Where:** `src/lib/auth.ts:62-67` (sign-up with an existing email returns a distinct error when verification is disabled), `src/features/auth/components/SignupForm.tsx`.

**Problem:** An attacker can learn which emails have an account. For a private install this is minor. The password-reset flow itself should return a generic response (Better Auth does this by default; keep it that way when customising).

**Fix:** Optional. When `REQUIRE_EMAIL_VERIFICATION=true` Better Auth already hides existence. Otherwise accept the risk and document it.

## F-16 (Info): HaveIBeenPwned check

**Where:** `src/lib/auth.ts:22-47`.

**Problem:** The check is fail-open (good for offline LANs) and sends a 5-character hash prefix to an external service from a self-hosted box (a privacy trade-off many self-hosters do not expect). Also only `/sign-up/email`, `/change-password` and `/reset-password` are covered. The path is matched by the exact string `ctx.path`, so verify after a Better Auth upgrade that these paths are still named the same; add a test that covers it.

**Fix:** Add an env flag `DISABLE_PWNED_CHECK`, and mention the outbound request in the README.

## F-17 (Info): Devtools in the root layout

**Where:** `src/routes/__root.tsx:107-118`, imports at lines 1, 10, 19.

**Problem:** `TanStackDevtools`, the router devtools panel and the query devtools are rendered unconditionally. The TanStack Vite plugin (`devtools()` in `vite.config.ts:49`) normally strips them in production builds, and none of the built assets in `.output/public` referenced them when checked. Verify this after dependency updates, because devtools expose query cache contents (weights, photo URLs).

**Fix:** Guard explicitly: `{import.meta.env.DEV ? <TanStackDevtools ... /> : null}`.

## F-18 (Info): Stale and misleading documentation

- `docs/security-review.md:16-20` says the bucket check uses `mc anonymous get` and a MinIO init container. The addendum fixes some of it, but the "Checks" list is still MinIO-based.
- `docs/deployment.md:70-71` says "There is no `Dockerfile` in the repository yet." A `Dockerfile` exists.
- `docs/deployment.md:110-111` says "six failed sign-ins" while the limit is 5 per minute (`src/lib/auth.ts:96`).
- `docs/deployment.md:16-18` says verification and reset are "blocked" without an email provider. Self-hosters bypass this with `EMAIL_DEBUG_LOG` (F-02), so the doc should state the real risk.
- `security-plan.md` and `garage-migration-plan.md` in the repository root are planning documents. They contain no secrets, but they mention dev key placeholders. Consider moving them to `docs/` or deleting them.

## F-19 (Info): Dependencies

- `npm audit --omit=dev` reports 0 known vulnerabilities. CI runs it with `--audit-level=high` (`.github/workflows/ci.yml:46-47`). Good.
- `nitro` is pinned to a beta version (`package.json`: `3.0.260610-beta`) and runs the production server. Re-check for security releases before each deployment, as already noted in `docs/security-review.md`.
- `better-auth` uses a caret range (`^1.5.3`). Auth is the most sensitive dependency; consider pinning an exact version and reviewing release notes on updates. Dependabot is already configured (`.github/dependabot.yml`).
- Base images in the Dockerfile are not scanned in CI. Consider adding Trivy/Grype for the built image.

## F-20 (Info / privacy): Photo metadata

**Where:** `src/lib/image.ts:11-50`, `src/features/photos/upload-photo.ts`.

**Problem:** Photos are only re-encoded when they are larger than 1600 px (`src/lib/image.ts:19-22` returns the original file when `scale === 1`). Small photos, and HEIC files (the browser cannot decode them), keep their EXIF data including GPS location. Those photos are body-progress photos, so location data in them is sensitive. Photos are only visible to their owner, so this matters only for data export or a breach.

**Fix:** Always re-encode through the canvas (even at `scale === 1`) to strip metadata. For HEIC, strip metadata server-side or warn the user.

---

## Suggested fix order for the junior developer

1. F-01 (rate-limit bypass) and F-02 (token logging). These are the realistic account-takeover paths.
2. F-03 (disable sign-up), F-07 (account deletion throttle), F-04 (upload quota).
3. F-06 (HTTPS guidance), F-05 (upload overwrite), F-08 / F-09 (credentials).
4. Remaining Low and Info items, and the documentation clean-up (F-18).

For every fix, add a test next to the existing ones (for example `src/lib/auth.test.ts`, `src/features/photos/server/photos.service.test.ts`) and run `npm run check`, `npx tsc --noEmit`, and `npm test` before opening a PR.
