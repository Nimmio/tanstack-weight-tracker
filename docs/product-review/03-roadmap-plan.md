# Roadmap Plan (Section 5 of the Product Review)

Audience: a junior developer. Source: `01-product-review.md`, section 5. Checked against the code and git history on 2026-12-16.

`02-fix-plan.md` (F1–F15) is already merged. This plan covers what is left on the roadmap, plus the M-items those steps depend on.

## 0. Status of the roadmap

| Roadmap item | Status | Note |
| --- | --- | --- |
| Now: F2, F3, F4, F9, F6 | Done | Merged in PR 1–3 |
| Now: F1 (be honest in the UI) | Done | `isEmailConfigured()` returns `false`; UI says so |
| Now: M1 (ship real email) | **Open** | Plan A below. Needs decision D1 |
| Next: F5 (regression trend) | Done | `weeklyTrend` uses linear regression |
| Next: M4 (7-day average line on chart) | **Open** | Plan B |
| Next: F7 (goal reached) | Done | Banner and actions merged |
| Next: M3 PWA | **Open** | Plan C |
| Next: M2 reminders | **Open** | Plan D (needs A and C) |
| Next: M6 CSV import | **Open** | Plan E |
| Next: F8, F10 | Done | Merged in PR 5 and 6 |
| Later: F14 | Done | Merged in PR 7 |
| Later: M7, M12, M8, M9, M10, M11, M13, M18 | **Open** | Plans F–M |
| Won't do: M14, M15, M16, M17, M19 | Parked | Section N lists the revisit trigger |

## 1. Before you start

### Working rules (apply to every plan)
- **Modular:** one small unit per commit. A unit is: pure logic, or one server function, or one component. Never mix data model, server and UI in one commit.
- **Tests first:** write the failing test, then the code. Every plan lists the tests to write. A sibling `*.test.ts(x)` goes next to each file.
- **Commits:** conventional style, as in `git log`: `feat(scope): short summary (ID)`. Run `npm run check`, `npm run typecheck` and `npm test` before each commit.
- **Branches:** one branch and one PR per plan (`feat/m4-trend-line`). Merge only when the plan's acceptance list is green.
- **Comments:** JSDoc on every exported function (`@param`, `@returns`), like `src/features/progress/calc.ts`. Add an inline comment only when the reason is not obvious from the code. Do not narrate what the code does.
- **i18n:** all user text uses `m.<key>()` from `#/paraglide/messages`. Add keys to **both** `messages/en.json` and `messages/de.json`. Never edit `src/paraglide/` by hand.
- **Units:** store kg. Convert only at the UI edge with `toDisplay` and `unitSymbol` from `#/lib/units`.
- **Dates:** plain `YYYY-MM-DD` strings. Use `#/lib/dates`, never local `Date` math.
- **Security:** every server function checks the session and scopes queries by `userId`. Add a cross-user test for each new data path. Validate input with Zod in `schemas.ts`.
- **Migrations:** `npm run db:migrate` creates a migration. Commit the migration separately. Never edit a merged migration.
- **Best practices:** keep functions small and pure where possible, no `any`, handle error and empty states, keep touch targets at 40px, and run the axe e2e check on new screens.

### Decisions needed from the owner (do not guess)
| # | Question | Blocks |
| --- | --- | --- |
| D1 | Email provider: SMTP, Resend, or both? | A, D (email channel), M-items using email |
| D2 | Is the app single-household or multi-user hosted? (review Q1) | A, J |
| D3 | Do reminders go by email, web push, or both? | D |
| D4 | Should CSV import overwrite existing dates or skip them? Default: skip and report. | E |
| D5 | Should photos be bundled in the full export (size)? Default: ZIP with photos, streamed. | K |
| D6 | Goal phases: one active goal plus history, or a timeline? Default: one active plus history. | M |

If a decision is missing, take the stated default, and write it in the PR description.

### Recommended order
| Order | Plan | Size | Why here |
| --- | --- | --- | --- |
| 1 | A: Email delivery (M1) | S | Unblocks password reset (S1 follow-up) and reminders |
| 2 | B: Trend line (M4) | S | Small, high value, no dependencies |
| 3 | C: PWA (M3) | S | Needed for push reminders |
| 4 | D: Reminders (M2) | M | Needs A and C |
| 5 | E: CSV import (M6) | M | Independent |
| 6 | F: Streaks (M7) | S | Uses existing entries |
| 7 | G: Height and BMI (M8) | S | Small schema change |
| 8 | H: Account basics (M10) | M | Needs A |
| 9 | I: Weekly summary (M12) | M | Needs A, F |
| 10 | J: Full export (M11) | M | Independent |
| 11 | K: Body measurements (M9) | M | After G |
| 12 | L: Photo tags (M13) | M | Schema change on `Photo` |
| 13 | M: Goal phases (M18) | M | Schema change on `Goal`, do last |

