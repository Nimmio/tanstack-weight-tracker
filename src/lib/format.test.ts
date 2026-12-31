import { de, enUS } from "date-fns/locale";
import { afterEach, describe, expect, it } from "vitest";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { formatDate, formatNumber, getDateLocale } from "./format";

describe("format", () => {
	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it("maps the active app locale to a date-fns locale", () => {
		expect(getDateLocale()).toBe(enUS);

		overwriteGetLocale(() => "de");
		expect(getDateLocale()).toBe(de);
	});

	it("formats dates in the active language", () => {
		expect(formatDate("2026-01-15", "monthYear")).toBe("January 2026");

		overwriteGetLocale(() => "de");
		expect(formatDate("2026-01-15", "monthYear")).toBe("Januar 2026");
	});

	it("formats numbers in the active language", () => {
		expect(formatNumber(1234.5)).toBe("1,234.5");

		overwriteGetLocale(() => "de");
		expect(formatNumber(1234.5)).toBe("1.234,5");
	});
});
