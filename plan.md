# Weight Tracker: Implementation Plan

Written so a junior developer can follow it task by task.

## Starting point
The repo is a TanStack Start scaffold. It already has Prisma 7 with `adapter-pg`, better-auth, TanStack Query, Router, Form and Table, shadcn config, Biome, Tailwind 4, and paraglide i18n. There are no commits yet, and the schema only holds a demo `Todo` model. Build on this stack.

## Decisions
1. **Charts:** shadcn `chart` (wraps Recharts).
2. **Tests:** Vitest and React Testing Library for unit and component tests. A real test DB for integration tests. Playwright for e2e.
3. **S3:** MinIO in Docker, accessed with `@aws-sdk/client-s3` and presigned URLs. The same code works with real AWS S3.
4. **Units (kg and lb from the start):**
   - The DB always stores kg (Decimal). Conversion happens only at the UI edge.
   - Each user has a `weightUnit` setting (`KG` or `LB`), stored in `UserSettings`. The default is `KG`.
   - All display and input goes through `lib/units.ts`. Components never convert on their own.
   - Rounding: display to 1 decimal. Never write a rounded value back to the DB unless the user typed it.
5. **Auth:** email and password only. OAuth is a later, optional step.
6. **Row-level security:** an optional later step (Phase 7). Not required for the first release.
7. **Package manager:** npm (`package-lock.json` exists). Update `.cursorrules`, which mentions pnpm.

## Global rules for every task
- **Commits:** one commit per numbered task, using Conventional Commits (`feat:`, `test:`, `chore:`). Run `npm run check` and `npm test` before each commit.
- **Comments:** every component and function gets a short TSDoc comment (what it does, params, return).
- **Tests:** a `*.test.ts(x)` file sits next to every unit. A task isn't done without passing tests.
- **Validation:** all input is validated with zod, using schemas shared by client and server.
- **UI:** use shadcn components wherever possible. Install with `npx shadcn@latest add <name>`.
- **Structure:** one folder per feature (`src/features/weights`, `photos`, `goal`, `settings`, `progress`). Each holds `components/`, `server/`, `schemas.ts`, `queries.ts`, and tests. Routes stay thin and only compose features.
- **Dates:** use plain `YYYY-MM-DD` strings on the client and `@db.Date` in the DB, to avoid time zone bugs.

## Security: no data leaking between users
This is the most important requirement.
1. **Auth on every function:** every server function starts with `requireUser()`, which reads the better-auth session and throws if there is none. No function accepts a `userId` from the client.
2. **Scoped queries:** every Prisma query has `userId: session.user.id` in its `where`. For updates and deletes use `updateMany` or `deleteMany` with `{ id, userId }` and check that the count is 1. Never use `update({ where: { id } })` alone.
3. **Data-access layer:** all DB access lives in `server/*.repo.ts` files, and `userId` is a required first argument. Nothing else touches Prisma.
4. **S3 keys:** `users/{userId}/photos/{uuid}.{ext}`. The bucket is private and has no public URLs.
   - Upload: the server issues a presigned PUT only for the user's own prefix, with limited content type, size, and expiry.
   - View: the server issues a short-lived presigned GET, only after the DB confirms the photo belongs to the user.
   - Delete: the server checks ownership first.
5. **Client cache:** include the user ID in TanStack Query keys, and clear the whole cache on login and logout.
6. **Tests:** for every server function, a test creates users A and B and checks that B cannot read, update, delete, or sign URLs for A's data. A Playwright test repeats this in the UI.
7. **Optional later:** Postgres row-level security as defense in depth (Phase 7).

