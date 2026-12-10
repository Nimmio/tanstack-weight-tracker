# Security Plan — Step-by-Step Implementation Guide

Audience: a junior developer who is new to this codebase.
Source: a manual security audit of the repo on 2026-12-02 (code review plus `npm audit`; the app was not run).

**How to use this document**

- Work through the tasks **in order**. Each task is small enough for one pull request (PR).
- Every task has the same sections:
  - **Why**: what the problem is.
  - **Files**: where to work.
  - **Steps**: what to do, with code you can adapt.
  - **Done when**: how you prove it works.
- Code snippets use the repo style (tabs, double quotes, JSDoc on exported functions). Adapt names to the real files, and don't paste blindly.
- After every task, run:
  ```bash
  npm run check     # biome lint + format
  npm test          # vitest (needs `npm run infra:up` first)
  npx tsc --noEmit  # type check
  ```
- If a task says **ASK FIRST**, stop and ask the tech lead before coding. Those tasks need a product or infrastructure decision.
- Don't change more than one task per PR, and don't "clean up" unrelated code.
- Never commit secrets. `.env.local` is git-ignored. Keep it that way.

---

## 0. Overview and order of work

The audit found that the basics are solid:

- every server function calls `requireUser()`;
- every database query is scoped by `userId`;
- S3 keys are generated on the server;
- inputs are validated with Zod.

The gaps are missing hardening.

| Task | Severity | Title | Effort | Needs decision? |
|------|----------|-------|--------|-----------------|
| 1 | High | Strong secrets and production env checks | S | No |
| 2 | High | Rate limiting on auth | S | No |
| 3 | High | Verify uploaded photos (magic bytes) | M | No |
| 4 | High | Stricter S3 key validation | S | No |
| 5 | Medium | Safe presigned download headers | S | No |
| 6 | Medium | Don't leak error messages | M | No |
| 7 | Medium | Security headers | M | Partly |
| 8 | Medium | Per-user upload quotas and pagination | M | **ASK FIRST** (limits) |
| 9 | Medium | Stronger password policy | S | No |
| 10 | Medium | Email verification and password reset | L | **ASK FIRST** (email provider) |
| 11 | Medium | Account deletion and S3 cleanup | M | **ASK FIRST** |
| 12 | Medium | Production CORS and HTTPS enforcement | S | Needs prod URLs |
| 13 | Low | Docker compose hardening | S | No |
| 14 | Low | CSV formula injection fix | S | No |
| 15 | Low | Dependency hygiene | S | No |
| 16 | Low | CI hardening | S | No |
| 17 | Low | Production deployment checklist | M | **ASK FIRST** |

Effort: S ≈ under half a day, M ≈ 1–2 days, L ≈ 3+ days.

### Glossary

- **Presigned URL**: a temporary link, signed by the server, that lets the browser upload to or download from S3 directly without S3 credentials.
- **Magic bytes**: the first few bytes of a file that identify its real format (for example, PNG files start with `89 50 4E 47`). The file extension and the `Content-Type` header can be faked. The bytes cannot.
- **CSP**: Content-Security-Policy, a browser header that limits which scripts, images and so on the page may load.
- **Rate limiting**: refusing requests when the same client makes too many in a short time.
- **EXIF**: metadata inside photos, which can include GPS location.

---

## Task 1 — Strong secrets and production environment checks (High)

**Why:** `BETTER_AUTH_SECRET` only has to be non-empty (`z.string().min(1)`). A weak secret allows forging sessions. The default `minioadmin` and `postgres` credentials are fine on a laptop but must never reach production.

**Files:** `src/env.ts`, `src/env.test.ts`, `.env.example`

**Steps**

1. In `src/env.ts`, change the secret rule:
   ```ts
   BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
   ```
2. Add a production check *after* `createEnv(...)`. Put it in a small exported function so it is testable:
   ```ts
   const FORBIDDEN_PROD_VALUES = ["minioadmin", "postgres", "changeme", "secret"];

   /**
    * Throws when production is configured with default or insecure values.
    *
    * @param values - Parsed environment values.
    * @param nodeEnv - The current NODE_ENV.
    * @throws Error describing the first insecure setting.
    */
   export function assertProductionEnv(
   	values: { S3_ACCESS_KEY: string; S3_SECRET_KEY: string; DATABASE_URL: string; BETTER_AUTH_URL: string; S3_ENDPOINT: string },
   	nodeEnv: string | undefined,
   ): void {
   	if (nodeEnv !== "production") return;
   	if (FORBIDDEN_PROD_VALUES.includes(values.S3_ACCESS_KEY) || FORBIDDEN_PROD_VALUES.includes(values.S3_SECRET_KEY)) {
   		throw new Error("Refusing to start: default S3 credentials in production");
   	}
   	if (/\/\/postgres:postgres@/.test(values.DATABASE_URL)) {
   		throw new Error("Refusing to start: default database credentials in production");
   	}
   	if (!values.BETTER_AUTH_URL.startsWith("https://") || !values.S3_ENDPOINT.startsWith("https://")) {
   		throw new Error("Refusing to start: BETTER_AUTH_URL and S3_ENDPOINT must use https in production");
   	}
   }
   ```
