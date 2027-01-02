import { prisma } from "#/db";
import { env } from "#/env";
import type { GoalType } from "#/features/goal/schemas";
import { currentStreak } from "#/features/progress/streak";
import { localDateInTimeZone } from "#/features/reminders/due";
import { localDayStartUtc } from "#/features/reminders/server/day-window";
import { normalizeLocale, type WeightUnit } from "#/features/settings/schemas";
import { addDaysIso } from "#/lib/dates";
import { type EmailLocale, isEmailConfigured, sendEmail } from "#/lib/email";
import { logError } from "#/lib/logging";
import { toDisplay } from "#/lib/units";
import { m } from "#/paraglide/messages";
import { lastWeekStart, type WeekSummary, weekSummary } from "../week";
import { createWeeklySummaryUnsubscribeToken } from "./unsubscribe";

/** Counts for one weekly-summary worker run. */
export type SummaryRunResult = {
	sent: number;
	skipped: number;
	failed: number;
};

/**
 * Days of history loaded before the reported week for the streak lookback.
 * The window bounds memory per user; streaks that reach its edge are extended
 * in further batches so long streaks are reported completely.
 */
export const STREAK_LOOKBACK_DAYS = 365;

/** Maximum number of summary emails sent in parallel. */
export const SUMMARY_SEND_CONCURRENCY = 5;

/** Maximum number of user IDs loaded in one weight-entry query. */
export const SUMMARY_USER_CHUNK_SIZE = 200;

type ActiveGoal = {
	targetWeightKg: number;
	startWeightKg: number | null;
	targetDate: string | null;
	type: GoalType;
	bandKg: number | null;
	/** The user's local day on which the goal was set. */
	createdAt: string;
};

type SummaryCandidate = {
	userId: string;
	email: string;
	weightUnit: WeightUnit;
	locale: EmailLocale;
	lastSummarySentOn: Date | null;
	timezone: string;
	weekStart: string;
	weekEnd: string;
	lookbackStart: string;
	goal: ActiveGoal | null;
};

type WeightPointEntry = { date: string; weightKg: number };

/**
 * Converts a plain `YYYY-MM-DD` date into the UTC midnight Date Prisma stores
 * in `@db.Date` columns.
 *
 * @param iso - Plain calendar date.
 * @returns UTC midnight Date.
 */
function toDatabaseDate(iso: string): Date {
	return new Date(`${iso}T00:00:00.000Z`);
}

/**
 * Formats a plain date for an email in the recipient's language.
 *
 * @param iso - Plain calendar date.
 * @param locale - Recipient's language.
 * @returns A localized medium date string.
 */
function formatEmailDate(iso: string, locale: EmailLocale): string {
	return new Intl.DateTimeFormat(locale, {
		day: "numeric",
		month: "short",
		year: "numeric",
		timeZone: "UTC",
	}).format(toDatabaseDate(iso));
}

/**
 * Builds the plain-text weekly summary email, including the unsubscribe link.
 * Numbers and dates are formatted for the recipient's locale.
 *
 * @param summary - Weekly metrics.
 * @param unit - Recipient's display unit.
 * @param unsubscribeUrl - Signed unsubscribe URL.
 * @param locale - Recipient language for messages and formatting.
 * @returns The email body.
 */
export function buildWeeklySummaryText(
	summary: WeekSummary,
	unit: WeightUnit,
	unsubscribeUrl: string,
	locale: EmailLocale = "en",
): string {
	const numberFormat = new Intl.NumberFormat(locale);
	const weightFormat = new Intl.NumberFormat(locale, {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	});
	const emailWeight = (kg: number) =>
		`${weightFormat.format(toDisplay(kg, unit))} ${unit === "LB" ? "lb" : "kg"}`;
	const sign = summary.changeKg > 0 ? "+" : summary.changeKg < 0 ? "-" : "";
	const change = `${sign}${emailWeight(Math.abs(summary.changeKg))}`;
	const lines = [
		m.email_summary_heading(
			{
				start: formatEmailDate(summary.weekStart, locale),
				end: formatEmailDate(summary.weekEnd, locale),
			},
			{ locale },
		),
		"",
		m.email_summary_start(
			{ weight: emailWeight(summary.startWeightKg) },
			{ locale },
		),
		m.email_summary_end(
			{ weight: emailWeight(summary.endWeightKg) },
			{ locale },
		),
		m.email_summary_change({ change }, { locale }),
		m.email_summary_average(
			{ weight: emailWeight(summary.averageKg) },
			{ locale },
		),
		m.email_summary_entries(
			{ count: numberFormat.format(summary.entriesLogged) },
			{ locale },
		),
		m.email_summary_streak({ count: summary.streak }, { locale }),
	];
	if (summary.goalProgress !== null) {
		lines.push(
			m.email_summary_goal_progress(
				{ percent: numberFormat.format(Math.round(summary.goalProgress)) },
				{ locale },
			),
		);
	}
	lines.push(
		"",
		m.email_summary_log_link(
			{ url: `${env.BETTER_AUTH_URL.replace(/\/$/, "")}/` },
			{ locale },
		),
		m.email_summary_unsubscribe({ url: unsubscribeUrl }, { locale }),
	);
	return lines.join("\n");
}