## Data model (Prisma)
- **Auth tables:** better-auth `User`, `Session`, `Account`, and `Verification`. Generate them with the better-auth CLI.
- **`UserSettings`:** `userId` (unique), `weightUnit` enum (`KG`, `LB`), default `KG`.
- **`Goal`:** `id`, `userId` (unique), `targetWeightKg`, `startWeightKg?`, `targetDate?`, timestamps.
- **`WeightEntry`:** `id`, `userId`, `date` (`@db.Date`), `weightKg` (Decimal 5,2), `note?`, timestamps. Add `@@unique([userId, date])` and `@@index([userId, date])`.
- **`Photo`:** `id`, `userId`, `s3Key`, `takenOn` (`@db.Date`), `weightEntryId?` (nullable FK, `onDelete: SetNull`), `contentType`, `sizeBytes`, timestamps. Add `@@index([userId, takenOn])`.
- All relations to `User` use `onDelete: Cascade`.
- Remove the `Todo` model and the demo routes.

## Phases and tasks

### Phase 0: Foundation
1. Make the first commit, `chore: initial scaffold`. Make sure `.env.local` is in `.gitignore`. Add `.env.example`.
2. Add `docker-compose.yml` with Postgres 17, MinIO, and a one-shot `mc` container that creates the private bucket. Use healthchecks and named volumes. Add npm scripts `infra:up` and `infra:down`.
3. Extend `src/env.ts` (t3-env) with `DATABASE_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, and `S3_FORCE_PATH_STYLE`. Test that bad values fail.
4. Set up Vitest, RTL, and jsdom, with a `test` script and a sample test. Add `.github/workflows/ci.yml` (check, test, build).
5. Remove the demo files (routes, `demo.*` components, `Todo`, faker seed). Clean up the Header. Update `.cursorrules` to npm.

### Phase 1: Auth (email and password) and multi-user
1. Confirm the better-auth Prisma tables and run a migration. Enable email and password auth.
2. Build `/login` and `/signup` with shadcn `Card`, `Input`, `Button`, and TanStack Form. Add form tests.
3. Write `requireUser()` in `src/lib/session.ts`, plus an `_authed` layout route that redirects to `/login`. Test both.
4. On logout and login, clear the Query cache. Test it.
5. Add test helpers `createTestUser()` and a DB reset helper for isolation tests.

### Phase 2: Units
1. Write `lib/units.ts` with `kgToLb`, `lbToKg`, `toDisplay(kg, unit)`, `fromDisplay(value, unit)`, and `formatWeight(kg, unit)`. Unit-test round trips, rounding, and zero or negative input.
2. Add the `UserSettings` model, repo, server functions (`get`, `update`), and isolation tests. Create default settings lazily on first read.
3. Add `useWeightUnit()` and a `UnitToggle` (shadcn `ToggleGroup`) in the user menu. Also offer the choice at signup. Test the toggle.

### Phase 3: Weight entries
1. Add the `WeightEntry` model and migrate.
2. Write `weights/schemas.ts`. The server schema takes kg only. The form converts lb to kg before submit. Weight must be 20 to 500 kg, and the date cannot be in the future.
3. Write `weights.repo.ts` (`list`, `create`, `update`, `remove`), all scoped by `userId`. Add integration tests including A-versus-B cases.
4. Write the server functions with `createServerFn`, zod validators, and `requireUser`. Add tests.
5. Write `queries.ts` (query keys with user ID, `queryOptions`, mutations with invalidation). Add tests.
6. Build `WeightForm` (shadcn `Calendar` and `Popover` date picker, a number input labelled with the user's unit, an optional note). It is reused for add and edit. Add component tests, including lb input.
7. **Quick add:** an "Add weight" button in the Header (shadcn `Dialog` on desktop, `Drawer` on mobile), plus a keyboard shortcut. The date defaults to today. If an entry exists for that date, ask "Update instead?". Test it.
8. Build `WeightTable` with TanStack Table. It has edit and delete actions, a delete confirmation (`AlertDialog`), and `sonner` toasts. Show weights in the user's unit. Add tests.

### Phase 4: Goal and progress
1. Write `goal.repo.ts` and server functions (`get`, `upsert`), with isolation tests. The goal is stored in kg.
2. Build `GoalForm` and a Goal dialog, using the user's unit. Show an empty-state prompt if there is no goal.
3. Write pure functions in `progress/calc.ts` and test them thoroughly: `remainingKg`, `percentComplete`, `currentWeight`, `weeklyTrend`, and `estimatedGoalDate`. Cover no entries, goal already reached, gaining versus losing, and goal above the start weight.
4. Build `StatsCards` (current, goal, remaining, % complete, trend) with a `Progress` bar. Show values in the user's unit.

### Phase 5: Photos and S3
1. Add the `Photo` model and migrate.
2. Write `lib/s3.ts` with `presignPut`, `presignGet`, and `deleteObject`. Build keys from the server-side `userId` only. Test with MinIO or a mocked client.
3. Write `photos.repo.ts` and server functions:
   - `requestUpload`: validates content type (jpeg, png, webp, heic) and size (at most about 10 MB), then returns a presigned PUT and a key.
   - `confirmUpload`: checks with `HeadObject` that the object exists and the key starts with the user's prefix, then creates the DB row.
   - `list`, `updateDate`, and `remove` (deletes the S3 object and the row).
   - Add isolation tests, including a forged key from user A being rejected for user B.
4. Build `PhotoUploader` (shadcn dropzone-style input, preview, progress). It uploads directly to S3 via the presigned URL and compresses on the client first (max about 1600 px). Add tests.
5. **Photo with a weight entry:** add an optional photo field to `WeightForm`. On submit, save the entry, then upload, then confirm and link the photo. If the upload fails, keep the weight entry and show an error toast with retry.
6. **Photo only:** add an "Add photo" button in the Header (a dropdown beside "Add weight") with a date picker defaulting to today.
7. Build the `/photos` `PhotoGallery` page with a grid, a `Dialog` lightbox, an edit-date action, and a delete action with confirmation. Use lazy loading and presigned GET URLs, cached for less than their expiry.
8. Set the MinIO bucket CORS config. Document the production S3 CORS settings.

### Phase 6: Dashboard and graph
1. Write the pure function `chart/buildSeries.ts`, which merges weights and photos by date. Unit-test it.
2. Build `WeightChart` with `ChartContainer` and a Recharts `LineChart`. Include a goal `ReferenceLine`, a time range selector (30 days, 90 days, 1 year, all), the user's unit, and an accessible label.
3. Add photo markers on days with photos. Clicking one opens a `PhotoDayDialog` showing that day's photos. Photo-only days sit at the nearest weight.
4. Assemble the `/` dashboard with `StatsCards`, `WeightChart`, recent entries, and a recent photos strip. Add loading skeletons and empty states.
5. Add route loaders with `ensureQueryData` for SSR prefetching.

### Phase 7: Polish and verification
1. Add error boundaries, a not-found route, and responsive checks. Do an accessibility pass.
2. Add i18n message keys for new strings through paraglide.
3. Write Playwright e2e tests:
   - Sign up, set a goal, add a weight, and see the chart update.
   - Switch to lb and check values and inputs.
   - Add a weight with a photo, and see the marker and the photo.
   - Add a photo only, edit its date, and delete it.
   - **Isolation:** two browser contexts, where B tries direct URLs and ID guessing against A's data and gets nothing.
4. Write the README: setup steps (`infra:up`, `db:migrate`, `dev`), env vars, architecture, and the security model.
5. Final security review: grep for any Prisma call outside `*.repo.ts`, check that no query is missing `userId`, check that the bucket has no public policy, and run `npm audit`.

### Optional later steps
- **Postgres row-level security:** add RLS policies on `WeightEntry`, `Goal`, `Photo`, and `UserSettings`. Set `app.user_id` per request in a transaction. Test that raw queries without it return nothing.
- **OAuth:** add Google or GitHub through better-auth, with tests.

## Notes for the junior developer
- Work in the order **schema, repo, server function, query hook, component, route**, and test each layer before moving on.
- Never write a Prisma query without `userId`. If you aren't sure, ask.
- Never convert units outside `lib/units.ts`.
- Keep components small. If one passes about 150 lines, split it.
- Run `npm run check && npm test` before each commit.