3. Call it once at the bottom of `env.ts`, only on the server. `env` is imported on the client too, so guard it:
   ```ts
   if (typeof window === "undefined") {
   	assertProductionEnv(env, process.env.NODE_ENV);
   }
   ```
4. Add unit tests in `src/env.test.ts`. Follow the existing style there. Test these cases:
   - a 31-character secret is rejected;
   - production plus `minioadmin` throws;
   - production plus `http://` throws;
   - non-production plus defaults is fine.
5. Update `.env.example` with a comment: `# Must be at least 32 characters. Generate: openssl rand -base64 32`.
6. **CI note:** the CI secret in `.github/workflows/ci.yml` is already 44 characters, so it passes. If any test env uses a shorter secret, lengthen it.

**Done when:** the new tests pass, and starting the production build (`NODE_ENV=production`) with `S3_ACCESS_KEY=minioadmin` fails with the message above.

---

## Task 2 — Rate limiting on authentication (High)

**Why:** nothing limits login attempts. Better Auth's default limiter is in-memory and is only on in production. In-memory limits reset on restart and aren't shared between server instances, so an attacker can try thousands of passwords.

**Files:** `src/lib/auth.ts`, `prisma/schema.prisma` (+ a new migration)

**Steps**

1. Use the **database** for rate-limit storage so it works with several instances. Add this model to `prisma/schema.prisma`:
   ```prisma
   model RateLimit {
     id          String @id
     key         String @unique
     count       Int
     lastRequest BigInt

     @@map("rateLimit")
   }
   ```
   Check the exact fields in the Better Auth docs for your installed version (`better-auth` 1.7.x). You can run `npx @better-auth/cli generate` to print the expected schema.
2. Create the migration: `npm run db:migrate` (name it `rate_limit`). Commit the generated SQL under `prisma/migrations/`.
3. In `src/lib/auth.ts`, add:
   ```ts
   rateLimit: {
   	enabled: true,
   	storage: "database",
   	window: 60,
   	max: 100,
   	customRules: {
   		"/sign-in/email": { window: 60, max: 5 },
   		"/sign-up/email": { window: 3600, max: 5 },
   		"/request-password-reset": { window: 3600, max: 3 },
   	},
   },
   advanced: {
   	ipAddress: {
   		// Only list headers your reverse proxy sets AND overwrites.
   		ipAddressHeaders: ["x-forwarded-for"],
   	},
   },
   ```
4. **ASK FIRST:** which reverse proxy will be used in production (nginx, Cloudflare, …). The header name depends on it (for example `cf-connecting-ip` for Cloudflare). If clients can set this header themselves, an attacker can bypass the limit by sending a fake IP on every request.
5. `enabled: true` also turns the limiter on in development and e2e tests. If Playwright tests (`e2e/`) start getting 429 responses, raise the limits only for non-production, for example `max: process.env.NODE_ENV === "production" ? 5 : 1000`.
6. Add a short note in `README.md` explaining the limits.

**Done when:** with the dev server running, this script makes the sixth request return HTTP 429:
```bash
for i in 1 2 3 4 5 6; do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/auth/sign-in/email \
    -H 'content-type: application/json' -d '{"email":"a@b.c","password":"wrongpassword"}'
done
```
(Use a production-like setting for this check, or temporarily lower the dev limit.)

---

## Task 3 — Verify uploaded photos (High)

**Why:** the server never looks at the uploaded bytes. `Content-Type` is chosen by the browser, and the key's extension is checked only by name. Someone can upload an HTML or executable file named `x.jpg` with `Content-Type: image/jpeg`, and the app would accept it. Also, `confirmUploadForUser` falls back to client-supplied values if S3 returns none.

**Files:** `src/lib/s3.ts`, new `src/lib/image-sniff.ts` (+ test), `src/features/photos/server/photos.service.ts` (+ its tests), `src/features/photos/schemas.ts`

**Steps**

