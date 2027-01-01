import { prisma } from "#/db";
import type {
	AppLocale,
	UpdateSectionsInput,
	UpdateSettingsInput,
} from "../schemas";

/**
 * Reads a user's settings without creating anything.
 *
 * @param userId - The authenticated user's ID.
 * @returns The settings row, or null when it has not been created yet.
 */
export async function findSettings(userId: string) {
	return prisma.userSettings.findUnique({ where: { userId } });
}

/**
 * Reads a user's settings, creating the default row on first access.
 *
 * @param userId - The authenticated user's ID.
 * @returns The user's settings.
 */
export async function getOrCreateSettings(userId: string) {
	return prisma.userSettings.upsert({
		where: { userId },
		update: {},
		create: { userId },
	});
}

/**
 * Updates a user's settings. The upsert is scoped by `userId`; it never accepts
 * a row ID from the client.
 *
 * @param userId - The authenticated user's ID.
 * @param input - The validated settings change.
 * @returns The updated settings.
 */
export async function updateSettingsForUser(
	userId: string,
	input: UpdateSettingsInput,
) {
	return prisma.userSettings.upsert({
		where: { userId },
		update: { weightUnit: input.weightUnit },
		create: { userId, weightUnit: input.weightUnit },
	});
}

/**
 * Saves or clears a user's optional height in centimeters.
 *
 * @param userId - The authenticated user's ID.
 * @param heightCm - Height in centimeters, or null to clear it.
 * @returns The updated settings.
 */
export async function updateHeightForUser(
	userId: string,
	heightCm: number | null,
) {
	return prisma.userSettings.upsert({
		where: { userId },
		update: { heightCm },
		create: { userId, heightCm },
	});
}

/**
 * Shows or hides optional sections for a user. Omitted sections stay unchanged.
 *
 * @param userId - The authenticated user's ID.
 * @param input - Validated visibility flags to change.
 * @returns The updated settings.
 */
export async function updateSectionsForUser(
	userId: string,
	input: UpdateSectionsInput,
) {
	return prisma.userSettings.upsert({
		where: { userId },
		update: input,
		create: { ...input, userId },
	});
}

/**
 * Opts a user into or out of weekly summary emails.
 *
 * @param userId - The authenticated user's ID.
 * @param weeklySummary - Whether weekly summaries are enabled.
 * @returns The updated settings.
 */
export async function updateWeeklySummaryForUser(
	userId: string,
	weeklySummary: boolean,
) {
	return prisma.userSettings.upsert({
		where: { userId },
		update: { weeklySummary },
		create: { userId, weeklySummary },
	});
}

/**
 * Persists a user's IANA timezone, creating settings on first save.
 *
 * @param userId - The authenticated user's ID.
 * @param timezone - Validated IANA timezone name.
 * @returns The updated settings.
 */
export async function updateTimezoneForUser(userId: string, timezone: string) {
	return prisma.userSettings.upsert({
		where: { userId },
		update: { timezone },
		create: { userId, timezone },
	});
}

/**
 * Persists a user's language preference, creating settings on first save.
 *
 * @param userId - The authenticated user's ID.
 * @param locale - The supported locale to store.
 * @returns The updated settings.
 */
export async function updateLocaleForUser(userId: string, locale: AppLocale) {
	return prisma.userSettings.upsert({
		where: { userId },
		update: { locale },
		create: { userId, locale },
	});
}

/**
 * Creates a settings row with the signup locale without overwriting existing
 * preferences, for example when settings were already created lazily.
 *
 * @param userId - The newly created user's ID.
 * @param locale - Initial locale derived from the signup request.
 * @returns The user's settings.
 */
export async function initializeSettingsLocale(
	userId: string,
	locale: AppLocale,
) {
	return prisma.userSettings.upsert({
		where: { userId },
		update: {},
		create: { userId, locale },
	});
}

/**
 * Deletes a user and every row that cascades from it.
 *
 * @param userId - The authenticated user's ID.
 * @returns True when the user row was deleted.
 */
export async function deleteUserAccount(userId: string): Promise<boolean> {
	const result = await prisma.user.deleteMany({ where: { id: userId } });
	return result.count === 1;
}
