import { env } from "#/env";
import { findWeightEntryByDate } from "#/features/weights/server/weights.repo";
import { isEmailConfigured, sendEmail } from "#/lib/email";
import { isReminderDue, localDateInTimeZone } from "../due";
import type { SaveReminderInput } from "../schemas";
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
 * Builds the plain-text reminder email with a signed unsubscribe link.
 *
 * @param userId - The recipient's user ID.
 * @returns The email body.
 */
function buildReminderText(userId: string): string {
	const baseUrl = env.BETTER_AUTH_URL.replace(/\/$/, "");
	const token = createUnsubscribeToken(userId);
	const unsubscribeUrl = `${baseUrl}/api/reminders/unsubscribe?token=${encodeURIComponent(token)}`;
	return `Log today's weight: ${baseUrl}/\n\nDon't want these reminders? Unsubscribe: ${unsubscribeUrl}`;
}

/**
 * Finds enabled reminder users who are due and sends each at most one email per
 * local day. Claims `lastSentOn` before sending so concurrent runs cannot
 * double-send, and releases the claim on delivery failure for a later retry.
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
		let hasEntryToday = false;
		try {
			const localDate = localDateInTimeZone(now, setting.timezone);
			hasEntryToday =
				(await findWeightEntryByDate(setting.userId, localDate)) !== null;
		} catch {
			result.skipped += 1;
			continue;
		}

		if (!isReminderDue(setting, now, hasEntryToday)) {
			result.skipped += 1;
			continue;
		}

		const claimed = await claimReminderSend(
			setting.userId,
			setting.lastSentOn,
			now,
		);
		if (!claimed) {
			result.skipped += 1;
			continue;
		}

		try {
			await sendEmail({
				to: setting.user.email,
				subject: "Time to log your weight",
				text: buildReminderText(setting.userId),
			});
			result.sent += 1;
		} catch {
			result.failed += 1;
			await releaseReminderSend(setting.userId, now, setting.lastSentOn);
		}
	}

	return result;
}