---

## Now

## Plan A: Email delivery (M1, closes the F1 follow-up)

**Goal:** password reset and verification emails really get sent.
**Value:** high. **Size:** S. **Blocked by:** D1.

**Verified:** `src/lib/email.ts` has `isEmailConfigured()` hard-coded to `false`, and `sendEmail()` only logs. `src/env.ts` already has `EMAIL_DEBUG_LOG` and `REQUIRE_EMAIL_VERIFICATION`. The forgot-password UI reads `isEmailConfigured()` through a server function.

**Steps (one commit each)**
1. `chore(deps): add email client` - add `nodemailer` (SMTP) or `resend` per D1.
2. `feat(env): add email settings (M1)` - in `src/env.ts` add optional `EMAIL_FROM`, `SMTP_URL` (or `RESEND_API_KEY`). Add a Zod refine: if one provider setting is present, `EMAIL_FROM` is required. Document in `README.md` and the docker compose files. Test in `src/env.test.ts`.
3. `feat(email): add provider transport (M1)` - in `src/lib/email.ts`, build the transport lazily. Make `isEmailConfigured()` return true when settings exist. `sendEmail()` sends with the provider and throws a typed error on failure. Keep the rule: **never log token URLs**.
4. `test(email): cover configured and unconfigured paths` - mock the transport. Assert: sends when configured, logs a redacted line when not, never logs the body.
5. `feat(auth): send reset mail only when configured` - check the Better Auth hooks in `src/lib/auth.ts`. Make sure a send failure does not reveal whether the email exists (same response either way).
6. `docs(email): document setup and the admin reset fallback` - keep `npm run user:reset-link` documented as the fallback.

**Tests:** unit tests for `email.ts`, `env.test.ts` cases, one integration test that requests a reset and checks the mock transport received it. Update the forgot-password component test: no "ask your admin" notice when configured.

**Acceptance**
- [ ] With email settings, a reset mail arrives with a working link.
- [ ] Without them, the UI still shows the honest notice.
- [ ] No token appears in any log.
- [ ] The response time and text are the same for known and unknown emails.

**Risks:** mail landing in spam (document SPF/DKIM). **Rollback:** unset the env vars.

---

## Next

## Plan B: 7-day average line on the chart (M4)

**Goal:** show a smoothed line so daily noise does not hide real progress.
**Value:** high. **Size:** S. **Blocked by:** nothing.

**Verified:** `src/features/chart/buildSeries.ts` builds `ChartPoint`s; `WeightChart.tsx` renders them. `calc.ts` already has the regression `weeklyTrend`; the moving average does not exist yet.

**Steps**
1. `feat(chart): add moving average helper (M4)` - add `movingAverage(points, windowDays = 7)` to `src/features/progress/calc.ts` (or a new `src/features/chart/smooth.ts`). Average the entries in the last 7 calendar days up to each point's date. Return `null` until there are at least 3 points in the window. Pure function.
2. `feat(chart): include the average in the series` - extend `ChartPoint` with `avgKg: number | null`. Update `buildSeries.ts`.
3. `feat(chart): draw the average line` - in `WeightChart.tsx` add a second `Line` (thicker, theme color) and make the raw dots lighter. Convert with `toDisplay`.
4. `feat(chart): add a toggle and tooltip row` - a "7-day average" switch that remembers its state in `localStorage`. Show the value in `WeightTooltip.tsx`. Add `m.chart_average*` keys in EN and DE.
5. Update the screen-reader summary of the chart to mention the average.

**Tests:** `movingAverage` table tests (empty, 1 point, gaps, window edges, minimum points). Update `buildSeries.test.ts`, `WeightChart.test.tsx` (line renders, toggle hides it), `WeightTooltip.test.tsx`.

**Acceptance**
- [ ] The line appears only with enough data.
- [ ] Toggle works and persists.
- [ ] Values respect kg/lb.
- [ ] Axe e2e check still passes.

**Risk:** chart perf with many points; keep it O(n) with a sliding window.

---

## Plan C: Installable PWA (M3)

