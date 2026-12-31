# Weight Tracker: Product Review

Reviewed as senior product owner, from the source code (not a live click-through). Evidence column cites files under `src/`.

## 1. Executive summary

- The core loop works: add a weight, see stats and a chart, optionally attach a photo.
- Engineering quality is high: security, tests, accessibility checks, i18n, and kg-only storage are all done properly.
- The product is thin around the core. There are no reminders, no import, no installable app, and password reset is unusable for normal users.
- Navigation hides History, and a few features are built but never surfaced (goal ETA).
- **Verdict:** a solid, trustworthy v1 for a self-hoster. It is not yet a habit-forming product. Fix the S1/S2 items, then invest in retention (reminders, PWA, smoother trend).

## 2. What is good (keep and protect)

| Area | Why it works |
| --- | --- |
| First run | `WelcomeCard` puts a single autofocused weight input on an empty dashboard. Time to first value is seconds. |
| Safe deletes | Deleting an entry shows an Undo toast instead of a blocking confirm (`WeightTable.tsx`). Account delete needs a password. |
| Duplicate dates | Adding a weight for an existing date asks "update instead?" rather than failing or silently overwriting (`QuickAddWeight.tsx`). |
| Goal realism | `GoalForm` shows the required kg/week and warns above 1 kg/week. |
| Photos on the chart | Photo days appear as clickable markers on the trend line and open that day's photos. This is a distinctive feature. |
| Units | kg/lb toggle, stored in kg, converted only at the UI edge (`lib/units.ts`). Hard to get wrong. |
| Mobile | Bottom tab bar with a center Add action, drawer instead of dialog, 40px touch targets, safe-area padding. |
| Speed of entry | `W` and `P` keyboard shortcuts, default weight prefilled from the last entry, +/- stepper in the form. |
| States | Skeleton loading, error with Retry, and empty states on every main screen. |
| i18n and a11y | English and German, chart screen-reader summary, keyboard-operable chart markers, axe tests in e2e. |
| Privacy and security | Private bucket, signed URLs, per-user scoping, rate limits, EXIF stripping, CSV formula-injection guard. |
| Data ownership | CSV export exists, and the app is self-hostable. |
| Test coverage | Unit, component, integration, and e2e suites, including cross-user isolation. |

## 3. What needs fixing

Severity: S1 blocker, S2 major, S3 minor.

| ID | Area | Problem | Evidence | Impact | Sev | Suggested fix |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | Auth | No email provider. Production logs "message was not sent", so "Forgot password" cannot work for users. Recovery needs shell access to the host (`npm run user:reset-link`). | `lib/email.ts`, README | Locked-out users cannot recover; the forgot-password UI promises something that does not happen. | S1 | Add SMTP/Resend support. Until then, say so on the forgot-password screen and add an admin-facing recovery doc. |
| F2 | Photos | While editing a photo's date, Left/Right arrows are captured by the lightbox handler with `preventDefault`, so the cursor cannot move inside the date field and the photo changes instead. | `PhotoGallery.tsx` (window `keydown` handler, `step()`) | Editing a date is fiddly or broken from the keyboard. | S2 | Ignore arrow keys while `editingDate` is true or the target is an input. |
| F3 | Navigation | History is reachable only through a small underlined "History" link inside Recent entries. It is not in the header, tab bar, or account menu. | `Header.tsx`, `MobileTabBar.tsx`, `Dashboard.tsx:159` | A core screen (filter, sort, export) is effectively hidden. | S2 | Add History to the header and tab bar. Settings can stay in the account menu. |
| F4 | Progress | The Progress card shows "0%" and an empty bar even when no goal is set. | `StatsCards.tsx` (`percent` defaults to 0, card always rendered) | Looks like a failure state and is misleading. | S2 | Hide the card, or show "Set a goal" with a button, when no goal exists. |
| F5 | Stats | Weekly trend is just last minus first point within 28 days. A single water-weight spike or a late first entry swings it. The Goal and Remaining cards also sit side by side with no visual relation. | `progress/calc.ts` (`weeklyTrend`) | The "on track / off track" hint can flip-flop and erode trust. | S2 | Use linear regression or a 7-day moving average. Require a minimum number of points. |
| F6 | Stats | `estimatedGoalDate()` is implemented and tested but not shown anywhere. | `calc.ts`, no UI usage | The most motivating number ("you reach your goal around X") is invisible. | S2 | Show an ETA on the Goal or Progress card when the trend points toward the target. |
| F7 | Goal reached | `remainingKg` clamps to 0 and nothing else happens. No celebration, and no prompt to set a maintenance goal or a new one. | `calc.ts`, `StatsCards.tsx` | The emotional peak of the product is a dead end. | S2 | Add a "Goal reached" state with an action to set a new goal or switch to maintenance. |
| F8 | i18n | Hardcoded English strings: `submitLabel="Update entry"`, route `<title>` values, `aria-label="Primary"`, the "Unable to sign in" fallback. Zod messages are English and rely on a mapper. | `WeightTable.tsx`, `routes/_authed/*.tsx`, `Header.tsx`, `LoginForm.tsx`, `features/*/schemas.ts` | German users see mixed languages. | S3 | Move to message keys. |
| F9 | Chrome | The tab bar and header treat only `/login` and `/signup` as auth pages, so `/forgot-password` and `/reset-password` get the bottom tab bar and "Sign in" chrome. | `MobileTabBar.tsx`, `Header.tsx` | Logged-out users see app navigation that leads nowhere. | S3 | Use a shared "is public route" helper. |
| F10 | Undo | Undo after delete recreates the entry with a new id and no photo link. | `WeightTable.tsx` (`handleDelete`) | Photos attached to the entry can become unlinked. Needs confirmation of the delete cascade. | S3 | Verify the behavior. Prefer soft-delete or a restore that keeps ids and links. |
| F11 | Consistency | The gallery date editor uses a native `<input type="date">`; everywhere else uses `DatePickerField`. | `PhotoGallery.tsx` vs `WeightForm.tsx` | Inconsistent look and behavior, especially on mobile. | S3 | Reuse `DatePickerField`. |
| F12 | Settings | Name save has no validation, no empty-name guard, and no pending state. Language and theme apply instantly with no feedback. | `settings.tsx` (`saveName`) | An empty name falls back to a generic greeting. | S3 | Add a min length and a disabled/pending state. |
| F13 | Chart | The tooltip omits the note, and the Y axis floors and ceils to whole units, so short ranges look flat. With few entries in the range the chart shows one or two dots. | `WeightChart.tsx` | Less insight than the data allows. | S3 | Show the note in the tooltip, use an adaptive Y padding, and show a "not enough data in this range" hint. |
| F14 | Photos | The compare dialog is two selects and two static images. No weight or date delta, and no overlay or slider. | `PhotoCompare.tsx` | The payoff moment of progress photos is basic. | S3 | Show weight for each date and the difference. Add a swipe or slider view. |
| F15 | Entry limits | Weight range is 20 to 500 kg, one entry per day, and notes are capped at 500 chars. Fine, but nothing explains the one-per-day rule up front. | `weights/schemas.ts` | Minor surprise for people who weigh twice a day. | S3 | Mention it in the form, or support averaging. |

