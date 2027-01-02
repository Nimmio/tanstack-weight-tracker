import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieMaxAge, cookieName } from "#/paraglide/runtime";
import { chooseLocale } from "./locale-preference";

const mocks = vi.hoisted(() => ({ setLocale: vi.fn() }));

vi.mock("#/paraglide/runtime", async (importOriginal) => {
	const actual = await importOriginal<typeof import("#/paraglide/runtime")>();
	return { ...actual, setLocale: mocks.setLocale };
});

describe("chooseLocale", () => {
	beforeEach(() => {
		mocks.setLocale.mockReset();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it.each(["de", "en"] as const)("remembers %s before switching", (locale) => {
		let cookieWhenSwitching = "";
		mocks.setLocale.mockImplementation(() => {
			cookieWhenSwitching = document.cookie;
		});

		chooseLocale(locale);

		expect(mocks.setLocale).toHaveBeenCalledWith(locale);
		expect(cookieWhenSwitching).toContain(`${cookieName}=${locale}`);
	});

	it("writes a long-lived cookie for the whole site", () => {
		const write = vi.spyOn(document, "cookie", "set");

		chooseLocale("de");

		expect(write).toHaveBeenCalledWith(
			`${cookieName}=de; path=/; max-age=${cookieMaxAge}; samesite=lax`,
		);
	});

	it("still switches when cookies are blocked", () => {
		vi.spyOn(document, "cookie", "set").mockImplementation(() => {
			throw new Error("blocked");
		});

		chooseLocale("de");

		expect(mocks.setLocale).toHaveBeenCalledWith("de");
	});
});
