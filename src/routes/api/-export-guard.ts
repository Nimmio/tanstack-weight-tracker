/**
 * Blocks cross-site GET requests to an endpoint that has side effects or can
 * trigger expensive work.
 *
 * Browsers send `Sec-Fetch-Site` on navigation/fetch requests. `same-origin`
 * and `none` (direct navigation, bookmarks) are allowed; `cross-site` and
 * `same-site` are rejected. A missing header is allowed for old browsers and
 * non-browser clients such as curl.
 *
 * @param headers - Incoming request headers.
 * @returns A 403 response when the request originates from another site,
 * otherwise null.
 */
export function blockedCrossSiteRequest(headers: Headers): Response | null {
	const site = headers.get("sec-fetch-site")?.trim().toLowerCase();
	if (!site) return null;
	if (site === "same-origin" || site === "none") return null;
	return Response.json(
		{ error: "Cross-site request blocked" },
		{ status: 403 },
	);
}
