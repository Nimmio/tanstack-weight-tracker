import { isAppError } from "#/lib/errors";
import {
	escapeHtml,
	type HtmlResponseOptions,
	htmlPageResponse,
	htmlResponse,
} from "#/lib/html-response";
import {
	assertRateLimit,
	clientIpFromHeaders,
	productionLimit,
} from "#/lib/limits";
import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";
import { confirmEmailChange } from "./account.service";

const CONFIRM_RATE_WINDOW_SECONDS = 15 * 60;
const CONFIRM_RATE_MAX = productionLimit(30);

/**
 * Builds the shared page options for the confirmation landing pages.
 *
 * @param locale - Active request locale.
 * @returns Title, language, and back-link options.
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
 * Applies the per-IP rate limit for this route. Returns a ready 429 page when
 * the bucket is exhausted, or null when the request may proceed.
 *
 * @param request - Incoming request.
 * @param locale - Active request locale.
 * @returns A 429 response when limited, otherwise null.
 */
async function checkRateLimit(
	request: Request,
	locale: ReturnType<typeof getLocale>,
): Promise<Response | null> {
	const message = m.email_confirm_rate_limited({}, { locale });
	try {
		await assertRateLimit(
			`confirm-email-ip:${clientIpFromHeaders(request.headers)}`,
			CONFIRM_RATE_WINDOW_SECONDS,
			CONFIRM_RATE_MAX,
			message,
		);
		return null;
	} catch (error) {
		if (isAppError(error) && error.code === "TOO_MANY_REQUESTS") {
			return htmlResponse(message, 429, pageOptions(locale));
		}
		throw error;
	}
}

/**
 * Renders the GET confirmation page. It intentionally does not consume the
 * token, so email link scanners that prefetch GET links cannot confirm an
 * address change on the user's behalf.
 *
 * @param request - GET request with the `token` query parameter.
 * @returns An HTML confirmation form.
 */
export async function handleConfirmEmailGet(
	request: Request,
): Promise<Response> {
	const locale = getLocale();
	const limited = await checkRateLimit(request, locale);
	if (limited) return limited;

	const token = new URL(request.url).searchParams.get("token");
	if (!token) {
		return htmlResponse(
			m.email_confirm_invalid({}, { locale }),
			400,
			pageOptions(locale),
		);
	}

	const bodyHtml = [
		`<h1>${escapeHtml(m.email_confirm_title({}, { locale }))}</h1>`,
		`<p>${escapeHtml(m.email_confirm_description({}, { locale }))}</p>`,
		`<form method="post"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">${escapeHtml(m.email_confirm_button({}, { locale }))}</button></form>`,
		`<p><a href="${locale === "de" ? "/de/" : "/"}">${escapeHtml(m.open_app({}, { locale }))}</a></p>`,
	].join("");
	return htmlPageResponse({
		lang: locale,
		title: m.app_title({}, { locale }),
		bodyHtml,
		status: 200,
	});
}

/**
 * Confirms an email-address change after the user submits the GET page form.
 *
 * @param request - POST request with the token in the query or form body.
 * @returns An HTML result page.
 */
export async function handleConfirmEmailPost(
	request: Request,
): Promise<Response> {
	const locale = getLocale();
	const limited = await checkRateLimit(request, locale);
	if (limited) return limited;

	let token = new URL(request.url).searchParams.get("token");
	if (!token) {
		try {
			const form = await request.formData();
			const value = form.get("token");
			if (typeof value === "string") token = value;
		} catch {
			// Fall through to the invalid-link response below.
		}
	}
	if (!token) {
		return htmlResponse(
			m.email_confirm_invalid({}, { locale }),
			400,
			pageOptions(locale),
		);
	}

	const result = await confirmEmailChange(token);
	if (result === "confirmed") {
		return htmlResponse(
			m.email_confirm_success({}, { locale }),
			200,
			pageOptions(locale),
		);
	}
	if (result === "email_taken") {
		return htmlResponse(
			m.email_confirm_taken({}, { locale }),
			409,
			pageOptions(locale),
		);
	}
	return htmlResponse(
		m.email_confirm_invalid({}, { locale }),
		400,
		pageOptions(locale),
	);
}
