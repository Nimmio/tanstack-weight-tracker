import { createHash } from "node:crypto";
import { isAppError } from "#/lib/errors";
import {
	appHomePath,
	appPageOptions,
	escapeHtml,
	htmlPageResponse,
	htmlResponse,
} from "#/lib/html-response";
import {
	assertRateLimit,
	clientIpFromHeaders,
	ipRateLimitKey,
	productionLimit,
} from "#/lib/limits";
import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";
import { confirmEmailChange } from "./account.service";

const CONFIRM_RATE_WINDOW_SECONDS = 15 * 60;
// A signed confirmation token is single-use; the token bucket only slows down
// repeated POSTs for the same link.
const CONFIRM_TOKEN_MAX = productionLimit(10);
// Generous global ceiling so a flood of POSTs cannot exhaust server resources
// while still leaving headroom for all legitimate confirmations.
const CONFIRM_GLOBAL_MAX = productionLimit(600);
const CONFIRM_IP_MAX = productionLimit(30);

/**
 * Hashes a confirmation token for use as a rate-limit bucket key without
 * storing the token itself in the rateLimit table.
 *
 * @param token - Confirmation token from the email link.
 * @returns Hex-encoded SHA-256 digest.
 */
function hashToken(token: string): string {
	return createHash("sha256").update(token).digest("hex");
}

/**
 * Applies the POST-only rate limits. GET must stay unlimited because mail
 * scanners and link prefetchers fetch links automatically and would otherwise
 * burn the quota or, without a trusted proxy, exhaust one shared bucket.
 *
 * @param request - Incoming POST request.
 * @param token - Token found in the query or form body, if any.
 * @param locale - Active request locale.
 * @returns A 429 response when a bucket is exhausted, otherwise null.
 */
async function checkPostRateLimit(
	request: Request,
	token: string | null,
	locale: ReturnType<typeof getLocale>,
): Promise<Response | null> {
	const message = m.email_confirm_rate_limited({}, { locale });
	const checks: Array<{ key: string; max: number }> = [
		{ key: "confirm-email:global", max: CONFIRM_GLOBAL_MAX },
	];
	if (token) {
		checks.push({
			key: `confirm-email-token:${hashToken(token)}`,
			max: CONFIRM_TOKEN_MAX,
		});
	}
	const ipKey = ipRateLimitKey(
		"confirm-email",
		clientIpFromHeaders(request.headers),
	);
	if (ipKey) {
		checks.push({ key: ipKey, max: CONFIRM_IP_MAX });
	}

	try {
		for (const { key, max } of checks) {
			await assertRateLimit(key, CONFIRM_RATE_WINDOW_SECONDS, max, message);
		}
		return null;
	} catch (error) {
		if (isAppError(error) && error.code === "TOO_MANY_REQUESTS") {
			return htmlResponse(message, 429, appPageOptions(locale));
		}
		throw error;
	}
}

/**
 * Renders the GET confirmation page. GET never consumes the token, never
 * changes state, and is not rate limited, so email link scanners that prefetch
 * links cannot confirm an address change on the user's behalf.
 *
 * @param request - GET request with the `token` query parameter.
 * @returns An HTML confirmation form.
 */
export async function handleConfirmEmailGet(
	request: Request,
): Promise<Response> {
	const locale = getLocale();
	const token = new URL(request.url).searchParams.get("token");
	if (!token) {
		return htmlResponse(
			m.email_confirm_invalid({}, { locale }),
			400,
			appPageOptions(locale),
		);
	}

	const bodyHtml = [
		`<h1>${escapeHtml(m.email_confirm_title({}, { locale }))}</h1>`,
		`<p>${escapeHtml(m.email_confirm_description({}, { locale }))}</p>`,
		`<form method="post"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">${escapeHtml(m.email_confirm_button({}, { locale }))}</button></form>`,
		`<p><a href="${appHomePath(locale)}">${escapeHtml(m.open_app({}, { locale }))}</a></p>`,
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
	let token = new URL(request.url).searchParams.get("token");
	if (!token) {
		try {
			const form = await request.formData();
			const value = form.get("token");
			if (typeof value === "string") token = value;
		} catch {
			// Fall through to the rate limit and invalid-link response below.
		}
	}

	const limited = await checkPostRateLimit(request, token, locale);
	if (limited) return limited;

	if (!token) {
		return htmlResponse(
			m.email_confirm_invalid({}, { locale }),
			400,
			appPageOptions(locale),
		);
	}

	const result = await confirmEmailChange(token, {
		locale,
		headers: request.headers,
	});
	if (result === "confirmed") {
		return htmlResponse(
			m.email_confirm_success({}, { locale }),
			200,
			appPageOptions(locale),
		);
	}
	if (result === "email_taken") {
		return htmlResponse(
			m.email_confirm_taken({}, { locale }),
			409,
			appPageOptions(locale),
		);
	}
	return htmlResponse(
		m.email_confirm_invalid({}, { locale }),
		400,
		appPageOptions(locale),
	);
}