/**
 * Atomically claims the weekly summary send for a user by setting
 * `lastSummarySentOn` only when it is unset or older than the start of the
 * user's local day.
 *
 * @param userId - User settings owner.
 * @param dayStart - UTC instant at which the user's local day started.
 * @param claimedAt - New timestamp.
 * @returns True when this worker won the claim.
 */
async function claimWeeklySummarySend(
	userId: string,
	dayStart: Date,
	claimedAt: Date,
): Promise<boolean> {
	const result = await prisma.userSettings.updateMany({
		where: {
			userId,
			OR: [
				{ lastSummarySentOn: null },
				{ lastSummarySentOn: { lt: dayStart } },
			],
		},
		data: { lastSummarySentOn: claimedAt },
	});
	return result.count === 1;
}

/**
 * Adds the entry that a goal without a stored start weight counts from. The
 * reported week query only loads a bounded history, so that entry can be older.
 *
 * @param candidate - Summary candidate with its active goal.
 * @param entries - The bounded entries.
 * @returns The entries, with the start entry prepended when it was missing.
 */
async function includeGoalStart(
	candidate: SummaryCandidate,
	entries: WeightPointEntry[],
): Promise<WeightPointEntry[]> {
	const { goal, userId, weekEnd } = candidate;
	if (!goal || goal.startWeightKg !== null) return entries;

	const setOn = goal.createdAt < weekEnd ? goal.createdAt : weekEnd;
	const select = { date: true, weightKg: true } as const;
	const start =
		(await prisma.weightEntry.findFirst({
			where: { userId, date: { lte: toDatabaseDate(setOn) } },
			orderBy: { date: "desc" },
			select,
		})) ??
		(await prisma.weightEntry.findFirst({
			where: { userId, date: { lte: toDatabaseDate(weekEnd) } },
			orderBy: { date: "asc" },
			select,
		}));
	if (!start) return entries;

	const date = start.date.toISOString().slice(0, 10);
	return entries.some((entry) => entry.date === date)
		? entries
		: [{ date, weightKg: Number(start.weightKg) }, ...entries];
}

/**
 * Extends the bounded entry window when the streak ending in the reported week
 * reaches the start of the loaded history. Streaks longer than the lookback
 * would otherwise be silently clipped at the window edge. Continues in
 * lookback-sized batches until the streak stops or history runs out.
 *
 * @param candidate - The summary candidate with its initial lookback window.
 * @param entries - Weight entries loaded for the initial window.
 * @returns Entries optionally prepended with older streak history.
 */
async function extendStreakLookback(
	candidate: SummaryCandidate,
	entries: WeightPointEntry[],
): Promise<WeightPointEntry[]> {
	let lastDate: string | undefined;
	for (const entry of entries) {
		if (
			entry.date >= candidate.weekStart &&
			entry.date <= candidate.weekEnd &&
			(lastDate === undefined || entry.date > lastDate)
		) {
			lastDate = entry.date;
		}
	}
	if (lastDate === undefined) return entries;

	let combined = entries;
	let windowStart = candidate.lookbackStart;
	let streak = currentStreak(
		combined.map((entry) => entry.date),
		lastDate,
	);

	while (streak > 0 && addDaysIso(lastDate, -(streak - 1)) <= windowStart) {
		const batchStart = addDaysIso(windowStart, -STREAK_LOOKBACK_DAYS);
		const olderRows = await prisma.weightEntry.findMany({
			where: {
				userId: candidate.userId,
				date: {
					gte: toDatabaseDate(batchStart),
					lt: toDatabaseDate(windowStart),
				},
			},
			orderBy: { date: "asc" },
			select: { date: true, weightKg: true },
		});
		if (olderRows.length === 0) break;

		const older = olderRows.map((entry) => ({
			date: entry.date.toISOString().slice(0, 10),
			weightKg: Number(entry.weightKg),
		}));
		combined = [...older, ...combined];
		windowStart = batchStart;
		const nextStreak = currentStreak(
			combined.map((entry) => entry.date),
			lastDate,
		);
		// Older non-adjacent entries do not continue the streak; stop instead of
		// paging through unrelated history forever.
		if (nextStreak <= streak) break;
		streak = nextStreak;
	}

	return combined;
}

