import { afterEach, describe, expect, it, vi } from "vitest";
import {
	addDaysIso,
	daysBetweenIso,
	formatIsoDate,
	isFutureIsoDate,
	isValidIsoDate,
	parseIsoDate,
} from "./dates";

describe("dates", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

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

	it("allows one day of tolerance beyond UTC today", () => {
		expect(isFutureIsoDate("2026-01-02", "2026-01-01")).toBe(false);
		expect(isFutureIsoDate("2026-01-03", "2026-01-01")).toBe(true);
		expect(isFutureIsoDate("2026-01-01", "2026-01-01")).toBe(false);
		expect(isFutureIsoDate("2025-12-31", "2026-01-01")).toBe(false);
	});

	it("accepts local today at 00:30 in Europe/Berlin, UTC+14, and UTC-12", () => {
		vi.useFakeTimers();

		// 00:30 on Jan 2 in Berlin (UTC+1) is still Jan 1 in UTC.
		vi.setSystemTime(new Date("2026-01-01T23:30:00.000Z"));
		expect(isFutureIsoDate("2026-01-02")).toBe(false);
		expect(isFutureIsoDate("2026-01-03")).toBe(true);

		// 00:30 on Jan 2 in UTC+14 is Jan 1 10:30 in UTC.
		vi.setSystemTime(new Date("2026-01-01T10:30:00.000Z"));
		expect(isFutureIsoDate("2026-01-02")).toBe(false);
		expect(isFutureIsoDate("2026-01-03")).toBe(true);

		// 00:30 on Jan 1 in UTC-12 is Jan 1 12:30 in UTC.
		vi.setSystemTime(new Date("2026-01-01T12:30:00.000Z"));
		expect(isFutureIsoDate("2026-01-01")).toBe(false);
		expect(isFutureIsoDate("2026-01-03")).toBe(true);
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