1. Create `src/lib/image-sniff.ts` with a pure function that identifies an image from its first bytes:
   ```ts
   import type { AllowedPhotoType } from "./s3";

   /**
    * Detects an image type from its leading bytes.
    *
    * @param bytes - At least the first 32 bytes of the file.
    * @returns The detected content type, or null when unknown.
    */
   export function sniffImageType(bytes: Uint8Array): AllowedPhotoType | null {
   	const startsWith = (sig: number[], offset = 0) =>
   		sig.every((b, i) => bytes[offset + i] === b);
   	const ascii = (start: number, end: number) =>
   		String.fromCharCode(...bytes.slice(start, end));

   	if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
   	if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
   	if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
   	if (ascii(4, 8) === "ftyp" && ["heic", "heix", "hevc", "mif1", "msf1"].includes(ascii(8, 12))) {
   		return "image/heic";
   	}
   	return null;
   }
   ```
2. Write `src/lib/image-sniff.test.ts` with tiny byte arrays for each type, plus a test that `<html>` bytes return `null`.
3. In `src/lib/s3.ts`, add a helper that reads only the first 32 bytes:
   ```ts
   /**
    * Reads the first bytes of an object the user owns.
    *
    * @param userId - The authenticated user's ID.
    * @param key - The object key.
    * @returns The first 32 bytes.
    */
   export async function readPhotoHeader(userId: string, key: string): Promise<Uint8Array> {
   	if (!isUserPhotoKey(userId, key)) throw new Error("Not found");
   	const res = await s3.send(
   		new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Range: "bytes=0-31" }),
   	);
   	if (!res.Body) throw new Error("Not found");
   	return res.Body.transformToByteArray();
   }
   ```
4. Change `confirmUploadForUser` in `photos.service.ts` so that **no client value is trusted**:
   ```ts
   const head = await headPhotoObject(userId, input.key);
   if (head.ContentType === undefined || head.ContentLength === undefined) {
   	await deleteObject(userId, input.key);
   	throw new Error("Invalid upload");
   }
   const declared = assertUploadablePhoto(head.ContentType, head.ContentLength);
   const sniffed = sniffImageType(await readPhotoHeader(userId, input.key));
   const extension = input.key.split(".").pop()?.toLowerCase();
   const extensionMatches = ALLOWED_PHOTO_TYPES[declared] === extension || (declared === "image/jpeg" && extension === "jpeg");
   if (sniffed !== declared || !extensionMatches) {
   	await deleteObject(userId, input.key); // remove the bad object
   	throw new Error("Invalid upload");
   }
   return createPhoto(userId, { ...input, s3Key: input.key, contentType: declared, sizeBytes: head.ContentLength });
   ```
   (`ALLOWED_PHOTO_TYPES` and `deleteObject` are exported from `s3.ts`.)
5. Update the tests in `photos.service` (look for the existing `*.test.ts` files in `src/features/photos/server/`) to mock the S3 helpers and cover:
   - valid JPEG;
   - an HTML file labelled `image/jpeg` → rejected and deleted;
   - a mismatched extension → rejected;
   - a missing `ContentLength` → rejected.
6. **Optional follow-up (own PR):** strip EXIF/GPS by re-encoding photos on the server with `sharp`. Note that `sharp` can't decode HEIC in its default prebuilt binaries, so ask the tech lead how to handle HEIC (for example, reject HEIC or convert it in the browser). Also note that the current browser-side resize in `src/lib/image.ts` is **not** a security control; anyone can skip it.

