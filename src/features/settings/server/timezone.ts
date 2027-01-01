import { logError } from "#/lib/logging";
import { updateTimezoneForUser } from "./settings.repo";

/**
 * Best-effort persistence of the browser's IANA timezone. Saving reminders or
 * the weekly summary must not fail when the timezone cannot be stored.
 *
 * @param userId - The authenticated user's ID.
 * @param timezone - Validated IANA timezone name, or nullish to skip.
 */
export async function persistTimezoneBestEffort(
	userId: string,
	timezone: string | null | undefined,
): Promise<void> {
	if (!timezone) return;
	try {
		await updateTimezoneForUser(userId, timezone);
	} catch (error) {
		logError("[settings] Failed to persist timezone:", error);
	}
}
