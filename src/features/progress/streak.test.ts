import { describe, expect, it } from "vitest";
import { currentStreak, longestStreak, weeklyConsistency } from "./streak";

describe("currentStreak", () => {
	it("returns 0 without entries", () => {
		expect(currentStreak([], "2026-01-05")).toBe(0);
	});

	it("counts consecutive days ending today", () => {
		expect(
			currentStreak(["2026-01-03", "2026-01-04", "2026-01-05"], "2026-01-05"),
		).toBe(3);
	});

	it("keeps the streak alive while today is still pending", () => {
		expect(currentStreak(["2026-01-03", "2026-01-04"], "2026-01-05")).toBe(2);
	});

	it("breaks the streak after a missed day", () => {
		expect(currentStreak(["2026-01-01", "2026-01-02"], "2026-01-05")).toBe(0);
	});

	it("ignores duplicates, unsorted input, and future dates", () => {
		expect(
			currentStreak(
				["2026-01-04", "2026-01-05", "2026-01-04", "2026-01-06"],
				"2026-01-05",
			),
		).toBe(2);
	});

	it("handles one entry today and one entry yesterday", () => {
		expect(currentStreak(["2026-01-05"], "2026-01-05")).toBe(1);
		expect(currentStreak(["2026-01-04"], "2026-01-05")).toBe(1);
	});
});

describe("longestStreak", () => {
	it("returns 0 without entries", () => {
		expect(longestStreak([])).toBe(0);
	});

	it("finds the longest consecutive run", () => {
		expect(
			longestStreak([
				"2026-01-01",
				"2026-01-02",
				"2026-01-03",
				"2026-01-06",
				"2026-01-07",
			]),
		).toBe(3);
	});

	it("handles duplicates, unsorted input, and a single date", () => {
		expect(longestStreak(["2026-01-02", "2026-01-02", "2026-01-01"])).toBe(2);
		expect(longestStreak(["2026-01-01"])).toBe(1);
	});
});

describe("weeklyConsistency", () => {
	it("counts unique logged days in the last seven days including today", () => {
		expect(
			weeklyConsistency(
				["2025-12-29", "2025-12-30", "2026-01-05", "2026-01-05", "2026-01-06"],
				"2026-01-05",
			),
		).toBe(2);
	});

	it("returns 0 without recent entries", () => {
		expect(weeklyConsistency([], "2026-01-05")).toBe(0);
		expect(weeklyConsistency(["2025-01-01"], "2026-01-05")).toBe(0);
	});
});
