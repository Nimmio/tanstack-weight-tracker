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
 * Lists enabled reminder settings with their user's email address.
 *
 * @returns Enabled settings and recipient emails for the reminder worker.
 */
export async function listEnabledReminderSettings() {
	return prisma.reminderSetting.findMany({
		where: { enabled: true },
		include: { user: { select: { id: true, email: true } } },
	});
}

/**
 * Atomically claims a send by updating `lastSentOn` only when it still matches
 * the value read before sending. Two concurrent workers cannot both claim the
 * same user for the same value.
 *
 * @param userId - The user's ID.
 * @param expectedLastSentOn - The previous last-sent value.
 * @param sentAt - The new claim timestamp.
 * @returns True when this caller won the claim.
 */
export async function claimReminderSend(
	userId: string,
	expectedLastSentOn: Date | null,
	sentAt: Date,
): Promise<boolean> {
	return prisma.$transaction(async (tx) => {
		const result = await tx.reminderSetting.updateMany({
			where: {
				userId,
				...(expectedLastSentOn
					? { lastSentOn: expectedLastSentOn }
					: { lastSentOn: null }),
			},
			data: { lastSentOn: sentAt },
		});
		return result.count === 1;
	});
}

/**
 * Releases a claimed send when delivery failed so a later run can retry.
 *
 * @param userId - The user's ID.
 * @param claimedAt - The timestamp written by the failed claim.
 * @param previousLastSentOn - The value to restore.
 */
export async function releaseReminderSend(
	userId: string,
	claimedAt: Date,
	previousLastSentOn: Date | null,
): Promise<void> {
	await prisma.reminderSetting.updateMany({
		where: { userId, lastSentOn: claimedAt },
		data: { lastSentOn: previousLastSentOn },
	});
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