## 4. What is missing

| ID | Feature | User problem it solves | Value | Effort |
| --- | --- | --- | --- | --- |
| M1 | Email delivery (SMTP/provider) | Password reset, verification, notifications. Unblocks F1. | H | S |
| M2 | Reminders (email, push, or PWA notification) | Tracking is a habit. Nothing currently brings the user back. | H | M |
| M3 | Installable PWA (manifest, offline shell) | Phone-first usage. There is only an apple-touch-icon. | H | S |
| M4 | Trend smoothing and a 7-day average line on the chart | Daily noise hides real progress. | H | S |
| M5 | Goal ETA and milestones | Motivation. See F6/F7. | H | S |
| M6 | CSV import | People migrate from spreadsheets and other apps. Export exists, import does not. | H | M |
| M7 | Streaks and weigh-in consistency | Light gamification and retention. | M | S |
| M8 | Height and BMI (optional) | Context many users expect. | M | S |
| M9 | Body measurements (waist, body fat %) | Scale weight alone misleads during recomposition. | M | M |
| M10 | Account basics: change email, change password, active sessions | Standard account hygiene. Only name and delete exist. | M | M |
| M11 | Full data export (including photos) | The app promises ownership, but the export covers only weights. | M | M |
| M12 | Weekly/monthly summary (in-app or email) | Gives a reason to return and a sense of progress. | M | M |
| M13 | Photo extras: angle tags (front/side/back), pose guide, notes, ordering | More meaningful comparisons. | M | M |
| M14 | Time-of-day or multiple readings per day | Morning versus evening differences. | L | M |
| M15 | Health integrations (Apple Health, Google Fit, smart scales) | Removes manual entry. | M | L |
| M16 | More languages | Only EN and DE today. | L | S |
| M17 | Share or report (PDF or link for coach or doctor) | A common real-world use. | L | M |
| M18 | Goal history and multiple phases (cut, bulk, maintain) | One goal per user is limiting over time. | M | M |
| M19 | Landing or logged-out page | Explains the product before signup. | L | S |

## 5. Prioritized roadmap

**Now (this sprint)**
- F2 arrow-key bug, F4 progress card without a goal, F3 History in navigation, F9 public-route chrome.
- F1/M1 either ship email delivery or be honest in the UI.
- F6 show the goal ETA (already built).

**Next**
- M4/F5 trend smoothing and a more trustworthy weekly trend.
- F7 goal-reached state.
- M3 PWA and M2 reminders.
- M6 CSV import.
- F8 i18n clean-up, and the F10 undo/photo-link check.

**Later**
- M7 streaks, M12 summaries, M8/M9 body metrics, M10 account basics, M11 full export, F14 better compare.
- M13 photo tags, M18 goal phases.

**Won't do now**
- M15 health integrations: high effort and platform-specific. Wait until import and PWA validate demand.
- M14 multiple readings per day: low value and it complicates the data model and charts.
- M16/M17/M19: nice to have, and none blocks the core loop.

## 6. Open questions for the owner

1. Is this meant for a single household or multi-user hosting? That decides how urgent email, signup control, and account basics are.
2. Is a public hosted version planned, or self-hosting only? That changes the priority of the landing page, onboarding, and billing-adjacent features.
3. Is weight loss the main use case, or also gain and maintenance? It affects the wording of "on track" and the goal-reached flow.
4. Should photos stay strictly private, or is sharing with a coach in scope?
5. Is deleting an entry meant to delete its linked photos? The undo behavior depends on this (F10).

## Limits of this review

This review is from static code reading. It did not exercise the running app, check real-device rendering, measure performance, or test accessibility with assistive tech. F10 and F13 are flagged as "verify" for that reason.
