import { afterEach, describe, expect, it } from "vitest";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { formatDecimalInput, parseDecimalInput } from "./decimal-input";

describe("decimal input", () => {
	afterEach(() => {
		overwriteGetLocale(() => "en");
	});

	it.each([
		["80,7", 80.7],
		["80.7", 80.7],
		[" 80,7 ", 80.7],
		["80", 80],
		["80,", 80],
		[",5", 0.5],
		["-1,5", -1.5],
	])("parses %j", (raw, expected) => {
		expect(parseDecimalInput(raw)).toBe(expected);
	});

	it.each([
		"",
		"  ",
		"abc",
		"1,2,3",
		"1.234,5",
		",",
		"-",
		"1e3",
		"Infinity",
	])("rejects %j", (raw) => {
		expect(parseDecimalInput(raw)).toBeNull();
	});

	it("rejects digits that overflow to Infinity", () => {
		expect(parseDecimalInput("9".repeat(400))).toBeNull();
	});

	it("formats with the decimal separator of the app language", () => {
		expect(formatDecimalInput(80.7)).toBe("80.7");
		expect(formatDecimalInput(1234)).toBe("1234");

		overwriteGetLocale(() => "de");
		expect(formatDecimalInput(80.7)).toBe("80,7");
		expect(formatDecimalInput(80)).toBe("80");
		expect(parseDecimalInput(formatDecimalInput(80.7))).toBe(80.7);
	});
});
