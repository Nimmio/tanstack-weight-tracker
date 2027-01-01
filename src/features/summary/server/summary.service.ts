import { prisma } from "#/db";
import { env } from "#/env";
import { localDateInTimeZone } from "#/features/reminders/due";
import { localDayStartUtc } from "#/features/reminders/server/day-window";
import type { WeightUnit } from "#/features/settings/schemas";
import { type EmailLocale, isEmailConfigured, sendEmail } from "#/lib/email";
import { toDisplay } from "#/lib/units";
import { lastWeekStart, type WeekSummary, weekSummary } from "../week";
import { createWeeklySummaryUnsubscribeToken } from "./unsubscribe";

/** Counts for one weekly-summary worker run. */
export type SummaryRunResult = {
	sent: number;
	skipped: number;
	failed: number;
};

/**
 * Builds the plain-text weekly summary email, including the unsubscribe link.
 * Numbers are formatted for the recipient's locale.
 *
 * @param summary - Weekly metrics.
 * @param unit - Recipient's display unit.
 * @param unsubscribeUrl - Signed unsubscribe URL.
 * @param locale - Recipient language for number formatting.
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
		`Weight Tracker — last week (${summary.weekStart} to ${summary.weekEnd})`,
		"",
		`Start: ${emailWeight(summary.startWeightKg)}`,
		`End: ${emailWeight(summary.endWeightKg)}`,
		`Change: ${change}`,
		`Average: ${emailWeight(summary.averageKg)}`,
		`Entries logged: ${numberFormat.format(summary.entriesLogged)}`,
		`Streak: ${numberFormat.format(summary.streak)} ${summary.streak === 1 ? "day" : "days"}`,
	];
	if (summary.goalProgress !== null) {
		lines.push(
			`Goal progress: ${numberFormat.format(Math.round(summary.goalProgress))}%`,
		);
	}
	lines.push(
		"",
		`Log this week: ${env.BETTER_AUTH_URL.replace(/\/$/, "")}/`,
		`Unsubscribe: ${unsubscribeUrl}`,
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
 * Sends weekly summary emails to opted-in users on their local Monday. Skips
 * empty weeks, already-sent weeks, and duplicate cron runs; a failed send is
 * released for retry. Each user is isolated so one failing row cannot abort
 * the run.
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
		include: {
			user: {
				include: {
					weightEntries: { orderBy: { date: "asc" } },
					goals: { where: { status: "ACTIVE" }, take: 1 },
					reminderSetting: true,
				},
			},
		},
	});

	for (const row of rows) {
		try {
			const timezone = row.user.reminderSetting?.timezone ?? "UTC";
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
			const entries = row.user.weightEntries.map((entry) => ({
				date: entry.date.toISOString().slice(0, 10),
				weightKg: Number(entry.weightKg),
			}));
			const activeGoal = row.user.goals[0];
			const goal = activeGoal
				? {
						targetWeightKg: Number(activeGoal.targetWeightKg),
						startWeightKg:
							activeGoal.startWeightKg === null
								? null
								: Number(activeGoal.startWeightKg),
						targetDate: activeGoal.targetDate
							? activeGoal.targetDate.toISOString().slice(0, 10)
							: null,
					}
				: null;
			const summary = weekSummary(entries, goal, weekStart);
			if (!summary) {
				result.skipped += 1;
				continue;
			}

			const claimed = await claimWeeklySummarySend(
				row.userId,
				localDayStartUtc(now, timezone),
				now,
			);
			if (!claimed) {
				result.skipped += 1;
				continue;
			}

			const token = createWeeklySummaryUnsubscribeToken(row.userId);
			const baseUrl = env.BETTER_AUTH_URL.replace(/\/$/, "");
			const unsubscribeUrl = `${baseUrl}/api/summary/unsubscribe?token=${encodeURIComponent(token)}`;
			try {
				// TODO: Localize summary emails once the schema stores a user locale.
				// The cron worker has no request to infer a language from and the
				// schema has no locale field yet, so mails intentionally stay English.
				await sendEmail({
					to: row.user.email,
					subject: "Your Weight Tracker weekly summary",
					text: buildWeeklySummaryText(summary, row.weightUnit, unsubscribeUrl),
					headers: {
						"List-Unsubscribe": `<${unsubscribeUrl}>`,
						"List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
					},
				});
				result.sent += 1;
			} catch {
				result.failed += 1;
				try {
					await prisma.userSettings.updateMany({
						where: { userId: row.userId, lastSummarySentOn: now },
						data: { lastSummarySentOn: row.lastSummarySentOn },
					});
				} catch (error) {
					console.error("[summary] Failed to release claim", error);
				}
			}
		} catch (error) {
			result.failed += 1;
			console.error("[summary] Failed to process user", error);
		}
	}

	return result;
}
