import { emailLocaleFromCookie } from "#/lib/email";

/**
 * Paths that never serve a localized page. `/de` is included so a redirect can
 * never lead to another one.
 */
const EXCLUDED_PATH = /^\/(?:de|api|_serverFn|assets)(?:\/|$)/i;
const FILE_PATH = /\.[^/]+$/;

/**
 * Picks the supported language the browser prefers.
 *
 * @param header - The `Accept-Language` header value, if any.
 * @returns The supported language with the highest quality, or English when the
 * header names none.
 */
export function preferredBrowserLocale(header: string | null): "en" | "de" {
	const ranked = (header ?? "")
		.split(",")
		.map((entry) => {
			const [tag = "", ...params] = entry.split(";").map((part) => part.trim());
			const quality = params.find((param) => param.startsWith("q="));
			return {
				language: tag.toLowerCase().split("-")[0],
				quality: quality ? Number(quality.slice(2)) : 1,
			};
		})
		.filter(({ quality }) => quality > 0)
		// Sorting is stable, so equal qualities keep the order of the header.
		.sort((a, b) => b.quality - a.quality);

	for (const { language } of ranked) {
		if (language === "en" || language === "de") return language;
	}
	return "en";
}

/**
 * Finds the German URL for a page request without a language prefix when the
 * user chose German earlier or, without a stored choice, the browser prefers it.
 *
 * The result is always a path starting with `/de/`, so it cannot point to
 * another host. `Accept` is checked instead of `Sec-Fetch-Dest` because browsers
 * omit the latter over plain HTTP.
 *
 * @param request - The incoming request.
 * @returns The path and query to redirect to, or null to serve the request.
 */
export function localeRedirectPath(request: Request): string | null {
	if (request.method !== "GET" && request.method !== "HEAD") return null;
	if (!request.headers.get("accept")?.includes("text/html")) return null;
	const locale =
		emailLocaleFromCookie(request.headers) ??
		preferredBrowserLocale(request.headers.get("accept-language"));
	if (locale !== "de") return null;

	const { pathname, search } = new URL(request.url);
	if (EXCLUDED_PATH.test(pathname) || FILE_PATH.test(pathname)) return null;
	return `/de${pathname}${search}`;
}

/**
 * Builds the redirect to the user's language, if one is needed. It sets no
 * cookie, which stays the sign of an explicit choice.
 *
 * `Location` stays relative because the host in `request.url` can be wrong
 * behind a proxy. The redirect depends on request headers and must not be cached.
 *
 * @param request - The incoming request.
 * @returns The redirect response, or null to serve the request.
 */
export function localeRedirectResponse(request: Request): Response | null {
	const location = localeRedirectPath(request);
	if (!location) return null;
	return new Response(null, {
		status: 307,
		headers: {
			Location: location,
			"Cache-Control": "no-store",
			Vary: "Cookie, Accept, Accept-Language",
		},
	});
}
