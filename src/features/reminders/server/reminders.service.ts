import { env } from "#/env";
import { normalizeLocale } from "#/features/settings/schemas";
import { type EmailLocale, isEmailConfigured, sendEmail } from "#/lib/email";
import { logError } from "#/lib/logging";
import { m } from "#/paraglide/messages";
import { isReminderDue, localDateInTimeZone } from "../due";
import type { SaveReminderInput } from "../schemas";
import { localDayStartUtc } from "./day-window";
import {
	claimReminderSend,
	getOrCreateReminderSetting,
	listEnabledReminderSettings,
	listLoggedEntryKeys,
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
 * RFC 8058 one-click unsubscribe headers in the recipient's language.
 *
 * @param userId - The recipient's user ID.
 * @param locale - Recipient's stored language preference.
 * @returns Subject, body, and mail headers.
 */
function buildReminderEmail(userId: string, locale: EmailLocale) {
	const baseUrl = env.BETTER_AUTH_URL.replace(/\/$/, "");
	const token = createUnsubscribeToken(userId);
	const unsubscribeUrl = `${baseUrl}/api/reminders/unsubscribe?token=${encodeURIComponent(token)}`;
	return {
		subject: m.email_reminder_subject({}, { locale }),
		text: m.email_reminder_body(
			{ url: `${baseUrl}/`, unsubscribeUrl },
			{ locale },
		),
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
	// Check the purely local due rules first so non-due users cost no DB query.
	const candidates: Array<{
		setting: (typeof settings)[number];
		localDate: string;
	}> = [];
	for (const setting of settings) {
		try {
			if (!isReminderDue(setting, now, false)) {
				result.skipped += 1;
				continue;
			}
			candidates.push({
				setting,
				localDate: localDateInTimeZone(now, setting.timezone),
			});
		} catch (error) {
			result.failed += 1;
			logError("[reminders] Failed to process user:", error);
		}
	}
	if (candidates.length === 0) return result;

	let loggedKeys: Set<string>;
	try {
		loggedKeys = await listLoggedEntryKeys(
			candidates.map(({ setting, localDate }) => ({
				userId: setting.userId,
				date: localDate,
			})),
		);
	} catch (error) {
		// Without the batch lookup we cannot tell who already logged; count the
		// affected users as failed and let the next run retry.
		result.failed += candidates.length;
		logError("[reminders] Failed to load logged entries:", error);
		return result;
	}

	for (const { setting, localDate } of candidates) {
		try {
			if (loggedKeys.has(`${setting.userId}:${localDate}`)) {
				result.skipped += 1;
				continue;
			}

			const dayStart = localDayStartUtc(now, setting.timezone);
			const claimed = await claimReminderSend(setting.userId, dayStart, now);
			if (!claimed) {
				result.skipped += 1;
				continue;
			}

			const locale = normalizeLocale(setting.user.settings?.locale);
			try {
				await sendEmail({
					to: setting.user.email,
					...buildReminderEmail(setting.userId, locale),
				});
				result.sent += 1;
			} catch {
				result.failed += 1;
				try {
					await releaseReminderSend(setting.userId, now, setting.lastSentOn);
				} catch (error) {
					logError("[reminders] Failed to release claim:", error);
				}
			}
		} catch (error) {
			result.failed += 1;
			logError("[reminders] Failed to process user:", error);
		}
	}

	return result;
}
