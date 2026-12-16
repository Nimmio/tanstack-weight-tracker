import { describe, expect, it } from "vitest";
import {
	addDaysIso,
	daysBetweenIso,
	formatIsoDate,
	isFutureIsoDate,
	isValidIsoDate,
	parseIsoDate,
} from "./dates";

describe("dates", () => {
	it("formats local dates without time zone shifts", () => {
		expect(formatIsoDate(new Date(2026, 0, 5, 0, 30))).toBe("2026-01-05");
	});

	it("parses dates at local noon", () => {
		const date = parseIsoDate("2026-03-29");
		expect(date.getFullYear()).toBe(2026);
		expect(date.getMonth()).toBe(2);
		expect(date.getDate()).toBe(29);
		expect(date.getHours()).toBe(12);
	});

	it("validates real calendar dates", () => {
		expect(isValidIsoDate("2026-02-28")).toBe(true);
		expect(isValidIsoDate("2024-02-29")).toBe(true);
		expect(isValidIsoDate("2026-02-30")).toBe(false);
		expect(isValidIsoDate("2026-2-3")).toBe(false);
		expect(isValidIsoDate("not-a-date")).toBe(false);
	});

	it("detects future dates", () => {
		expect(isFutureIsoDate("2026-01-02", "2026-01-01")).toBe(true);
		expect(isFutureIsoDate("2026-01-01", "2026-01-01")).toBe(false);
		expect(isFutureIsoDate("2025-12-31", "2026-01-01")).toBe(false);
	});

	it("adds days across month and year boundaries", () => {
		expect(addDaysIso("2026-01-31", 1)).toBe("2026-02-01");
		expect(addDaysIso("2026-01-01", -1)).toBe("2025-12-31");
		expect(addDaysIso("2024-02-28", 1)).toBe("2024-02-29");
	});

	it("counts days between plain dates", () => {
		expect(daysBetweenIso("2026-01-01", "2026-01-08")).toBe(7);
		expect(daysBetweenIso("2026-01-08", "2026-01-01")).toBe(-7);
		expect(daysBetweenIso("2026-01-01", "2026-01-01")).toBe(0);
	});
});
