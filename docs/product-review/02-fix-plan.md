# Fix Plan for Product Review Section 3 (F1–F15)

Audience: a junior developer. Source: `01-product-review.md`, section 3. Every item was checked against the code on 2026-12-16. Where the code differs from the review, a **Verified** note says so.

Out of scope: the missing features in section 4 (M-items). The few places where a fix touches one (F1 and M1, F5 and M4, F6 and M5) are called out.

## 0. Before you start

### Project conventions to follow
- **i18n:** user-visible text must use `m.<key>()` from `#/paraglide/messages`. Add every new key to **both** `messages/en.json` and `messages/de.json`. Do not edit `src/paraglide/` by hand (it is generated; run the dev/build step that regenerates it).
- **Units:** weights are stored in kg. Convert only at the UI edge with `toDisplay` and `unitSymbol` from `#/lib/units`.
- **Dates:** use the helpers in `#/lib/dates` (`todayIso`, `parseIsoDate`, `formatIsoDate`). Dates are plain `YYYY-MM-DD` strings, never local `Date` math.
- **Tests:** each component has a sibling `*.test.tsx`. Write the failing test first, then fix. Run `npm test` (check `package.json` for exact script names) and the e2e suite before opening a PR.
- **Style:** Biome (`biome.json`). Run the lint script before committing. Keep the JSDoc comments that the codebase uses on exported functions.
- **PR size:** one PR per group below. Do not mix groups.

### Decisions needed from the product owner (do not guess)
| # | Question | Blocks |
| --- | --- | --- |
| D1 | F1: ship real email delivery now (SMTP or Resend), or only make the UI honest? | F1 |
| D2 | F10: should deleting an entry delete its photos, or keep them? (Today they are kept, unlinked.) | F10 |
| D3 | F7: is gain and maintenance in scope, or loss only? Decides the "goal reached" wording. | F7 |
| D4 | F15: just explain the one-per-day rule, or support averaging two readings? | F15 |

If a decision is missing, do the "default" step in the item and leave a note in the PR.

### Recommended order
| PR | Items | Why together |
| --- | --- | --- |
| 1 | F2, F11 | Both are in `PhotoGallery.tsx` |
| 2 | F3, F9 | Both are navigation chrome (`Header.tsx`, `MobileTabBar.tsx`) |
| 3 | F4, F6, F7, F5 | All are in `StatsCards.tsx` and `calc.ts` |
| 4 | F1 | Auth, needs D1 |
| 5 | F8, F12 | i18n and settings |
| 6 | F10 | Needs D2, touches the data flow |
| 7 | F13, F14, F15 | Chart, photos and form polish |

Order by severity within a PR: S1 (F1) is the most urgent but is blocked by D1. Start with the S2 items in PR 1–3 while waiting.

---

## PR 1: Photo gallery

### F2 (S2): Arrow keys are captured while editing a photo date
**Goal:** the user can move the text cursor in the date field with Left/Right without the photo changing.

**Verified:** `src/features/photos/components/PhotoGallery.tsx` lines ~96–111. A `window` `keydown` listener calls `preventDefault()` and `step()` for every ArrowLeft/ArrowRight. `editingDate` state exists (line 53) but is not used by the listener.

**Steps**
1. In the `useEffect` at ~line 96, add a guard at the top of `onKeyDown`:
   ```ts
   const target = event.target as HTMLElement | null;
   if (editingDate || target?.closest("input, textarea, select, [contenteditable]")) {
     return;
   }
   ```
2. Add `editingDate` to the effect's dependency array.
3. Do this **before** F11, because F11 may change which element receives focus.

**Tests**
- Add to the `PhotoGallery` test file (create one if missing): open the lightbox, click "edit date", press ArrowRight inside the field, and assert the displayed photo did **not** change. Then close the editor and assert ArrowRight does change the photo.

**Acceptance**
- [ ] Arrow keys move the cursor in the date field.
- [ ] Arrow keys still navigate photos when not editing.
- [ ] Escape still closes the lightbox.

**Size:** S. **Risk:** low.

### F11 (S3): Gallery uses a native date input
**Goal:** the gallery date editor looks and behaves like the other forms.

**Verified:** the editor is around lines 244+ of `PhotoGallery.tsx`. `src/components/DatePickerField.tsx` is the shared component used by `WeightForm.tsx`.