**Done when:** the new unit tests pass, and uploading a `.txt` file renamed `x.jpg` through the UI shows an error and leaves no object in the bucket (check in the Garage web UI at http://localhost:3903, logging in with `GARAGE_ADMIN_TOKEN`).

---

## Task 4 — Stricter S3 key validation (High/Low)

**Why:** `isUserPhotoKey` only checks `startsWith(prefix)` and "no `..`". It accepts nested paths and unusual characters. Keys are always created as `users/{userId}/photos/{uuid}.{ext}`, so validate exactly that.

**Files:** `src/lib/s3.ts`, `src/lib/s3.test.ts` (create it, or extend the existing one if there is one)

**Steps**

1. Replace `isUserPhotoKey` with:
   ```ts
   const PHOTO_KEY_PATTERN = /^users\/([^/]+)\/photos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|heic)$/;

   export function isUserPhotoKey(userId: string, key: string): boolean {
   	const match = PHOTO_KEY_PATTERN.exec(key);
   	return match !== null && match[1] === userId;
   }
   ```
   Comparing with `match[1] === userId` avoids building a regex from the user ID (which would be a regex-injection risk).
2. `buildPhotoKey` always emits `jpg` (never `jpeg`), so the pattern above is correct. In `confirmUploadSchema` (`photos/schemas.ts`), tighten the key rule to the same regex shape, or just call `isUserPhotoKey` in the service (already done).
3. Tests (must all pass):
   - own key → `true`;
   - other user's key → `false`;
   - `users/A/photos/../B/photos/<uuid>.jpg` → `false`;
   - `users/A/photos/sub/<uuid>.jpg` → `false`;
   - `users/A/photos/not-a-uuid.jpg` → `false`;
   - key with trailing newline or spaces → `false`.

**Done when:** all the tests above pass and the existing isolation tests in `src/features/photos/server/` still pass.

---

## Task 5 — Safe presigned download headers (Medium)

**Why:** if a bad object ever gets into the bucket (see Task 3), the browser could render it as HTML when opened directly. Force the response type on download.

**Files:** `src/lib/s3.ts` (`presignGet`)

**Steps**

1. Look up the content type from the DB row and pass it to `presignGet` (change the signature to `presignGet(userId, key, contentType)`; update the caller in `photos.service.ts`).
2. In the `GetObjectCommand`, add:
   ```ts
   ResponseContentType: contentType,
   ResponseContentDisposition: "inline",
   ResponseCacheControl: "private, max-age=300",
   ```
3. Update the tests that call `presignGet`.

**Done when:** the photos page still shows images, and a signed URL's query string contains `response-content-type`.

---

## Task 6 — Don't leak internal error messages (Medium)

**Why:** `src/components/ErrorFallback.tsx` prints `error.message` to the user. Database or Prisma errors (such as the unique-constraint error when two entries share a date) can expose table and column names. Different messages for "not found" vs "not yours" also help attackers probe IDs.

**Files:** new `src/lib/errors.ts`, `src/components/ErrorFallback.tsx`, repos/services under `src/features/*/server/`, `src/features/weights/server/weights.repo.ts`

**Steps**

1. Create `src/lib/errors.ts`:
   ```ts
   /** An error whose message is safe to show to the user. */
   export class AppError extends Error {
   	constructor(
   		message: string,
   		readonly code: "NOT_FOUND" | "CONFLICT" | "UNAUTHORIZED" | "INVALID",
   	) {
   		super(message);
   		this.name = "AppError";
   	}
   }
   ```
2. Replace the thrown messages:
   - In repos/services, replace `"Photo not found"`, `"Weight entry not found"`, `"Photo does not belong to this user"` and the like with `new AppError("Not found", "NOT_FOUND")`. A missing and a foreign resource must produce the **same** message.
   - In `session.server.ts`, throw `new AppError("Unauthorized", "UNAUTHORIZED")`. Keep the existing tests passing (`rejects.toThrow("Unauthorized")` still works).
3. Handle the duplicate-date case in `createWeightEntry` and `updateWeightEntry` (`weights.repo.ts`). Prisma throws error code `P2002` for a unique violation:
   ```ts
   try {
   	// existing create call
   } catch (error) {
   	if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
   		throw new AppError("An entry for this date already exists", "CONFLICT");
   	}
   	throw error;
   }
   ```
4. Add a server-function middleware that turns any non-`AppError` into a generic error and logs the original on the server. Create `src/lib/safe-errors.ts`:
   ```ts
   import { createMiddleware } from "@tanstack/react-start";
   import { AppError } from "./errors";

   export const safeErrors = createMiddleware({ type: "function" }).server(async ({ next }) => {
   	try {
   		return await next();
   	} catch (error) {
   		if (error instanceof AppError) throw error;
   		console.error("[server-fn]", error);
   		throw new Error("Something went wrong");
   	}
   });
   ```
   Then add `.middleware([safeErrors])` to every `createServerFn(...)` chain in `src/features/*/server/*.ts`. The middleware API differs slightly between TanStack Start versions. If the types complain, check the docs for `@tanstack/react-start` 1.170 (and ask for help rather than casting to `any`). Note that validation errors thrown by Zod before the handler runs do not pass through this middleware. They are fine to show.
5. In `ErrorFallback.tsx`, show `error.message` **only** for `AppError`; otherwise show `m.error_body()`:
   ```tsx
   {error instanceof AppError ? error.message : m.error_body()}
   ```
   Check `src/components/ErrorFallback.test.tsx` and update it.
6. Add tests:
   - a duplicate date returns the friendly message;
   - an unknown error is not displayed;
   - a foreign photo ID and a non-existent ID give identical errors.

**Done when:** creating two entries on the same date shows a friendly message, and a forced DB error shows only the generic message in the UI. The details appear only in the server log.

---

## Task 7 — Security headers and CSP (Medium)

**Why:** the app sends no security headers. It can be framed by another site (clickjacking), has no CSP, and has no HSTS.

**Files:** `vite.config.ts` (nitro config) or a server middleware, `src/routes/__root.tsx`

**Steps**

1. Add headers through Nitro route rules. Edit `vite.config.ts`:
   ```ts
   nitro({
   	rollupConfig: { external: [/^@sentry\//] },
   	routeRules: {
   		"/**": {
   			headers: {
   				"X-Content-Type-Options": "nosniff",
   				"X-Frame-Options": "DENY",
   				"Referrer-Policy": "strict-origin-when-cross-origin",
   				"Permissions-Policy": "camera=(), microphone=(), geolocation=()",
   				"Cross-Origin-Opener-Policy": "same-origin",
   				"Strict-Transport-Security": "max-age=63072000; includeSubDomains",
   			},
   		},
   	},
   }),
   ```
   Nitro 3 is a beta (`3.0.260610-beta`). If `routeRules` isn't accepted, check the Nitro docs for that version or add a small request middleware instead. Verify with `curl -I` (below). Don't assume it works.
2. HSTS should only be sent over HTTPS in production. Don't test it on `http://localhost` (browsers ignore it, but remember it if you ever add `preload`).
3. Add `Cache-Control: no-store` for HTML pages and server functions that return personal data. The static asset paths must keep their normal caching, so add the rule only for the document and `/_serverFn/**` paths.
4. **CSP, in two stages.**
   - Stage A: send it as `Content-Security-Policy-Report-Only` first, so nothing breaks:
     ```
     default-src 'self'; img-src 'self' data: blob: <S3 ORIGIN>; connect-src 'self' <S3 ORIGIN>;
     script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';
     frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'
     ```
     Replace `<S3 ORIGIN>` with the origin of `S3_ENDPOINT` (for example `http://localhost:3900` in dev).
   - Browse the whole app with DevTools open. Fix every "would have been blocked" message that isn't intended.
   - Stage B: switch to the enforcing `Content-Security-Policy` header. `'unsafe-inline'` is needed at first because of the inline theme script in `__root.tsx` and inline styles from the chart component. **ASK FIRST** before replacing it with nonces. This needs TanStack Start's nonce support and is a bigger task.
5. Do not add `'unsafe-eval'`.

**Done when:** `curl -I http://localhost:3000/` shows all the headers above. The Playwright suite (`npm run test:e2e`) still passes, including the axe accessibility scan. Photo upload and display still work with the enforcing CSP.

---

## Task 8 — Per-user quotas and pagination (Medium) — ASK FIRST

**Why:** any signed-in user can request unlimited 10 MB uploads, which can fill the storage or run up costs. `listPhotos` signs one URL per photo on every call.

**ASK FIRST:** agree on the limits (suggested defaults: 200 photos and 500 MB per user, 5 uploads requested per minute).

**Files:** `src/features/photos/server/photos.service.ts`, `photos.repo.ts`

**Steps**

1. Add repo functions:
   ```ts
   export async function getPhotoUsage(userId: string) {
   	const result = await prisma.photo.aggregate({
   		where: { userId },
   		_count: { _all: true },
   		_sum: { sizeBytes: true },
   	});
   	return { count: result._count._all, bytes: result._sum.sizeBytes ?? 0 };
   }
   ```
2. In `requestUploadForUser`, before calling `presignPut`:
   ```ts
   const usage = await getPhotoUsage(userId);
   if (usage.count >= MAX_PHOTOS_PER_USER || usage.bytes + input.sizeBytes > MAX_BYTES_PER_USER) {
   	throw new AppError("Storage limit reached", "CONFLICT");
   }
   ```
   Put the constants in `src/lib/s3.ts` next to `MAX_PHOTO_BYTES`.
3. Add the same kind of count cap to weight entries (for example 20,000 entries).
4. Pagination is a separate PR: add `take`/`cursor` to `listPhotos`, and a "Load more" button in the gallery. Keep the first PR to the caps.
5. Add tests with a seeded user at the limit (see `src/test/db.ts` for helpers).

**Done when:** a test proves the 201st photo request is refused and no presigned URL is generated.

---

## Task 9 — Stronger password policy (Medium)

**Why:** 8 characters with no other checks is weak, and the Zod schemas in `features/auth/schemas.ts` run only in the browser forms. The server enforces only Better Auth's own default.

**Files:** `src/lib/auth.ts`, `src/features/auth/schemas.ts`, `messages/en.json`, `messages/de.json`, `src/lib/validation.ts`, and the form tests

**Steps**

1. In `auth.ts`:
   ```ts
   emailAndPassword: {
   	enabled: true,
   	minPasswordLength: 12,
   	maxPasswordLength: 128,
   },
   plugins: [haveIBeenPwned(), tanstackStartCookies()],
   ```
   Import with `import { haveIBeenPwned } from "better-auth/plugins";`. The plugin checks the password against the HIBP database using k-anonymity (only a hash prefix leaves the server). **ASK FIRST** if sending that request from your servers is acceptable. If the check fails with a network error, check what the plugin does and be sure sign-up doesn't break.
2. Update the client schema in `features/auth/schemas.ts` to `.min(12, "Use at least 12 characters")`.
3. Update the matching text in `src/lib/validation.ts` (the `switch` that maps the message) and in `messages/en.json` and `messages/de.json` (key `password_min`). Keep both languages in sync. Update `SignupForm.test.tsx` and `e2e/helpers.ts` (the e2e helper passwords must be 12+ characters and not common).
4. Make sure login does **not** apply the new length rule, so existing users with shorter passwords can still sign in (`loginSchema` only needs `min(1)`, already true).

**Done when:** signing up with `password123` is rejected (too short and/or breached), a random 16-character password works, and the form and e2e tests pass.

---

## Task 10 — Email verification and password reset (Medium) — ASK FIRST

**Why:** anyone can register with someone else's email address, and users who forget their password have no recovery path.

**ASK FIRST:** which email provider to use (Resend, Postmark, SES, SMTP …), the sender address, and the policy for existing unverified users.

**Files:** `src/lib/auth.ts`, new `src/lib/email.ts`, new routes `src/routes/forgot-password.tsx` and `src/routes/reset-password.tsx`, `messages/*.json`

**Steps**

1. Create `src/lib/email.ts` with one function: `sendEmail({ to, subject, text })`. For local dev it can just `console.log` the message (so you can click the link). Choose the real provider after approval. Add its API key to `src/env.ts` and `.env.example`.
2. In `auth.ts`:
   ```ts
   emailAndPassword: {
   	enabled: true,
   	requireEmailVerification: true,
   	revokeSessionsOnPasswordReset: true,
   	sendResetPassword: async ({ user, url }) => {
   		// Do NOT await in a way that reveals timing differences; fire and forget with error logging.
   		void sendEmail({ to: user.email, subject: "Reset your password", text: `Reset: ${url}` });
   	},
   },
   emailVerification: {
   	sendOnSignUp: true,
   	sendVerificationEmail: async ({ user, url }) => {
   		void sendEmail({ to: user.email, subject: "Verify your email", text: `Verify: ${url}` });
   	},
   },
   ```
   Check the exact option names against the `better-auth` 1.7.x types (`node_modules/@better-auth/core/dist/types/init-options.d.mts`).
3. Build the two pages (forgot password form → calls `authClient.requestPasswordReset`; reset page reads the `token` query param → calls `authClient.resetPassword`). Always show the same confirmation message ("If that email exists, we sent a link") whether or not the account exists. Reuse `LoginForm.tsx` for structure and styles, and add translations in both `messages/en.json` and `messages/de.json`.
4. Sign-up flow: after registering, show a "check your email" screen instead of going to the dashboard. Update `SignupForm.tsx`, `SignupForm.test.tsx` and `e2e/auth-flow.spec.ts`. For e2e, use a test-only way to mark the user verified (for example a helper in `e2e/helpers.ts` that sets `emailVerified = true` through Prisma).
5. Add a link "Forgot password?" on the login page.

**Done when:** an unverified user can't sign in; the verification link verifies them; the reset link works exactly once and ends all other sessions.

---

## Task 11 — Account deletion and S3 cleanup (Medium) — ASK FIRST

**Why:** deleting a user cascades the DB rows but leaves their photos in S3. Health photos kept after a user leaves is a privacy problem (GDPR). Also, unconfirmed uploads stay in the bucket forever.

**ASK FIRST:** the retention policy and whether deletion is instant or delayed.

**Files:** new `src/lib/s3.ts` helper, new server function in `src/features/settings/server/`, a button in the settings page (`src/routes/_authed/settings.tsx`), `docker/` (bucket lifecycle)

**Steps**

1. In `s3.ts`, add `deleteAllUserObjects(userId)`. Use `ListObjectsV2Command` with `Prefix: userPhotoPrefix(userId)` and delete in batches with `DeleteObjectsCommand` (loop while `IsTruncated`). Build the prefix on the server from the session user; never from input.
2. Add a server function `deleteAccount` (POST) that:
   1. calls `requireUser()`;
   2. requires the current password (Better Auth: `auth.api.deleteUser` with `password`, after enabling `user.deleteUser.enabled: true` in `auth.ts`; check the docs for the exact flow);
   3. deletes the S3 objects;
   4. deletes the user (DB rows cascade);
   5. clears the session.
   Do the S3 delete **first**, so a failure doesn't orphan data that you can no longer find.
3. Add a confirmation dialog (use `alert-dialog.tsx`) in the settings page with translations.
4. Unconfirmed uploads: add a bucket lifecycle rule. Simplest approach: change `requestPhotoUpload` to write to `users/{id}/pending/...` and move on confirm. That is a larger change, so **ASK FIRST**. A cheaper alternative is a scheduled cleanup script that lists objects with no matching `photo.s3Key` row and older than 24 hours.
5. Test: create a user with two photos (mock S3), delete the account, assert all objects and rows are gone and another user's data is untouched.

**Done when:** the test above passes and, manually, the Garage web UI at http://localhost:3903 shows an empty `users/{id}/` prefix after deletion.

---

## Task 12 — Production CORS and HTTPS enforcement (Medium)

**Why:** `docker/garage-cors.json` only allows `http://localhost:3000`, and allows every request header. Production needs the real origin, and nobody should be tempted to put `*` there.

**Files:** `docker/garage-cors.json`, `docs/s3-cors.md`, `src/lib/auth.ts`

**Steps**

1. Production CORS (document it in `docs/s3-cors.md`; do not edit the dev file for it): only the exact app origin, only `GET`, `PUT`, `HEAD`, only the `Content-Type` header:
   ```json
   {
   	"CORSRules": [
   		{
   			"AllowedOrigins": ["https://YOUR-APP-DOMAIN"],
   			"AllowedMethods": ["GET", "PUT", "HEAD"],
   			"AllowedHeaders": ["Content-Type"],
   			"ExposeHeaders": ["ETag"],
   			"MaxAgeSeconds": 3000
   		}
   	]
   }
   ```
2. In `auth.ts`, add `trustedOrigins: [env.BETTER_AUTH_URL]`.
3. HTTPS enforcement is already covered by `assertProductionEnv` in Task 1.
4. Use a different, non-public bucket origin from the app's cookie domain if possible (a separate domain stops uploaded content from ever running with your app's cookies).

