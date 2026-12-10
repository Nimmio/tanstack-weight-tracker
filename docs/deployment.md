# Production deployment checklist

Target: the app runs in a Docker container on a VPS, behind nginx with TLS.
Tick each item before the first public deployment. Items marked **blocked** need
work or a decision outside this repository.

## Application configuration

- [x] `BETTER_AUTH_SECRET` is at least 32 characters. Production startup also
  rejects default S3/database credentials and non-HTTPS URLs (`src/env.ts`).
- [ ] Set `BETTER_AUTH_URL` to the exact public HTTPS origin.
- [ ] Set `S3_ENDPOINT` to the bucket's HTTPS origin and
  `S3_FORCE_PATH_STYLE=false` for AWS S3.
- [ ] Store secrets in a secrets manager or the host's protected environment,
  never in the image, the repository, or `.env.local`.
- [ ] Configure a real email provider. The current sender only logs to the
  server console and refuses to send in production, so **email verification and
  password reset are blocked** until this is done.
- [ ] Keep `NODE_ENV=production` so HSTS is emitted and insecure defaults are
  rejected.

## PostgreSQL

- [ ] Create a least-privilege application role. It must not be the `postgres`
  superuser and must not have `CREATE`/`DROP` on the public schema.
- [ ] Run migrations with a separate role that owns schema changes.
- [ ] Add `sslmode=require` (or stricter) to `DATABASE_URL`.
- [ ] Test a restore from a backup, not only the backup job itself.
- [ ] Optional: enable row-level security for `weight_entry`, `goal`, `photo`,
  and `user_settings` as described in [security-review.md](security-review.md).

## S3 / object storage

- [ ] Use a dedicated S3 user. Allow only `s3:GetObject`, `s3:PutObject`,
  `s3:DeleteObject` and `s3:ListBucket` under
  `arn:aws:s3:::<bucket>/users/*`.
- [ ] Keep the bucket private. Do not add a public bucket policy.
- [ ] Apply the production CORS file from [s3-cors.md](s3-cors.md): exact app
  origin, only `GET`/`PUT`/`HEAD`, only the `Content-Type` header.
- [ ] Enable bucket versioning and a lifecycle rule for old versions.
- [ ] Schedule `npm run photos:cleanup` nightly to remove unconfirmed uploads
  older than 24 hours. Set `ORPHAN_PHOTO_MAX_AGE_HOURS` if a different window
  is required.
- [ ] Prefer a bucket origin on a different domain from the app so uploaded
  files can never run with the app's cookies.
- [ ] For a self-hosted Garage install, use `S3_FORCE_PATH_STYLE=true` and
  `S3_REGION=garage` instead. See [s3-cors.md](s3-cors.md) and, when moving
  existing photos, [garage-migration.md](garage-migration.md).

## nginx / TLS

- [ ] Terminate TLS at nginx and redirect HTTP to HTTPS.
- [ ] Overwrite the client IP header. Better Auth only trusts a single-value
  `X-Forwarded-For`; do not pass an attacker-controlled chain:

  ```nginx
  proxy_set_header X-Forwarded-For $remote_addr;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-Proto $scheme;
  ```

- [ ] Keep `Strict-Transport-Security` enabled. It is sent only when
  `NODE_ENV=production`.
- [ ] Verify the response headers from Task 7 on `/`, `/login`, and
  `/api/auth/*`.

## Container and process

- [ ] Build a production image and run it as a non-root user. There is no
  `Dockerfile` in the repository yet.
- [ ] Add a health-check endpoint and point the container/nginx check at it.
- [ ] Restrict outbound network access where possible (Postgres, S3, and the
  configured email provider only).
- [ ] Set a restart policy and log rotation.
- [ ] Make sure logs do not contain presigned URLs, session cookies, email
  addresses, or password-reset links.

## Privacy and operations

- [ ] Publish a privacy policy and a retention policy. The app stores health
  data (weights, goals, progress photos).
- [ ] Document how a user requests account deletion. The settings page performs
  an immediate hard delete of database rows and S3 objects after confirming the
  password.
- [ ] Verify that account deletion removes the `users/{userId}/` prefix in the
  bucket and that a second user's objects remain untouched.
- [ ] Configure uptime and error monitoring without sending personal data to the
  monitor.

## Pre-launch smoke test

```bash
npm audit --omit=dev --audit-level=high
npm run check
npx tsc --noEmit
npm test
npm run test:e2e
npm run build
```

Then on the production host:

- [ ] Sign up, verify the email, sign in, and add a weight.
- [ ] Upload a photo, view it, and delete it.
- [ ] Request a password reset, use the link once, and confirm other sessions
  are signed out.
- [ ] Delete a test account and confirm both the database rows and the S3
  prefix are gone.
- [ ] Trigger six failed sign-ins in a minute and confirm the last response is
  HTTP 429.