**Goal:** the app can be installed on a phone and the shell loads offline.
**Value:** high. **Size:** S. **Blocked by:** nothing.

**Verified:** `src/routes/__root.tsx` only links `apple-touch-icon.png`. `public/` has `favicon.svg` and the apple icon only. No manifest and no service worker.

**Steps**
1. `feat(pwa): add web manifest and icons` - `public/manifest.webmanifest` with name, `display: standalone`, `start_url: "/"`, theme and background colors, and 192/512 px icons (plus a maskable one). Link it in `__root.tsx` `head()` and add `theme-color`.
2. `feat(pwa): add service worker` - a minimal `public/sw.js`: cache the static assets (build output) with cache-first, use network-first for navigations, **never cache** `/api/*`, server functions, or signed photo URLs (privacy and auth).
3. `feat(pwa): register the service worker` - a small client-only hook that registers in production only. Skip on dev.
4. `feat(pwa): add an offline fallback page` - a static page shown when a navigation fails.
5. `docs(pwa): note install steps and the cache rules`.

**Tests:** unit-test the cache-rule function if you extract it (`isCacheable(url)`): `/api` and photos return false. e2e: manifest is served and valid JSON. Manual: Lighthouse PWA check, and install on a real Android and iOS device.

**Acceptance**
- [ ] Lighthouse reports "installable".
- [ ] Offline navigation shows the fallback, not a browser error.
- [ ] No authenticated data is stored by the service worker.
- [ ] A logged-out user and a logged-in user never see each other's cached pages (cache only static assets).

**Risk:** stale cache after a deploy. Version the cache name and delete old caches on `activate`. **Rollback:** ship a `sw.js` that unregisters itself.

---

## Plan D: Reminders (M2)

**Goal:** bring users back to log their weight.
**Value:** high. **Size:** M. **Blocked by:** A, C, D2, D3.

**Verified:** there is no scheduler, no notification table, and `UserSettings` only has `weightUnit`.

**Steps**
1. `feat(db): add reminder settings (M2)` - new model `ReminderSetting` (`userId` unique, `enabled`, `timeOfDay` as `HH:mm`, `weekdays` int bitmask or array, `timezone`, `channel`, `lastSentOn` Date, timestamps). Separate commit for the migration.
2. `feat(reminders): add due-check logic` - pure `isReminderDue(setting, now, hasEntryToday)` in `src/features/reminders/due.ts`. Respect the user's timezone, the weekday set, and skip when today's weight exists or `lastSentOn` is today.
3. `feat(reminders): add schemas and server functions` - `getReminder` and `saveReminder` with Zod (valid time and timezone).
4. `feat(reminders): add settings UI` - a card on `settings.tsx`: enable switch, time, weekdays. Explain what happens when email is not configured.
5. `feat(reminders): add a worker endpoint` - a protected route (for example `/api/cron/reminders`, secured with a `CRON_SECRET` header) that finds due users and sends. Use `sendEmail` (A). Mark `lastSentOn` in a transaction to avoid double sends.
6. `feat(reminders): add web push (optional, D3)` - VAPID keys in env, a `PushSubscription` model, subscribe from the PWA, and send with the `web-push` package. Delete subscriptions that return 404/410.
7. `docs(reminders): explain cron setup` - a compose `cron` example or an external scheduler hitting the endpoint every 5 minutes.

**Tests:** table tests for `isReminderDue` (timezones, DST, weekday off, already logged). Repo and service tests. Integration: the endpoint rejects a missing secret and sends once for a due user. Component test for the settings card.

**Acceptance**
- [ ] A due user gets exactly one reminder per day.
- [ ] No reminder if a weight is already logged today.
- [ ] The endpoint is unusable without the secret.
- [ ] A user can turn reminders off with one switch, and an unsubscribe link works in email.

**Risks:** DST and timezone bugs (the main reason for the pure function and tests); privacy of the push endpoint data.

---

## Plan E: CSV import (M6)

**Goal:** people bring their history from spreadsheets and other apps.
**Value:** high. **Size:** M. **Blocked by:** D4.

**Verified:** `src/lib/csv.ts` has `buildCsv` and `downloadCsv` only (export). The weights repo has a unique `(userId, date)` constraint and the weight range is 20–500 kg (`weights/schemas.ts`).

