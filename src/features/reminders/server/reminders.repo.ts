import { prisma } from "#/db";
import type { SaveReminderInput } from "../schemas";

/**
 * Reads a user's reminder settings without creating a row.
 *
 * @param userId - The authenticated user's ID.
 * @returns The reminder row, or null when it has not been created yet.
 */
export async function findReminderSetting(userId: string) {
	return prisma.reminderSetting.findUnique({ where: { userId } });
}

/**
 * Reads a user's reminder settings, creating disabled defaults on first access.
 *
 * @param userId - The authenticated user's ID.
 * @returns The user's reminder settings.
 */
export async function getOrCreateReminderSetting(userId: string) {
	return prisma.reminderSetting.upsert({
		where: { userId },
		update: {},
		create: { userId },
	});
}

/**
 * Saves a user's reminder settings. The upsert is scoped by `userId`; no row ID
 * is ever accepted from the client.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated reminder settings.
 * @returns The saved reminder settings.
 */
export async function updateReminderSetting(
	userId: string,
	input: SaveReminderInput,
) {
	return prisma.reminderSetting.upsert({
		where: { userId },
		update: {
			enabled: input.enabled,
			timeOfDay: input.timeOfDay,
			weekdays: input.weekdays,
			timezone: input.timezone,
			channel: input.channel,
		},
		create: {
			userId,
			enabled: input.enabled,
			timeOfDay: input.timeOfDay,
			weekdays: input.weekdays,
			timezone: input.timezone,
			channel: input.channel,
		},
	});
}

/**
 * Marks that a reminder was sent to a user at a given instant.
 *
 * @param userId - The authenticated user's ID.
 * @param sentAt - When the reminder was sent.
 * @returns The number of updated rows.
 */
export async function markReminderSent(
	userId: string,
	sentAt: Date,
): Promise<number> {
	const result = await prisma.reminderSetting.updateMany({
		where: { userId },
		data: { lastSentOn: sentAt },
	});
	return result.count;
}

/**
 * Turns off reminders for a user, used by the email unsubscribe link.
 *
 * @param userId - The user's ID.
 * @returns True when a reminder row was changed.
 */
export async function disableReminder(userId: string): Promise<boolean> {
	const result = await prisma.reminderSetting.updateMany({
		where: { userId },
		data: { enabled: false },
	});
	return result.count === 1;
}