**Steps**
1. Read `DatePickerField.tsx` and see how `WeightForm.tsx` uses it (props, `id`, label).
2. Replace the `<input type="date">` with `DatePickerField`, keeping `dateValue` / `setDateValue` and the existing save and cancel handlers.
3. The picker opens a popover. Check it works inside the lightbox (z-index and focus trap). If the popover is clipped, fix the `z-index` on the popover content, not the lightbox.
4. Re-check the F2 guard still works. The date picker's own keyboard handling must not trigger `step()`. Extend the guard to ignore events from `[role="dialog"]` popovers if needed.

**Tests:** update the gallery test to select a date via the picker. Run the e2e photo test.

**Acceptance**
- [ ] Same look as the weight form picker on desktop and mobile widths.
- [ ] Saving the date still updates the photo (`takenOn`).

**Size:** S–M. **Risk:** focus handling inside the lightbox.

---

## PR 2: Navigation chrome

### F9 (S3): Public pages show app navigation
**Goal:** `/login`, `/signup`, `/forgot-password`, `/reset-password` show no tab bar and no logged-in header navigation.

**Verified:** `MobileTabBar.tsx` line ~19 and `Header.tsx` line 18 both hard-code `/login` and `/signup`.

**Steps**
1. Create `src/lib/routes.ts`:
   ```ts
   const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password", "/reset-password"];
   /** Returns true for pages that are visible when logged out. */
   export function isPublicPath(pathname: string): boolean {
     return PUBLIC_PATHS.includes(pathname);
   }
   ```
2. Use it in both `MobileTabBar.tsx` and `Header.tsx` (rename `isAuthPage` to `isPublic`).
3. Add `src/lib/routes.test.ts` with a test per path, plus `/` and `/history` returning false.

**Tests:** extend `MobileTabBar.test.tsx` to cover `/forgot-password` (renders nothing).

**Acceptance**
- [ ] No tab bar on the four public pages.
- [ ] Header on those pages has no app links, and either no "Sign in" button on the login page or one that makes sense (check with the product owner if unsure).

**Size:** S. **Risk:** low.

### F3 (S2): History is hidden
**Goal:** History is one tap or click away on every screen.

**Verified:** `/history` exists (`src/routes/_authed/history.tsx`). `Header.tsx` has links around lines 36–49, and `MobileTabBar.tsx` has two tabs plus the centre Add action.

**Steps**
1. In `Header.tsx`, add a `Link to="/history"` next to the existing Dashboard and Photos links, copying their class names and `activeProps`. Label: reuse the existing `history` message key (grep `messages/en.json`), or add one.
2. In `MobileTabBar.tsx`, add a History tab. The layout is `Dashboard | Add | Photos` today. Make it `Dashboard | History | Add | Photos | ...`. Four tabs plus Add fit in `max-w-md` at `min-w-16`, but check at 320px width. If it is too tight, use `Dashboard | Add | History | Photos` and reduce horizontal padding on `itemClass`. Use the `History` or `ListOrdered` icon from `lucide-react`.
3. Keep the small "History" link in Recent entries (harmless, a shortcut).

**Tests:** extend `MobileTabBar.test.tsx` (History link has `href="/history"`) and the header test. Add an e2e assertion that History is reachable from the dashboard without opening the menu.

**Acceptance**
- [ ] History is in the header (desktop) and tab bar (mobile).
- [ ] The active state highlights correctly.
- [ ] No horizontal overflow at 320px.

**Size:** S. **Risk:** mobile layout.

---

## PR 3: Stats and progress

Do F4, then F6, then F7, then F5. They share `StatsCards.tsx`, so keep this in one PR with one commit per item.

### F4 (S2): Progress card shows 0% with no goal
**Verified:** `StatsCards.tsx` line ~57 defaults `percent` to 0, and the last `StatCard` (about line 187) is always rendered.

**Steps**
1. Render the Progress card only when `goal` exists. When there is no goal, render a small card with the text "Set a goal to track progress" and a `Link` to wherever the goal form lives (check `Dashboard.tsx` for the goal form location, likely the dashboard itself or a dialog).
2. Add message keys `set_goal_prompt` and `set_goal_action` in EN and DE.
3. Remove the `: 0` fallback: compute `percent` as `number | null`.