**Steps**
1. `feat(csv): add a parser (M6)` - `parseCsv(text)` in `src/lib/csv.ts`: handle quotes, commas and semicolons, a BOM, and CRLF. Strip the formula-guard prefix that export adds (a leading `'`). Pure.
2. `feat(weights): add row validation` - `src/features/weights/import.ts`: map the header (`date`, `weight`, `note`; accept the export's own headers), parse dates as ISO or `DD.MM.YYYY`/`MM/DD/YYYY` only when unambiguous, parse a decimal comma, apply the unit chosen by the user (kg or lb, convert to kg), and validate each row with the existing weight schema. Return `{ valid, errors: [{ line, reason }] }`.
3. `feat(weights): add the bulk upsert repo function` - insert in one transaction, skip or update existing dates per D4, and report counts `{ created, skipped, updated }`. Cap rows at 5,000 and body size.
4. `feat(weights): add the import server function` - session check, rate limit (see `lib/rate-limit.ts`), Zod input.
5. `feat(weights): add the import UI` - on the History or Settings page: file picker, unit select, preview of the first rows and the error list, a confirm button, and a result summary. All strings in EN and DE.
6. Invalidate the weights query on success.

**Tests:** parser tests (quotes, separators, BOM, injection prefix). Validation tests (bad date, out-of-range weight, duplicates inside the file). Repo test for counts. Round-trip test: export, then import, and the data matches. Cross-user isolation test. Component test of the flow.

**Acceptance**
- [ ] A file exported by this app imports without errors.
- [ ] Bad rows are listed with their line numbers, and good rows still import.
- [ ] Nothing is written before the user confirms.
- [ ] Large and malformed files fail with a clear message, not a crash.

**Risk:** date ambiguity. Reject ambiguous formats and ask the user to choose one explicitly.

---

## Later

## Plan F: Streaks and consistency (M7)

**Goal:** a light motivation signal. **Value:** M. **Size:** S.

**Steps**
1. `feat(progress): add streak helpers (M7)` - in a new `src/features/progress/streak.ts`: `currentStreak(dates, today)` (consecutive days, today may be pending without breaking the streak), `longestStreak(dates)`, `weeklyConsistency(dates, today)` (days logged in the last 7). Pure, using `#/lib/dates`.
2. `feat(dashboard): show a streak card` - small card on `StatsCards.tsx` or the dashboard. Hide it with fewer than 2 entries.
3. Add i18n keys (use plural-safe wording).

**Tests:** table tests (gaps, today missing, duplicates, one entry). A component test for the card.
**Acceptance:** [ ] Today not yet logged does not reset the streak. [ ] No streak shown for new users.
**Note:** keep the wording kind. Do not shame users for a broken streak.

## Plan G: Height and BMI (M8, optional)

**Steps**
1. `feat(db): add optional heightCm to UserSettings` (migration commit).
2. `feat(settings): add a height field` - store cm; display cm or ft/in per the unit setting. Validate 100–250 cm.
3. `feat(progress): add a bmi helper` - `bmi(weightKg, heightCm)` with one decimal and a category label. State clearly that BMI is only an estimate.
4. `feat(dashboard): show BMI only when height is set`.

**Tests:** `bmi` table tests, schema tests, component tests (hidden without height). **Acceptance:** [ ] Fully optional. [ ] Existing users see no change.

## Plan H: Account basics (M10)

**Blocked by:** A. **Size:** M.

**Verified:** only name edit and account delete exist in `settings`.

**Steps**
1. `feat(auth): add change password` - use the Better Auth API; require the current password; option to sign out other sessions. Schema and rate limit.
2. `feat(auth): add change email` - send a confirmation to the new address (needs A). Keep the old email until confirmed.
3. `feat(auth): list active sessions` - show device, last used, and a "current" badge; add "sign out" per session and "sign out all others".
4. UI cards on `settings.tsx`, with EN and DE text.

**Tests:** service tests for each flow, wrong-password cases, a cross-user test (cannot revoke another user's session), and an e2e happy path.
**Acceptance:** [ ] Re-auth required for password and email changes. [ ] Revoked sessions stop working immediately.

## Plan I: Weekly summary (M12)

**Blocked by:** A, D (reuses the cron endpoint), F. **Size:** M.

**Steps**
1. `feat(summary): add a summary calculator` - pure `weekSummary(entries, goal, weekStart)`: start and end weight, change, average, entries logged, streak, and goal progress. Test it heavily.
2. `feat(summary): add an in-app card` - "Last week" on the dashboard, shown on Mondays or when unread.
3. `feat(summary): add an email template and opt-in setting` - plain-text email, off by default, with an unsubscribe link. Send from the same worker as D.

**Acceptance:** [ ] Weeks with no data are skipped. [ ] Units follow the user's setting. [ ] Opt-in only.

## Plan J: Full data export (M11)

**Size:** M. **Blocked by:** D5.

**Verified:** only weights are exported as CSV (`WeightTable.tsx` using `downloadCsv`).

**Steps**
1. `feat(export): add an export service` - gather weights, goal, settings, and photo metadata as JSON, plus a weights CSV.
2. `feat(export): stream a ZIP with photos` - a server route that reads photos from S3 one at a time (`lib/s3.ts`) and streams a ZIP so memory stays flat. Add a size cap and a rate limit (for example one per hour).
3. `feat(settings): add a "Download all my data" button`.

**Tests:** service test for the JSON shape, a test that only the caller's photos are included, and a test with a mocked S3.
**Acceptance:** [ ] Contains every user-owned record. [ ] No other user's data. [ ] Does not time out on a large library (streams).

## Plan K: Body measurements (M9)

**Blocked by:** G done (patterns reused). **Size:** M.

**Steps**
1. `feat(db): add Measurement model` - `userId`, `date`, `type` (enum: WAIST, BODY_FAT, ...), `value`, unique on `(userId, date, type)`. Migration commit.
2. Schemas, repo, service and server functions, following the layout of `src/features/weights/`.
3. A simple form and a small chart per type. Convert length units (cm/in) at the UI edge in `lib/units.ts`, with tests.
4. Include measurements in the full export (J).

**Acceptance:** [ ] Optional and separate from the weight flow. [ ] Cross-user tests pass.

## Plan L: Photo tags (M13)

**Steps**
1. `feat(db): add Photo.angle enum (FRONT, SIDE, BACK) and an optional note` (nullable, so old photos still work).
2. Update the photo schema and the update server function; tests.
3. Add an angle selector to the upload and edit UIs, and an angle filter in `PhotoGallery.tsx`.
4. Use the angle in `PhotoCompare.tsx` to preselect matching angles.

**Acceptance:** [ ] Old photos show as "untagged". [ ] Compare defaults to the same angle.

## Plan M: Goal history and phases (M18)

**Blocked by:** D6. **Size:** M. Do last because it changes `Goal`, which `progress/calc.ts` and `StatsCards.tsx` depend on.

**Verified:** `Goal.userId` is `@unique`, so a user has exactly one goal.

**Steps**
1. `feat(db): allow many goals per user` - drop the unique on `userId`; add `type` (CUT, BULK, MAINTAIN), `status` (ACTIVE, DONE), `endedAt`. Migration backfills the existing goal as ACTIVE. Commit it alone and test the migration on a copy of real data.
2. Update the goal repo: `getActiveGoal`, `listGoals`, and "complete the current goal and start a new one" in one transaction. Keep the F7 "goal reached" actions working.
3. Update `calc.ts` callers so they take the active goal only (no behavior change; the existing tests must still pass).
4. UI: a "Goal history" list on the goal page. MAINTAIN type uses a target band, and wording avoids "on track" for loss only.
5. Show phase boundaries on the chart (reference lines).

**Acceptance:** [ ] Existing users keep their goal. [ ] Only one ACTIVE goal exists (enforce with a partial unique index or a transaction check). [ ] Old goals are viewable.

**Rollback:** the migration is additive except for the dropped unique, so keep a down-script that restores it only when each user has one goal.

---

## Won't do now (N)

Do not build these. Revisit only on the trigger shown.

| Item | Revisit when |
| --- | --- |
| M15 health integrations | CSV import (E) and the PWA (C) show real demand |
| M14 multiple readings per day | Users report it more than a few times; needs a data model redesign |
| M16 more languages | A contributor offers translations (Paraglide makes it a new JSON file) |
| M17 share or report | The owner decides photos may be shared (review Q4) |
| M19 landing page | A public hosted version is planned (review Q2) |

## Definition of done (every plan)
- [ ] All steps committed in small commits with the conventional format.
- [ ] Tests written first and passing: `npm test`, plus `npm run test:e2e` for UI flows.
- [ ] `npm run check` and `npm run typecheck` clean.
- [ ] EN and DE strings present; no hard-coded text.
- [ ] Cross-user access test added for any new data.
- [ ] README or docs updated for any new env var or operations step.
- [ ] PR description lists the decisions taken (D-numbers) and any defaults used.
