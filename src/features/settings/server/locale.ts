import { getRequestHeaders } from "@tanstack/react-start/server";
import { emailLocaleFromHeaders } from "#/lib/email";
import { updateLocaleForUser } from "./settings.repo";

/**
 * Best-effort sync of the stored locale from the current request headers.
 * Used when saving settings so the preference survives without blocking the
 * save or failing the whole request when persistence is unavailable.
 *
 * @param userId - The authenticated user's ID.
 */
export async function persistLocaleFromRequest(userId: string): Promise<void> {
	try {
		const locale = emailLocaleFromHeaders(getRequestHeaders());
		await updateLocaleForUser(userId, locale);
	} catch (error) {
		console.error("[settings] Failed to persist locale", error);
	}
}