**Tests:** in `StatsCards.test.tsx`, assert that with `goal={null}` there is no "0%" text and there is a call to action.

**Acceptance**
- [ ] No "0%" without a goal.
- [ ] The call to action leads to goal setup.

**Size:** S.

### F6 (S2): Show the goal ETA
**Verified:** `estimatedGoalDate()` in `src/features/progress/calc.ts` is implemented and tested but unused in the UI.

**Steps**
1. Import `estimatedGoalDate` in `StatsCards.tsx` and compute `eta = effectiveGoal ? estimatedGoalDate(points, effectiveGoal) : null`.
2. Show it as a hint on the Goal card (append to `goalHint`) or on the Progress card: `m.estimated_goal_date({ date: formatDate(eta, "long") })`. Show nothing when `eta` is null.
3. Add the message key in EN and DE.
4. If F5 changes `weeklyTrend`, the ETA improves automatically.

**Tests:** `StatsCards.test.tsx` with a downward trend toward the goal shows an ETA. Flat or wrong-direction trend shows none.

**Acceptance**
- [ ] ETA shows only when the trend points toward the target.
- [ ] Date is formatted per language.

**Size:** S.

### F7 (S2): Goal reached state
**Needs D3** (wording). Default: neutral wording ("Goal reached") that works for loss, gain and maintenance.

**Steps**
1. Add `isGoalReached(currentKg, goal)` in `calc.ts`: true when `remainingKg(...) === 0`. Note `remainingKg` clamps, so `0` also means "passed the target". Treat that as reached.
2. Add a JSDoc comment and tests in `calc.test.ts` (loss goal, gain goal, exactly on target, not reached).
3. In `StatsCards.tsx`, when reached, show a "Goal reached 🎉" banner in the Progress card with two actions: "Set a new goal" (opens the goal form) and "Maintain current weight" (sets the target to the current weight; this is a goal update through the existing goal mutation, so check `features/goal` for the hook).
4. Do not show the ETA when reached.
5. Add message keys in EN and DE.

**Acceptance**
- [ ] Reached goal shows the banner and both actions work.
- [ ] Not-reached goals are unchanged.

**Size:** M. **Risk:** the "maintain" action must not break `percentComplete` when start equals target (see `calc.ts`; it returns 100 when current equals target, which is fine).

### F5 (S2): Weekly trend is unstable
**Verified:** `weeklyTrend` in `calc.ts` uses last minus first within 28 days.

**Steps**
1. Replace it with a least-squares linear regression over the points in the window, with `x` = days since the first point and `y` = weight. Slope times 7 gives kg/week.
   ```ts
   const n = points.length;
   const xs = points.map((p) => daysBetween(first.date, p.date));
   const ys = points.map((p) => p.weightKg);
   const meanX = sum(xs) / n;
   const meanY = sum(ys) / n;
   const slope = sum(xs.map((x, i) => (x - meanX) * (ys[i] - meanY))) /
                 sum(xs.map((x) => (x - meanX) ** 2));
   return slope * 7;
   ```
2. Add minimum requirements: at least 3 points and a span of at least 7 days; otherwise return `null` (the UI already shows "not enough data").
3. Guard against division by zero (all points on the same day).
4. Update `calc.test.ts`: keep the old tests that still make sense, and add (a) a noisy series with one outlier where the old method fails and the new one stays close to the true slope, (b) two points only returns null, (c) a series spanning under 7 days returns null.
5. Check `estimatedGoalDate` tests still pass; update expected values if the maths changed.
6. Layout note from the review (Goal and Remaining cards side by side with no relation): optional, small. Put the Remaining value in the Goal card's hint, or group them under one heading. Skip if the owner has not asked.

**Acceptance**
- [ ] One outlier no longer flips "on track".
- [ ] Fewer than 3 points or a span under 7 days shows "not enough data".

**Size:** M. **Risk:** the number changes for existing users, so mention it in the PR description.

---

## PR 4: F1 (S1) Password reset without email

**Needs D1.**

**Verified:** `src/lib/email.ts` logs `message was not sent` in production unless `EMAIL_DEBUG_LOG` is set. `README.md` documents `npm run user:reset-link`. The UI is `src/routes/forgot-password.tsx`.

