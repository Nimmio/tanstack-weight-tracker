import { cookieMaxAge, cookieName, setLocale } from "#/paraglide/runtime";

/**
 * Applies a language the user picked explicitly and remembers it in the locale
 * cookie, so unprefixed URLs such as the PWA start page open in that language.
 * This must stay the only writer of the cookie: the server treats it as an
 * explicit choice.
 *
 * @param locale - The chosen language.
 */
export function chooseLocale(locale: "en" | "de"): void {
	const secure = window.location.protocol === "https:" ? "; secure" : "";
	try {
		// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is unavailable over plain HTTP.
		document.cookie = `${cookieName}=${locale}; path=/; max-age=${cookieMaxAge}; samesite=lax${secure}`;
	} catch {
		// Blocked cookies must not prevent the language switch.
	}
	void setLocale(locale);
}