**Done when:** the docs list a production CORS file, and `trustedOrigins` is set.

---

## Task 13 — Docker compose hardening (Low)

**Why:** ports bind to every network interface, so on shared Wi-Fi someone could reach Postgres and the object-storage admin UI with the default passwords. This compose file is for **development only**.

**Files:** `docker-compose.yml`, `README.md`

**Steps**

1. Bind ports to loopback:
   ```yaml
   ports:
     - "127.0.0.1:5433:5432"
   ...
   ports:
     - "127.0.0.1:3900:3900"
     - "127.0.0.1:3903:3903"  # Garage admin UI
   ```
2. Add a comment at the top: `# DEVELOPMENT ONLY — default credentials. Never use in production.`
3. **Resolved by the MinIO → Garage migration.** The third-party `pgsty/*` MinIO images were replaced with the official `dxflrs/garage` image and the official `amazon/aws-cli` image, both pinned by digest. See `garage-migration-plan.md`.

**Done when:** `docker compose config` shows the loopback bindings, and `npm run infra:up` and the e2e tests still work.

---

## Task 14 — CSV formula injection (Low)

**Why:** a note that starts with `=`, `+`, `-` or `@` can run as a formula when the exported CSV is opened in Excel or Google Sheets.

**Files:** `src/lib/csv.ts`, new `src/lib/csv.test.ts`

