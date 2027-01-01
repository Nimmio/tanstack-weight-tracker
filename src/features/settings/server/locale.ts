import { getRequestHeaders } from "@tanstack/react-start/server";
import { emailLocaleFromCookie, emailLocaleFromHeaders } from "#/lib/email";
import { logError } from "#/lib/logging";
import { initializeSettingsLocale, updateLocaleForUser } from "./settings.repo";

/**
 * Best-effort sync of the stored locale from the current request.
 *
 * Saving reminders or the weekly summary must not overwrite a language the user
 * chose explicitly with Accept-Language. Only an explicit Paraglide locale
 * cookie updates an existing preference; without the cookie the stored locale
 * is only initialized when no settings row exists yet.
 *
 * @param userId - The authenticated user's ID.
 */
export async function persistLocaleFromRequest(userId: string): Promise<void> {
	try {
		const headers = getRequestHeaders();
		const cookieLocale = emailLocaleFromCookie(headers);
		if (cookieLocale) {
			await updateLocaleForUser(userId, cookieLocale);
			return;
		}
		await initializeSettingsLocale(userId, emailLocaleFromHeaders(headers));
	} catch (error) {
		logError("[settings] Failed to persist locale:", error);
	}
}
