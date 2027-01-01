import { env } from "#/env";
import { findWeightEntryByDate } from "#/features/weights/server/weights.repo";
import { isEmailConfigured, sendEmail } from "#/lib/email";
import { isReminderDue, localDateInTimeZone } from "../due";
import type { SaveReminderInput } from "../schemas";
import { localDayStartUtc } from "./day-window";
import {
	claimReminderSend,
	getOrCreateReminderSetting,
	listEnabledReminderSettings,
	releaseReminderSend,
	updateReminderSetting,
} from "./reminders.repo";
import { createUnsubscribeToken } from "./unsubscribe";

/** Result counts for one reminder worker run. */
export type ReminderRunResult = {
	sent: number;
	skipped: number;
	failed: number;
};

/**
 * Returns a user's reminder settings, creating defaults on first access.
 *
 * @param userId - The authenticated user's ID.
 * @returns The user's reminder settings.
 */
export async function getReminderForUser(userId: string) {
	return getOrCreateReminderSetting(userId);
}

/**
 * Saves a user's reminder settings.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated reminder settings.
 * @returns The saved settings.
 */
export async function saveReminderForUser(
	userId: string,
	input: SaveReminderInput,
) {
	return updateReminderSetting(userId, input);
}

/**
 * Builds the plain-text reminder email, its unsubscribe link, and the
 * RFC 8058 one-click unsubscribe headers.
 *
 * @param userId - The recipient's user ID.
 * @returns Subject, body, and mail headers.
 */
function buildReminderEmail(userId: string) {
	const baseUrl = env.BETTER_AUTH_URL.replace(/\/$/, "");
	const token = createUnsubscribeToken(userId);
	const unsubscribeUrl = `${baseUrl}/api/reminders/unsubscribe?token=${encodeURIComponent(token)}`;
	// TODO: Localize reminder emails once the schema stores a user locale.
	// Reminder mails are sent by the cron worker without a request, and no
	// locale field exists in the schema yet, so they intentionally stay English.
	return {
		subject: "Time to log your weight",
		text: `Log today's weight: ${baseUrl}/\n\nDon't want these reminders? Unsubscribe: ${unsubscribeUrl}`,
		headers: {
			"List-Unsubscribe": `<${unsubscribeUrl}>`,
			"List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
		},
	};
}

/**
 * Finds enabled reminder users who are due and sends each at most one email per
 * local day. Claims `lastSentOn` atomically before sending so concurrent runs
 * cannot double-send, and releases the claim on delivery failure for a later
 * retry. Each user is isolated so one failing row cannot abort the run.
 *
 * @param now - Current instant, injectable for tests.
 * @returns Counts of sent, skipped, and failed reminders.
 */
export async function sendDueReminders(
	now = new Date(),
): Promise<ReminderRunResult> {
	const result: ReminderRunResult = { sent: 0, skipped: 0, failed: 0 };
	if (!isEmailConfigured()) {
		return result;
	}

	const settings = await listEnabledReminderSettings();
	for (const setting of settings) {
		try {
			let localDate: string;
			try {
				localDate = localDateInTimeZone(now, setting.timezone);
			} catch {
				result.skipped += 1;
				continue;
			}
			const hasEntryToday =
				(await findWeightEntryByDate(setting.userId, localDate)) !== null;

			if (!isReminderDue(setting, now, hasEntryToday)) {
				result.skipped += 1;
				continue;
			}

			const dayStart = localDayStartUtc(now, setting.timezone);
			const claimed = await claimReminderSend(setting.userId, dayStart, now);
			if (!claimed) {
				result.skipped += 1;
				continue;
			}

			try {
				await sendEmail({
					to: setting.user.email,
					...buildReminderEmail(setting.userId),
				});
				result.sent += 1;
			} catch {
				result.failed += 1;
				try {
					await releaseReminderSend(setting.userId, now, setting.lastSentOn);
				} catch (error) {
					console.error("[reminders] Failed to release claim", error);
				}
			}
		} catch (error) {
			result.failed += 1;
			console.error("[reminders] Failed to process user", error);
		}
	}

	return result;
}
