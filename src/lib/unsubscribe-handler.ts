import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";
import {
	appPageOptions,
	escapeHtml,
	htmlPageResponse,
	htmlResponse,
} from "./html-response";
import { verifySignedToken } from "./signed-token";

/** Simple messages without interpolation used by the unsubscribe pages. */
type UnsubscribeMessageKey =
	| "unsubscribe_invalid"
	| "unsubscribe_confirm_button"
	| "unsubscribe_reminders_confirm_title"
	| "unsubscribe_reminders_confirm_body"
	| "unsubscribe_reminders_done"
	| "unsubscribe_summary_confirm_title"
	| "unsubscribe_summary_confirm_body"
	| "unsubscribe_summary_done";

type SimpleMessage = (
	inputs?: Record<string, never>,
	options?: { locale?: "en" | "de" },
) => string;

const catalog = m as unknown as Record<UnsubscribeMessageKey, SimpleMessage>;

/**
 * Resolves a non-interpolated localized message key.
 *
 * @param key - Catalog key.
 * @param locale - Active request locale.
 * @returns The localized message text.
 */
function text(
	key: UnsubscribeMessageKey,
	locale: ReturnType<typeof getLocale>,
): string {
	return catalog[key]({}, { locale });
}

/** Configuration for a signed unsubscribe-link handler. */
export type UnsubscribeHandlerConfig = {
	/** Token namespace; changing it would invalidate already-sent links. */
	purpose: string;
	/** Executes the opt-out for the token's user; false means no matching row. */
	disable: (userId: string) => Promise<boolean>;
	/** Localized catalog keys for this unsubscribe flow. */
	messages: {
		confirmTitle: UnsubscribeMessageKey;
		confirmBody: UnsubscribeMessageKey;
		confirmButton: UnsubscribeMessageKey;
		done: UnsubscribeMessageKey;
	};
};

/**
 * Extracts the unsubscribe token from the query string or (for a submitted
 * confirmation form) from a form-encoded POST body.
 *
 * @param request - Incoming request.
 * @returns The token, or null when absent.
 */
async function tokenFromRequest(request: Request): Promise<string | null> {
	const fromQuery = new URL(request.url).searchParams.get("token");
	if (fromQuery) return fromQuery;
	if (request.method !== "POST") return null;
	try {
		const form = await request.formData();
		const value = form.get("token");
		return typeof value === "string" && value.length > 0 ? value : null;
	} catch {
		return null;
	}
}

/**
 * Creates a handler for an email unsubscribe endpoint.
 *
 * Email scanners and link prefetchers issue GET requests automatically, so GET
 * must never change state: it only renders a confirmation page with a POST
 * form. POST performs the opt-out for both the form and RFC 8058 one-click
 * requests (which POST `List-Unsubscribe=One-Click` to the link URL).
 *
 * @param config - Token purpose, disable callback, and message keys.
 * @returns A request handler returning a localized HTML page.
 */
export function createUnsubscribeHandler(
	config: UnsubscribeHandlerConfig,
): (request: Request) => Promise<Response> {
	return async function handleUnsubscribe(request: Request) {
		const locale = getLocale();
		const page = appPageOptions(locale);
		const token = await tokenFromRequest(request);
		const userId = token ? verifySignedToken(config.purpose, token) : null;
		if (!token || !userId) {
			return htmlResponse(text("unsubscribe_invalid", locale), 400, page);
		}

		if (request.method !== "POST") {
			const bodyHtml = [
				`<h1>${escapeHtml(text(config.messages.confirmTitle, locale))}</h1>`,
				`<p>${escapeHtml(text(config.messages.confirmBody, locale))}</p>`,
				`<form method="post"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">${escapeHtml(text(config.messages.confirmButton, locale))}</button></form>`,
			].join("");
			return htmlPageResponse({
				lang: page.lang,
				title: page.title ?? "Weight Tracker",
				bodyHtml,
				status: 200,
			});
		}

		const disabled = await config.disable(userId);
		if (!disabled) {
			return htmlResponse(text("unsubscribe_invalid", locale), 404, page);
		}
		return htmlResponse(text(config.messages.done, locale), 200, page);
	};
}