**Steps**

1. In `downloadCsv`, neutralize each cell before quoting:
   ```ts
   function sanitizeCell(cell: string): string {
   	return /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
   }
   ```
   Careful: negative numbers (a weight is never negative here, but check the export code in `src/features/history`) would also get a leading `'`. Only apply `sanitizeCell` to the free-text **note** column, not to numeric or date columns.
2. Refactor the CSV text building into an exported function `buildCsv(rows)` (no DOM), so you can unit test it. Keep `downloadCsv` as a thin wrapper.
3. Test: `=1+1` → `"'=1+1"`, `plain` is unchanged, and a quote inside is still doubled.

**Done when:** the unit tests pass.

---

## Task 15 — Dependency hygiene (Low)

**Why:** `npm audit` reports 5 advisories (`effect` via Prisma CLI, `postcss-selector-parser` via `@tailwindcss/typography`). Both are dev/build tools, so runtime exposure is low. `docs/security-review.md` already accepts the Prisma one.

**Files:** `package.json`, `.github/dependabot.yml` (new), `.github/workflows/ci.yml`

**Steps**

1. **Do not run `npm audit fix --force`.** It downgrades Prisma and breaks the project.
2. Check whether `cn` (a dependency in `package.json`) is used: `grep -rn "from \"cn\"" src`. If not, run `npm uninstall cn`.
3. Create `.github/dependabot.yml`:
   ```yaml
   version: 2
   updates:
     - package-ecosystem: npm
       directory: /
       schedule: { interval: weekly }
     - package-ecosystem: github-actions
       directory: /
       schedule: { interval: weekly }
   ```
