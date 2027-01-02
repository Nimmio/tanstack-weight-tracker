import { afterEach, describe, expect, it } from "vitest";
import {
	fromAxisTime,
	getTimeDomain,
	getTimeTicks,
	needsYearLabels,
	toAxisTime,
} from "./timeScale";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("toAxisTime", () => {
	const originalTimeZone = process.env.TZ;
	afterEach(() => {
		if (originalTimeZone === undefined) {
			delete process.env.TZ;
		} else {
			process.env.TZ = originalTimeZone;
		}
	});

	it.each(["Europe/Berlin", "Pacific/Kiritimati", "Pacific/Pago_Pago"])(
		"keeps days equally long and round-trips in %s",
		(timeZone) => {
			process.env.TZ = timeZone;

			// Berlin switches to summer time on 2026-03-29.
			expect(toAxisTime("2026-03-30") - toAxisTime("2026-03-28")).toBe(
				2 * DAY_MS,
			);
			expect(fromAxisTime(toAxisTime("2026-03-29"))).toBe("2026-03-29");
		},
	);
});

describe("getTimeDomain", () => {
	it("spans the first to the last date", () => {
		expect(getTimeDomain(["2026-01-01", "2026-01-02", "2026-02-01"])).toEqual([
			toAxisTime("2026-01-01"),
			toAxisTime("2026-02-01"),
		]);
	});

	it("centers a single date", () => {
		expect(getTimeDomain(["2026-01-01"])).toEqual([
			toAxisTime("2025-12-31"),
			toAxisTime("2026-01-02"),
		]);
	});

	it("has no domain without dates", () => {
		expect(getTimeDomain([])).toBeUndefined();
	});
});

describe("getTimeTicks", () => {
	const ticks = (dates: string[], max: number) =>
		getTimeTicks(dates, max).map(fromAxisTime);

	it("handles none, one, and two neighboring dates without repeats", () => {
		expect(ticks([], 6)).toEqual([]);
		expect(ticks(["2026-01-01"], 6)).toEqual(["2026-01-01"]);
		expect(ticks(["2026-01-01", "2026-01-02"], 6)).toEqual([
			"2026-01-01",
			"2026-01-02",
		]);
	});

	it("spreads ticks by time, not by entry", () => {
		expect(ticks(["2026-01-01", "2026-01-02", "2026-01-31"], 4)).toEqual([
			"2026-01-01",
			"2026-01-11",
			"2026-01-21",
			"2026-01-31",
		]);
	});

	it("limits and deduplicates ticks over long ranges", () => {
		const result = ticks(["2016-01-01", "2026-01-01"], 5);
		expect(new Set(result).size).toBe(5);
		expect(result[0]).toBe("2016-01-01");
		expect(result[4]).toBe("2026-01-01");
	});
});

describe("needsYearLabels", () => {
	it("adds the year once day and month could repeat", () => {
		expect(needsYearLabels([])).toBe(false);
		expect(needsYearLabels(["2026-01-01", "2026-12-31"])).toBe(false);
		expect(needsYearLabels(["2026-01-01", "2027-01-01"])).toBe(true);
	});

	it("adds the year for long spans across New Year", () => {
		// 364 days
		expect(needsYearLabels(["2026-01-02", "2027-01-01"])).toBe(true);
		// 90 days
		expect(needsYearLabels(["2026-11-01", "2027-01-30"])).toBe(false);
	});
});
