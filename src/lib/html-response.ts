import { m } from "#/paraglide/messages";
import { getLocale } from "#/paraglide/runtime";

const PAGE_STYLE =
	"font-family:system-ui,sans-serif;max-width:28rem;margin:3rem auto;padding:0 1rem;line-height:1.5";

/**
 * Escapes text for safe interpolation into HTML text or double-quoted
 * attributes.
 *
 * @param value - Untrusted text.
 * @returns HTML-safe text.
 */
export function escapeHtml(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

/** Options for rendering a minimal standalone HTML page. */
export type HtmlPageOptions = {
	/** Page language used for the `lang` attribute and number formatting. */
	lang?: string;
	/** Document title. */
	title: string;
	/** Trusted, already escaped HTML for the body. */
	bodyHtml: string;
	/** HTTP status code. */
	status: number;
};

/**
 * Builds a minimal HTML document for email-link landing pages.
 *
 * @param options - Page title, body markup, language, and status.
 * @returns An HTML response.
 */
export function htmlPageResponse({
	lang = getLocale(),
	title,
	bodyHtml,
	status,
}: HtmlPageOptions): Response {
	return new Response(
		`<!doctype html><html lang="${escapeHtml(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title></head><body style="${PAGE_STYLE}">${bodyHtml}</body></html>`,
		{
			status,
			headers: {
				"Content-Type": "text/html; charset=utf-8",
				"Cache-Control": "no-store",
			},
		},
	);
}

/** Options for {@link htmlResponse}. */
export type HtmlResponseOptions = {
	/** Page title. */
	title?: string;
	/** Language for the `lang` attribute. */
	lang?: string;
	/** Label and destination for the optional link below the message. */
	link?: { href: string; label: string };
};

/**
 * Returns the localized app root path. German pages live under `/de/`, English
 * is the base locale at `/`; keeping this mapping in one place prevents links
 * in email landing pages from drifting apart.
 *
 * @param locale - Active request locale.
 * @returns The app homepage path for that locale.
 */
export function appHomePath(locale: ReturnType<typeof getLocale>): string {
	return locale === "de" ? "/de/" : "/";
}

/**
 * Builds the shared page options used by email-link landing pages
 * (confirmation and unsubscribe): localized title, language, and a back link
 * to the app in the recipient's language.
 *
 * @param locale - Active request locale.
 * @returns Title, language, and link options.
 */
export function appPageOptions(
	locale: ReturnType<typeof getLocale>,
): HtmlResponseOptions {
	return {
		lang: locale,
		title: m.app_title({}, { locale }),
		link: {
			href: appHomePath(locale),
			label: m.open_app({}, { locale }),
		},
	};
}

/**
 * Renders a simple message page with an optional link. The message is escaped
 * because it may include caller-provided or translated text.
 *
 * @param message - Plain-text message.
 * @param status - HTTP status code.
 * @param options - Optional title, language, and link.
 * @returns An HTML response.
 */
export function htmlResponse(
	message: string,
	status: number,
	options: HtmlResponseOptions = {},
): Response {
	const lang = options.lang ?? getLocale();
	const linkHtml = options.link
		? `<p><a href="${escapeHtml(options.link.href)}">${escapeHtml(options.link.label)}</a></p>`
		: "";
	return htmlPageResponse({
		lang,
		status,
		title: options.title ?? "Weight Tracker",
		bodyHtml: `<p>${escapeHtml(message)}</p>${linkHtml}`,
	});
}
