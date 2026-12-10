# Final security review

Date: 2026-12-01

## Checks

- **Prisma calls:** every runtime call is inside a `server/*.repo.ts` file. The
  only other calls are the explicit test helpers in `src/test/db.ts` and its
  test. No route or component imports Prisma.
- **User scoping:** every read uses `where: { userId }` or
  `where: { id, userId }`. Updates use `updateMany({ where: { id, userId } })`
  and verify `count === 1`. Deletes use `deleteMany` with the same scope. Goal
  and settings writes use `upsert({ where: { userId } })`.
- **Authentication:** every server function calls `requireUser()` before any
  data access. No server function accepts a `userId` from the client.
- **S3 keys:** keys are generated server-side as
  `users/{userId}/photos/{uuid}.{ext}`. `isUserPhotoKey` rejects foreign prefixes
  and path traversal. Presigned PUTs are created only after content-type/size
  validation. Presigned GETs and deletes are only issued after a scoped database
  lookup by `{ id, userId }`.
- **Bucket:** the bucket is private. Garage has no anonymous-access switch, so
  the equivalent check is that an unsigned request is refused (see the
  addendum below). `garage-init` applies the CORS rule.
- **Cache isolation:** TanStack Query keys include the user ID. Login and logout
  clear the query client.
- **Tests:** integration tests create users A and B and verify isolation for
  settings, weights, goals, and photos, including a forged S3 key. Playwright
  repeats the isolation check with two browser contexts.

## Addendum: MinIO to Garage (2026-12-10)

The checks above were written when the app used MinIO. The stack now uses
Garage, which has no anonymous-access switch: buckets are private unless website
mode is explicitly enabled. The equivalent check is that an unsigned request to
an object is refused:

```bash
curl -i http://localhost:3900/weight-tracker-photos/some-key
# HTTP/1.1 403 Forbidden
```

`garage-init` still applies bucket CORS, as `minio-init` did. The ownership and
key-scoping checks in the app are unchanged; `src/lib/s3.ts` uses the same
presigned URL flow.

## npm audit

`npm audit` reports high-severity advisories in Prisma CLI's `effect`
dependency (`GHSA-7589-6fvf-x4pw`, ReDoS in schema template compilation). The
package is a development/build tool, not part of the running server bundle. The
suggested `npm audit fix --force` downgrades Prisma to 6.x, which is a breaking
change from the project's Prisma 7 setup, so it was not applied. Revisit when
Prisma publishes an `effect` update.

## Dependency risks to re-check

- `nitro 3.0.260610-beta` runs the production server. It is a beta release, so
  check for security fixes before every deployment and upgrade when a stable
  version is available.
- `@prisma/config` 7.10.1 pins `effect` 3.20.0, which has a ReDoS advisory
  (`GHSA-7589-6fvf-x4pw`). `package.json` overrides it to the patched 3.22.6
  release. Remove the override once Prisma ships a version that already uses
  `effect` 3.22.1 or newer.
- `npm audit` also reports dev/build-only advisories (for example
  `postcss-selector-parser` through `@tailwindcss/typography`). CI checks
  production dependencies only so these do not block releases.

## Audit remediation (2026-12-10)

The findings in [security-audit.md](security-audit.md) are addressed in code:

- Rate limiting trusts `X-Forwarded-For` only when `TRUSTED_PROXY_HEADER` is
  set, and sign-in also has a per-email bucket.
- Reset and verification token URLs are never logged. Use
  `npm run user:reset-link -- <email>` locally.
- Registration can be closed with `ALLOW_SIGNUP=false`; unknown origins are
  rejected, and extra origins go through `TRUSTED_ORIGINS`.
- Photo uploads are tracked as pending rows, count toward the quota, are capped
  at five open uploads, and are copied to a new key after validation so the
  upload URL can no longer overwrite them. Upload URLs live for 60 seconds.
- `deleteAccount` has a per-user password-attempt limit.
- Production rejects low-entropy secrets, short S3 secrets, and empty database
  passwords. `.env.example` no longer ships usable S3 credentials.
- The container has a health check, a read-only root filesystem in the Unraid
  compose file, dropped capabilities, and `no-new-privileges`.
- `garage-init` validates `APP_URL` and writes JSON with `printf`.
- Devtools are dev-only, and browser images are always re-encoded to strip EXIF.
- `better-auth` is pinned to an exact version.

Still recommended for a public deployment: terminate TLS, use a separate
Garage app key (not the bucket owner), pin base images by digest, and run
migrations with a separate database role.

## Optional future hardening

- Enable PostgreSQL row-level security on `weight_entry`, `goal`, `photo`, and
  `user_settings`, with `app.user_id` set per request.
- Add OAuth providers through Better Auth.