**Path A: ship email (M1, preferred)**
1. Add env vars to `src/env.ts` (validated), for example `SMTP_URL` and `EMAIL_FROM`, or `RESEND_API_KEY`. Make them optional so self-hosters without email still start.
2. In `sendEmail`, when a provider is configured, send the message; otherwise keep the current logging. Never log token URLs.
3. Add `nodemailer` (SMTP) or the Resend SDK. Mock it in tests.
4. Document the variables in the README environment table and `docker-compose*.yml`.
5. Expose `emailEnabled` to the client (a boolean through a loader or server function, never the secrets).

**Path B: honest UI (do this regardless, it is the fallback)**
1. If email is **not** configured, the forgot-password page shows a notice: "Email is not set up on this server. Ask the administrator to run `npm run user:reset-link`." Replace the "we sent you a link" promise in that case.
2. Add message keys in EN and DE.
3. Add an "Admin recovery" section in the README (it partly exists; add a step-by-step).

**Tests:** unit test `sendEmail` with and without a provider (mocked). Component test for the forgot-password page in both states. Check the existing rate-limit and auth tests still pass.

**Acceptance**
- [ ] With no provider, the page does not claim an email was sent.
- [ ] With a provider, a reset mail arrives and the link works.
- [ ] No token URL appears in logs.

**Size:** S (path B), M (path A). **Risk:** secrets handling.

---

## PR 5: i18n and settings

### F8 (S3): Hard-coded English
**Verified places:**
- `WeightTable.tsx:336` `submitLabel="Update entry"` (tests also look for this text; update them).
- `routes/_authed/*.tsx` `head:` titles (e.g. `"History · Weight Tracker"`).
- `MobileTabBar.tsx` `aria-label="Primary"` (and the same in `Header.tsx`).
- `LoginForm.tsx:52` `"Unable to sign in"` fallback.
- Zod messages in `src/features/*/schemas.ts`.

**Steps**
1. For each string, add a key to `messages/en.json` and `messages/de.json` (for example `update_entry`, `nav_primary`, `unable_sign_in`, `title_history`).
2. Replace the literals with `m.key()`. For route titles, `head` runs outside React, so call `m.title_history()` inside `head: () => ({ meta: [{ title: m.title_history() }] })`. Check that the locale is correct at that time; if not, set the title in the component with an effect instead.
3. For Zod: grep the existing error mapper (search `schemas.ts` consumers for "mapper"). Do not translate inside the schema; add the new messages to the mapper's key table.
4. Update tests that look for "Update entry" to use `m.update_entry()` or the English text via the test locale.
5. Add a test that switches to `de` and asserts no English fallbacks for the changed elements.

**Acceptance**
- [ ] With the language set to German, none of the listed strings appear in English.
- [ ] `grep -rn '"Update entry"\|aria-label="Primary"' src` returns nothing.

**Size:** M (many small edits). **Risk:** tests that match on English text.

### F12 (S3): Settings name save
**Verified:** `settings.tsx:69` `saveName` calls `authClient.updateUser({ name })` with no validation or pending state.

**Steps**
1. Add `nameSchema` in `src/features/settings/schemas.ts`: trimmed, min 1, max 80 (check the auth signup schema for an existing max and reuse it).
2. In `saveName`, trim and validate first, show the error under the input (`aria-invalid`, `aria-describedby`), and return early.
3. Add `const [saving, setSaving] = useState(false)`; set it around the await; disable the button and show a pending label while true.
4. Optional: apply a short "Saved" toast for language and theme changes. A simple `toast.success(m.saved())` in their handlers is enough.

**Tests:** empty and whitespace-only names are rejected; the button is disabled while saving; a successful save shows the toast.

**Acceptance**
- [ ] Empty name cannot be saved.
- [ ] The button is disabled while saving.

**Size:** S.

---

## PR 6: F10 (S3) Undo and photo links

**Needs D2.**