/**
 * Builds and sends one user's weekly summary. All errors are captured so one
 * failing user never affects concurrent sends.
 *
 * @param candidate - Pre-filtered due user.
 * @param entries - Bounded weight entries for the user.
 * @param now - Current instant.
 * @returns The outcome for result accounting.
 */
async function processSummaryCandidate(
	candidate: SummaryCandidate,
	entries: WeightPointEntry[],
	now: Date,
): Promise<"sent" | "skipped" | "failed"> {
	try {
		const extendedEntries = await extendStreakLookback(candidate, entries);
		const summary = weekSummary(
			await includeGoalStart(candidate, extendedEntries),
			candidate.goal,
			candidate.weekStart,
		);
		if (!summary) {
			return "skipped";
		}

		const claimed = await claimWeeklySummarySend(
			candidate.userId,
			localDayStartUtc(now, candidate.timezone),
			now,
		);
		if (!claimed) {
			return "skipped";
		}

		const token = createWeeklySummaryUnsubscribeToken(candidate.userId);
		const baseUrl = env.BETTER_AUTH_URL.replace(/\/$/, "");
		const unsubscribeUrl = `${baseUrl}/api/summary/unsubscribe?token=${encodeURIComponent(token)}`;
		try {
			await sendEmail({
				to: candidate.email,
				subject: m.email_summary_subject({}, { locale: candidate.locale }),
				text: buildWeeklySummaryText(
					summary,
					candidate.weightUnit,
					unsubscribeUrl,
					candidate.locale,
				),
				headers: {
					"List-Unsubscribe": `<${unsubscribeUrl}>`,
					"List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
				},
			});
			return "sent";
		} catch {
			try {
				await prisma.userSettings.updateMany({
					where: { userId: candidate.userId, lastSummarySentOn: now },
					data: { lastSummarySentOn: candidate.lastSummarySentOn },
				});
			} catch (error) {
				logError("[summary] Failed to release claim:", error);
			}
			return "failed";
		}
	} catch (error) {
		logError("[summary] Failed to process user:", error);
		return "failed";
	}
}

/**
 * Runs a worker over items with a bounded number of concurrent jobs.
 *
 * @param items - Items to process.
 * @param limit - Maximum concurrent workers.
 * @param worker - Async worker for one item.
 */
async function runWithConcurrency<T>(
	items: T[],
	limit: number,
	worker: (item: T) => Promise<void>,
): Promise<void> {
	let cursor = 0;
	const runners = Array.from(
		{ length: Math.min(limit, items.length) },
		async () => {
			while (cursor < items.length) {
				const item = items[cursor];
				cursor += 1;
				if (item !== undefined) {
					await worker(item);
				}
			}
		},
	);
	await Promise.all(runners);
}

/**
 * Sends weekly summary emails to opted-in users on their local Monday. Skips
 * empty weeks, already-sent weeks, and duplicate cron runs; a failed send is
 * released for retry. Users are filtered by local due date before loading any
 * weight entries, entries are loaded in one bounded batch, and sends run with
 * limited concurrency while each user stays isolated.
 *
 * @param now - Current instant, injectable for tests.
 * @returns Counts of sent, skipped, and failed summaries.
 */
