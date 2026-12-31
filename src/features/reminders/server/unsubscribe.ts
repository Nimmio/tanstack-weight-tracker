import { type HtmlResponseOptions, htmlResponse } from "#/lib/html-response";
import { createSignedToken, verifySignedToken } from "#/lib/signed-token";
import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";
import { disableReminder } from "./reminders.repo";

const PURPOSE = "reminder-unsubscribe";

/**
 * Signs a user ID for use in an unsubscribe link.
 *
 * @param userId - The user's ID.
 * @returns An opaque URL-safe token.
 */
export function createUnsubscribeToken(userId: string): string {
	return createSignedToken(PURPOSE, userId);
}

/**
 * Verifies an unsubscribe token and returns the user ID it belongs to.
 *
 * @param token - The token from the email link.
 * @returns The user ID, or null when the token is invalid or tampered with.
 */
export function verifyUnsubscribeToken(token: string): string | null {
	return verifySignedToken(PURPOSE, token);
}

/**
 * Builds shared localized page options for unsubscribe responses.
 *
 * @param locale - Active request locale.
 * @returns Page title, language, and back link.
 */
function pageOptions(
	locale: ReturnType<typeof getLocale>,
): HtmlResponseOptions {
	return {
		lang: locale,
		title: m.app_title({}, { locale }),
		link: {
			href: locale === "de" ? "/de/" : "/",
			label: m.open_app({}, { locale }),
		},
	};
}

/**
 * Handles the email unsubscribe link: verifies the signed token and turns off
 * reminders for that user. GET serves human clicks; POST serves RFC 8058
 * one-click unsubscribe from mail clients.
 *
 * @param request - The GET/POST request with a `token` query parameter.
 * @returns An HTML response for the browser.
 */
export async function handleReminderUnsubscribe(
	request: Request,
): Promise<Response> {
	const locale = getLocale();
	const token = new URL(request.url).searchParams.get("token");
	const userId = token ? verifyUnsubscribeToken(token) : null;
	if (!userId) {
		return htmlResponse(
			m.unsubscribe_invalid({}, { locale }),
			400,
			pageOptions(locale),
		);
	}

	const disabled = await disableReminder(userId);
	if (!disabled) {
		return htmlResponse(
			m.unsubscribe_invalid({}, { locale }),
			404,
			pageOptions(locale),
		);
	}

	return htmlResponse(
		m.unsubscribe_reminders_done({}, { locale }),
		200,
		pageOptions(locale),
	);
}
