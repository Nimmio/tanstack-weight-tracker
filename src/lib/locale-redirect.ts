import { emailLocaleFromCookie } from "#/lib/email";

/**
 * Paths that never serve a localized page. `/de` is included so a redirect can
 * never lead to another one.
 */
const EXCLUDED_PATH = /^\/(?:de|api|_serverFn|assets)(?:\/|$)/i;
const FILE_PATH = /\.[^/]+$/;

/**
 * Finds the German URL for a page request without a language prefix when the
 * user explicitly chose German earlier.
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
	if (emailLocaleFromCookie(request.headers) !== "de") return null;

	const { pathname, search } = new URL(request.url);
	if (EXCLUDED_PATH.test(pathname) || FILE_PATH.test(pathname)) return null;
	return `/de${pathname}${search}`;
}

/**
 * Builds the redirect to the remembered language, if one is needed.
 *
 * `Location` stays relative because the host in `request.url` can be wrong
 * behind a proxy. The redirect depends on the cookie and must not be cached.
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
			Vary: "Cookie, Accept",
		},
	});
}
