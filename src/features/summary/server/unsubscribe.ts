import { prisma } from "#/db";
import { type HtmlResponseOptions, htmlResponse } from "#/lib/html-response";
import { createSignedToken, verifySignedToken } from "#/lib/signed-token";
import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";

const PURPOSE = "weekly-summary-unsubscribe";

/**
 * Creates a signed token for the weekly-summary unsubscribe link.
 *
 * @param userId - The user's ID.
 * @returns A URL-safe token.
 */
export function createWeeklySummaryUnsubscribeToken(userId: string): string {
	return createSignedToken(PURPOSE, userId);
}

/**
 * Verifies a weekly-summary unsubscribe token.
 *
 * @param token - Token from the email link.
 * @returns The user ID, or null when invalid.
 */
export function verifyWeeklySummaryUnsubscribeToken(
	token: string,
): string | null {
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
 * Handles the weekly-summary unsubscribe link. GET serves human clicks; POST
 * serves RFC 8058 one-click unsubscribe from mail clients.
 *
 * @param request - GET/POST request with a `token` query parameter.
 * @returns An HTML response.
 */
export async function handleWeeklySummaryUnsubscribe(
	request: Request,
): Promise<Response> {
	const locale = getLocale();
	const token = new URL(request.url).searchParams.get("token");
	const userId = token ? verifyWeeklySummaryUnsubscribeToken(token) : null;
	if (!userId) {
		return htmlResponse(
			m.unsubscribe_invalid({}, { locale }),
			400,
			pageOptions(locale),
		);
	}
	const result = await prisma.userSettings.updateMany({
		where: { userId },
		data: { weeklySummary: false },
	});
	if (result.count !== 1) {
		return htmlResponse(
			m.unsubscribe_invalid({}, { locale }),
			404,
			pageOptions(locale),
		);
	}
	return htmlResponse(
		m.unsubscribe_summary_done({}, { locale }),
		200,
		pageOptions(locale),
	);
}
