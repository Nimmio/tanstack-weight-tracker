import { prisma } from "#/db";
import { env } from "#/env";
import { localDateInTimeZone } from "#/features/reminders/due";
import type { WeightUnit } from "#/features/settings/schemas";
import { isEmailConfigured, sendEmail } from "#/lib/email";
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
 * Formats a kilogram value in the user's display unit for plain-text email.
 *
 * @param kg - Value in kilograms.
 * @param unit - Display unit.
 * @returns Display value with unit symbol.
 */
function emailWeight(kg: number, unit: WeightUnit): string {
	return `${toDisplay(kg, unit).toFixed(1)} ${unit === "LB" ? "lb" : "kg"}`;
}

/**
 * Builds the plain-text weekly summary email, including the unsubscribe link.
 *
 * @param summary - Weekly metrics.
 * @param unit - Recipient's display unit.
 * @param unsubscribeUrl - Signed unsubscribe URL.
 * @returns The email body.
 */
export function buildWeeklySummaryText(
	summary: WeekSummary,
	unit: WeightUnit,
	unsubscribeUrl: string,
): string {
	const sign = summary.changeKg > 0 ? "+" : summary.changeKg < 0 ? "-" : "";
	const change = `${sign}${emailWeight(Math.abs(summary.changeKg), unit)}`;
	const lines = [
		`Weight Tracker — last week (${summary.weekStart} to ${summary.weekEnd})`,
		"",
		`Start: ${emailWeight(summary.startWeightKg, unit)}`,
		`End: ${emailWeight(summary.endWeightKg, unit)}`,
		`Change: ${change}`,
		`Average: ${emailWeight(summary.averageKg, unit)}`,
		`Entries logged: ${summary.entriesLogged}`,
		`Streak: ${summary.streak} ${summary.streak === 1 ? "day" : "days"}`,
	];
	if (summary.goalProgress !== null) {
		lines.push(`Goal progress: ${Math.round(summary.goalProgress)}%`);
	}
	lines.push(
		"",
		`Log this week: ${env.BETTER_AUTH_URL.replace(/\/$/, "")}/`,
		`Unsubscribe: ${unsubscribeUrl}`,
	);
	return lines.join("\n");
}

/**
 * Atomically claims the weekly summary send for a user.
 *
 * @param userId - User settings owner.
 * @param expectedLastSentOn - Previous last-sent value.
 * @param claimedAt - New timestamp.
 * @returns True when this worker won the claim.
 */
async function claimWeeklySummarySend(
	userId: string,
	expectedLastSentOn: Date | null,
	claimedAt: Date,
): Promise<boolean> {
	return prisma.$transaction(async (tx) => {
		const result = await tx.userSettings.updateMany({
			where: {
				userId,
				...(expectedLastSentOn
					? { lastSummarySentOn: expectedLastSentOn }
					: { lastSummarySentOn: null }),
			},
			data: { lastSummarySentOn: claimedAt },
		});
		return result.count === 1;
	});
}

/**
 * Sends weekly summary emails to opted-in users on their local Monday. Skips
 * empty weeks, already-sent weeks, and duplicate cron runs; a failed send is
 * released for retry.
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
			row.lastSummarySentOn,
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
			await sendEmail({
				to: row.user.email,
				subject: "Your Weight Tracker weekly summary",
				text: buildWeeklySummaryText(summary, row.weightUnit, unsubscribeUrl),
			});
			result.sent += 1;
		} catch {
			result.failed += 1;
			await prisma.userSettings.updateMany({
				where: { userId: row.userId, lastSummarySentOn: now },
				data: { lastSummarySentOn: row.lastSummarySentOn },
			});
		}
	}

	return result;
}
