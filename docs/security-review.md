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
- **Bucket:** `mc anonymous get` reports the bucket is `private`. The MinIO init
  container sets `mc anonymous set none` and applies CORS.
- **Cache isolation:** TanStack Query keys include the user ID. Login and logout
  clear the query client.
- **Tests:** integration tests create users A and B and verify isolation for
  settings, weights, goals, and photos, including a forged S3 key. Playwright
  repeats the isolation check with two browser contexts.

## npm audit

`npm audit` reports high-severity advisories in Prisma CLI's `effect`
dependency (`GHSA-7589-6fvf-x4pw`, ReDoS in schema template compilation). The
package is a development/build tool, not part of the running server bundle. The
suggested `npm audit fix --force` downgrades Prisma to 6.x, which is a breaking
change from the project's Prisma 7 setup, so it was not applied. Revisit when
Prisma publishes an `effect` update.

## Optional future hardening

- Enable PostgreSQL row-level security on `weight_entry`, `goal`, `photo`, and
  `user_settings`, with `app.user_id` set per request.
- Add OAuth providers through Better Auth.