**Verified (this resolves the review's "verify"):** `prisma/schema.prisma` has `Photo.weightEntry ... onDelete: SetNull`. So deleting an entry **keeps** the photos and sets `weightEntryId` to null. Undo (`WeightTable.tsx` `handleDelete`, ~line 76) calls `createWeight`, which makes a new entry with a new id. The photos are never re-linked.

**Steps**
1. Write a failing integration test first: create an entry with a photo, delete the entry, undo, and assert the photo's `weightEntryId` equals the new entry's id.
2. Default fix (no schema change), pick one:
   - **Re-link on undo:** after `createWeight` returns the new entry, call a new server function `relinkPhotos({ photoIds, weightEntryId })` in `photos.repo.ts`. Capture the photo ids before deleting (`usePhotos()` data filtered by `weightEntryId === entry.id`). The repo must scope by `userId`, like the existing functions at `photos.repo.ts:188`.
   - **Or soft delete:** add `deletedAt` to `WeightEntry`, filter it from every query, and make undo clear it. Larger and needs a migration; only do this if D2 says to keep ids stable.
3. If D2 says deleting an entry should delete its photos, change to `onDelete: Cascade` in a migration, remove the stored files from the bucket in the delete path, and show a confirmation naming the photos. Undo then cannot restore them, so drop Undo when photos exist.

**Acceptance**
- [ ] After undo, the photo shows on the restored entry's day.
- [ ] Cross-user isolation tests still pass.

**Size:** M. **Risk:** data model and the bucket.

---

## PR 7: Chart, compare, entry limits

### F13 (S3): Chart tooltip and axis
**Verified:** `WeightChart.tsx` lines ~120–125 use `Math.floor(min - 1)` and `Math.ceil(max + 1)`; the tooltip (line ~215) uses the default `ChartTooltipContent`. Check whether the chart data includes `note`.

**Steps**
1. Make sure each chart point carries `note`. Use `ChartTooltipContent`'s `formatter` or a custom `content` to render the note under the value (truncate to about 80 characters).
2. Y domain: replace `±1` with padding proportional to the range, for example `pad = Math.max(0.5, (max - min) * 0.15)`, then round to one decimal. Keep the goal line included in the range.
3. When fewer than 3 points are in the range, show a hint under the chart: `m.chart_not_enough_data()`.

**Tests:** extend `WeightChart.test.tsx` (hint shown with 1–2 points; domain is tighter for a narrow range). Check the screen-reader summary still works.

**Acceptance**
- [ ] A 2 kg range fills most of the chart height.
- [ ] The note appears in the tooltip when present.

**Size:** M.

### F14 (S3): Better compare dialog
**Verified:** `PhotoCompare.tsx` has two selects and two images. A `Photo` has `takenOn`, but no weight, so weight must be looked up from entries by date.

**Steps**
1. Load entries with the existing weights query and build a `Map<date, weightKg>`.
2. Under each image show the date and the weight (converted with `toDisplay`). Between them show the difference and the number of days.
3. Add a second view: an overlay with a range slider that reveals the left or right image (CSS `clip-path` driven by a controlled `<input type="range">`). Add a toggle for "Side by side" or "Slider". Make the slider keyboard operable and give it an `aria-label`.
4. Handle a missing weight on a date: show "—" and no difference.

**Tests:** the delta is rendered; with no weight on one date there is no delta; the toggle switches views.

**Acceptance**
- [ ] Weights and delta are visible.
- [ ] The slider works with mouse, touch, and keyboard.

**Size:** M–L (the slider is the bulk). Split into two commits.

### F15 (S3): One entry per day is not explained
**Needs D4.** Default: explain, do not average.

**Steps**
1. In `WeightForm.tsx`, add helper text under the date field, e.g. `m.one_entry_per_day_hint()`: "One weigh-in per day. Adding again for the same day offers to update it."
2. Add the key in EN and DE. No schema change.
3. If D4 says average, that is a separate feature and should be planned on its own.

**Acceptance**
- [ ] The hint is visible in both add and edit forms and is translated.

**Size:** S.

---

## Definition of Done (every PR)
- [ ] Failing test written first, now passing; existing suites pass (unit, component, integration, e2e).
- [ ] Lint and type check pass.
- [ ] New text exists in both `en.json` and `de.json`.
- [ ] Checked by hand at desktop and 375px widths, in English and German, in light and dark theme.
- [ ] No accessibility regressions (e2e axe tests pass).
- [ ] PR description lists the item IDs (for example "Fixes F4, F6") and any decisions taken (D1–D4).