export async function sendWeeklySummaries(
	now = new Date(),
): Promise<SummaryRunResult> {
	const result: SummaryRunResult = { sent: 0, skipped: 0, failed: 0 };
	if (!isEmailConfigured()) return result;

	const rows = await prisma.userSettings.findMany({
		where: { weeklySummary: true },
		select: {
			userId: true,
			weightUnit: true,
			locale: true,
			timezone: true,
			lastSummarySentOn: true,
			user: {
				select: {
					email: true,
					reminderSetting: { select: { timezone: true } },
					goals: {
						where: { status: "ACTIVE" },
						take: 1,
						select: {
							targetWeightKg: true,
							startWeightKg: true,
							targetDate: true,
							type: true,
							bandKg: true,
							createdAt: true,
						},
					},
				},
			},
		},
	});

	const candidates: SummaryCandidate[] = [];
	for (const row of rows) {
		try {
			// Prefer the timezone stored when weekly summaries (or reminders) were
			// saved. Legacy users without either fall back to UTC Monday.
			const timezone =
				row.timezone ?? row.user.reminderSetting?.timezone ?? "UTC";
			let localDate: string;
			try {
				localDate = localDateInTimeZone(now, timezone);
			} catch {
				result.skipped += 1;
				continue;
			}

			const dayOfWeek = new Date(`${localDate}T00:00:00.000Z`).getUTCDay();
			if (dayOfWeek !== 1) {
				result.skipped += 1;
				continue;
			}
			if (
				row.lastSummarySentOn &&
				localDateInTimeZone(row.lastSummarySentOn, timezone) === localDate
			) {
				result.skipped += 1;
				continue;
			}

			const weekStart = lastWeekStart(localDate);
			const activeGoal = row.user.goals[0];
			candidates.push({
				userId: row.userId,
				email: row.user.email,
				weightUnit: row.weightUnit,
				locale: normalizeLocale(row.locale),
				lastSummarySentOn: row.lastSummarySentOn,
				timezone,
				weekStart,
				weekEnd: addDaysIso(weekStart, 6),
				lookbackStart: addDaysIso(weekStart, -STREAK_LOOKBACK_DAYS),
				goal: activeGoal
					? {
							targetWeightKg: Number(activeGoal.targetWeightKg),
							startWeightKg:
								activeGoal.startWeightKg === null
									? null
									: Number(activeGoal.startWeightKg),
							targetDate: activeGoal.targetDate
								? activeGoal.targetDate.toISOString().slice(0, 10)
								: null,
							type: activeGoal.type,
							bandKg:
								activeGoal.bandKg === null ? null : Number(activeGoal.bandKg),
							createdAt: localDateInTimeZone(activeGoal.createdAt, timezone),
						}
					: null,
			});
		} catch (error) {
			result.failed += 1;
			logError("[summary] Failed to process user:", error);
		}
	}
	if (candidates.length === 0) return result;

	const userIds = [...new Set(candidates.map((candidate) => candidate.userId))];
	const minDate = candidates.reduce(
		(min, candidate) =>
			candidate.lookbackStart < min ? candidate.lookbackStart : min,
		candidates[0]?.lookbackStart ?? "",
	);
	const maxDate = candidates.reduce(
		(max, candidate) => (candidate.weekEnd > max ? candidate.weekEnd : max),
		candidates[0]?.weekEnd ?? "",
	);

	const entriesByUser = new Map<string, WeightPointEntry[]>();
	try {
		// Chunk the user IDs so a large recipient list never builds one huge
		// `IN (...)` query and the database can use the (userId, date) index.
		for (
			let index = 0;
			index < userIds.length;
			index += SUMMARY_USER_CHUNK_SIZE
		) {
			const chunk = userIds.slice(index, index + SUMMARY_USER_CHUNK_SIZE);
			const entryRows = await prisma.weightEntry.findMany({
				where: {
					userId: { in: chunk },
					date: {
						gte: toDatabaseDate(minDate),
						lte: toDatabaseDate(maxDate),
					},
				},
				orderBy: { date: "asc" },
				select: { userId: true, date: true, weightKg: true },
			});
			for (const entry of entryRows) {
				const list = entriesByUser.get(entry.userId) ?? [];
				list.push({
					date: entry.date.toISOString().slice(0, 10),
					weightKg: Number(entry.weightKg),
				});
				entriesByUser.set(entry.userId, list);
			}
		}
	} catch (error) {
		result.failed += candidates.length;
		logError("[summary] Failed to load weight entries:", error);
		return result;
	}

	await runWithConcurrency(
		candidates,
		SUMMARY_SEND_CONCURRENCY,
		async (candidate) => {
			const entries = (entriesByUser.get(candidate.userId) ?? []).filter(
				(entry) =>
					entry.date >= candidate.lookbackStart &&
					entry.date <= candidate.weekEnd,
			);
			const outcome = await processSummaryCandidate(candidate, entries, now);
			if (outcome === "sent") result.sent += 1;
			else if (outcome === "skipped") result.skipped += 1;
			else result.failed += 1;
		},
	);

	return result;
}