4. Add a CI step (production dependencies only, so the dev-tool advisories don't block you):
   ```yaml
   - run: npm audit --omit=dev --audit-level=high
   ```
   Run it locally first. If it fails on something real, tell the tech lead rather than ignoring it.
5. Note the beta dependency: `nitro 3.0.260610-beta` runs the production server. Add a line to `docs/security-review.md` listing it as a risk to re-check each release.

**Done when:** CI runs the audit step green, and Dependabot opens PRs.

---

## Task 16 — CI hardening (Low)

**Files:** `.github/workflows/ci.yml`

**Steps**

1. Add least-privilege permissions at the top level:
   ```yaml
   permissions:
     contents: read
   ```
2. Pin each action to a full commit SHA instead of `@v4` (look the SHA up on each action's releases page and keep the tag as a comment).
3. Add a secret-scanning job (gitleaks) and CodeQL. GitHub offers a ready-made "CodeQL analysis" workflow under **Security → Code scanning**.
4. Add `npx tsc --noEmit` if it isn't already part of `npm run check` or the build.

**Done when:** CI is green with the new `permissions` block.

---

## Task 17 — Production deployment checklist (Low) — ASK FIRST

This depends on where the app will be hosted. Before launch, confirm each item with the tech lead and tick it off here:

- [ ] A least-privilege database role for the app (no `CREATE`/`DROP`, not the `postgres` superuser). A separate role runs migrations.
- [ ] `sslmode=require` in `DATABASE_URL`.
- [ ] A dedicated S3 user whose policy allows only `s3:GetObject`, `PutObject`, `DeleteObject` on `arn:aws:s3:::<bucket>/users/*` and `s3:ListBucket` for the prefix.
- [ ] The bucket is private, and bucket versioning/lifecycle is configured.
- [ ] TLS terminates at the reverse proxy; the proxy overwrites `X-Forwarded-For`.
- [ ] Secrets are stored in a secrets manager, not in the repo or in image layers.
- [ ] The app runs as a non-root user in the container (a `Dockerfile` does not exist yet).
- [ ] A health-check endpoint exists.
- [ ] Logs do not contain presigned URLs, cookies or emails.
- [ ] Backups are configured and tested for Postgres and S3.
- [ ] A privacy policy and retention policy exist (this app stores health data).
- [ ] Optional: PostgreSQL row-level security (listed in `docs/security-review.md`).

---

## Appendix A — Verification script (run after Tasks 2, 7, 9)

```bash
# Headers (Task 7)
curl -sI http://localhost:3000/ | grep -iE "x-frame|nosniff|referrer|content-security|strict-transport"

# Rate limit (Task 2): expect the last line to be 429
for i in $(seq 1 6); do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/auth/sign-in/email \
    -H 'content-type: application/json' -d '{"email":"x@y.z","password":"wrongwrongwrong"}'
done
```

## Appendix B — Final acceptance test list

Add each of these as an automated test (unit, integration or Playwright):

- [ ] 6 failed logins in a minute → HTTP 429.
- [ ] A text/HTML file named `.jpg` is rejected on confirm and removed from the bucket.
- [ ] Confirm with a mismatched content type or extension → rejected.
- [ ] Confirm with another user's key → rejected with the same error as a missing key.
- [ ] `isUserPhotoKey` rejects traversal, nested paths, non-UUID names and other users' keys.
- [ ] A duplicate weight date → friendly conflict message, no Prisma details in the UI.
- [ ] An unexpected server error shows only the generic message to the user.
- [ ] Exceeding the photo quota → error, and no presigned URL created.
- [ ] A password shorter than 12 characters → rejected by the **server** (call the API directly, not only the form).
- [ ] An unverified email can't sign in (after Task 10).
- [ ] Deleting the account removes all rows and all S3 objects under the user's prefix.
- [ ] A CSV note starting with `=` is neutralized.
- [ ] The response headers from Task 7 exist on `/`, `/login` and `/api/auth/*`.
- [ ] `npm audit --omit=dev --audit-level=high` passes.

## Appendix C — Things that are already good (don't break them)

- Every server function starts with `const user = await requireUser();`. New server functions must do the same, and must **never** accept a `userId` from the client.
- Every Prisma query includes `userId` in its `where`. Keep using `updateMany`/`deleteMany` with `{ id, userId }` and check `count`.
- The TanStack Query cache is keyed by user ID and cleared on login and logout.
- The two-user isolation tests (`*.repo.test.ts`, `e2e/isolation.spec.ts`) must stay green after each task.
