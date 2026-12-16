import type { SaveReminderInput } from "../schemas";
import {
	getOrCreateReminderSetting,
	updateReminderSetting,
} from "./reminders.repo";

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
