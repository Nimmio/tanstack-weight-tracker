import { describe, expect, it } from "vitest";
import { cookieName } from "#/paraglide/runtime";
import {
	localeRedirectPath,
	localeRedirectResponse,
	preferredBrowserLocale,
} from "./locale-redirect";

type RequestOptions = {
	accept?: string;
	language?: string | null;
	locale?: string | null;
	method?: string;
};

function pageRequest(
	path: string,
	{
		accept = "text/html,application/xhtml+xml,*/*;q=0.8",
		language = null,
		locale = "de",
		method = "GET",
	}: RequestOptions = {},
): Request {
	const headers = new Headers({ accept });
	if (language) headers.set("accept-language", language);
	if (locale) headers.set("cookie", `other=1; ${cookieName}=${locale}`);
	return new Request(`http://localhost:3000${path}`, { headers, method });
}

describe("preferredBrowserLocale", () => {
	it.each<[string | null, "en" | "de"]>([
		["de-DE,de;q=0.9,en;q=0.8", "de"],
		["en-US,de;q=0.5", "en"],
		["fr,de;q=0.7", "de"],
		["en;q=0.5, DE-at;q=0.9", "de"],
		["de;q=0,en;q=0.1", "en"],
		["de;q=0", "en"],
		["de;q=abc", "en"],
		["fr,*;q=0.5", "en"],
		["", "en"],
		[null, "en"],
	])("reads %s as %s", (header, expected) => {
		expect(preferredBrowserLocale(header)).toBe(expected);
	});
});

describe("localeRedirectPath", () => {
	it.each([
		["/", "/de/"],
		["/history?x=1", "/de/history?x=1"],
		["/login", "/de/login"],
		// Only whole segments are excluded.
		["/demo", "/de/demo"],
		// A path that looks like another host stays on this one.
		["//evil.example/x", "/de//evil.example/x"],
	])("sends %s to %s", (path, expected) => {
		expect(localeRedirectPath(pageRequest(path))).toBe(expected);
	});

	it("also handles HEAD requests", () => {
		expect(localeRedirectPath(pageRequest("/", { method: "HEAD" }))).toBe(
			"/de/",
		);
	});

	it("follows a German browser without a stored choice", () => {
		for (const locale of [null, "fr"]) {
			const request = pageRequest("/history", { locale, language: "de-DE" });
			expect(localeRedirectPath(request)).toBe("/de/history");
		}
	});

	it("lets an English cookie beat a German browser", () => {
		const request = pageRequest("/history", {
			locale: "en",
			language: "de-DE",
		});
		expect(localeRedirectPath(request)).toBeNull();
	});

	it.each([
		"/de/history",
		"/api/auth/get-session",
		"/_serverFn/abc",
		"/assets/index",
	])("never redirects %s for a German browser", (path) => {
		const request = pageRequest(path, { locale: null, language: "de-DE" });
		expect(localeRedirectPath(request)).toBeNull();
	});

	it.each([
		"/de",
		"/de/",
		"/de/history",
		"/DE/history",
		"/api/export",
		"/_serverFn/abc",
		"/assets/index",
		"/manifest.webmanifest",
		"/sw.js",
	])("leaves %s alone", (path) => {
		expect(localeRedirectPath(pageRequest(path))).toBeNull();
	});

	it.each<[string, RequestOptions]>([
		["the cookie is English", { locale: "en" }],
		["there is no cookie", { locale: null }],
		["the cookie is unsupported", { locale: "fr" }],
		["the method is POST", { method: "POST" }],
		["the client wants JSON", { accept: "application/json" }],
	])("does not redirect when %s", (_case, options) => {
		expect(localeRedirectPath(pageRequest("/history", options))).toBeNull();
	});

	it("never redirects its own target again", () => {
		for (const path of ["/", "/history", "//evil.example/x"]) {
			const target = localeRedirectPath(pageRequest(path));
			expect(target).not.toBeNull();
			expect(localeRedirectPath(pageRequest(target ?? ""))).toBeNull();
		}
	});
});

describe("localeRedirectResponse", () => {
	it("answers with an uncacheable relative redirect", () => {
		const response = localeRedirectResponse(pageRequest("/history?x=1"));

		expect(response?.status).toBe(307);
		expect(response?.headers.get("location")).toBe("/de/history?x=1");
		expect(response?.headers.get("cache-control")).toBe("no-store");
		expect(response?.headers.get("vary")).toBe(
			"Cookie, Accept, Accept-Language",
		);
	});

	it("does not remember a language taken from the browser", () => {
		const response = localeRedirectResponse(
			pageRequest("/", { locale: null, language: "de" }),
		);

		expect(response?.headers.get("location")).toBe("/de/");
		expect(response?.headers.has("set-cookie")).toBe(false);
	});

	it("returns null when the request should be served", () => {
		expect(localeRedirectResponse(pageRequest("/de/history"))).toBeNull();
	});
});
