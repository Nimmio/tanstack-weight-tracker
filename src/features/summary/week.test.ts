import { describe, expect, it } from "vitest";
import { lastWeekStart, weekSummary } from "./week";

const goal = { targetWeightKg: 70, startWeightKg: 80 };

describe("weekSummary", () => {
	it("returns null for weeks without data", () => {
		expect(weekSummary([], null, "2026-01-05")).toBeNull();
		expect(
			weekSummary([{ date: "2026-01-01", weightKg: 80 }], null, "2026-01-05"),
		).toBeNull();
	});

	it("summarizes entries inside the Monday-to-Sunday week", () => {
		const summary = weekSummary(
			[
				{ date: "2026-01-05", weightKg: 80 },
				{ date: "2026-01-07", weightKg: 78 },
				{ date: "2026-01-11", weightKg: 76 },
				{ date: "2026-01-12", weightKg: 74 },
			],
			null,
			"2026-01-05",
		);

		expect(summary).toEqual({
			weekStart: "2026-01-05",
			weekEnd: "2026-01-11",
			startWeightKg: 80,
			endWeightKg: 76,
			changeKg: -4,
			averageKg: 78,
			entriesLogged: 3,
			streak: 1,
			goalProgress: null,
		});
	});

	it("sorts unsorted entries and computes goal progress", () => {
		const summary = weekSummary(
			[
				{ date: "2026-01-09", weightKg: 76 },
				{ date: "2026-01-06", weightKg: 80 },
			],
			goal,
			"2026-01-05",
		);

		expect(summary?.startWeightKg).toBe(80);
		expect(summary?.endWeightKg).toBe(76);
		expect(summary?.changeKg).toBe(-4);
		expect(summary?.averageKg).toBe(78);
		expect(summary?.goalProgress).toBe(40);
	});

	it("uses the trailing streak at the end of the week", () => {
		const summary = weekSummary(
			[
				{ date: "2026-01-03", weightKg: 81 },
				{ date: "2026-01-04", weightKg: 80 },
				{ date: "2026-01-05", weightKg: 79 },
			],
			null,
			"2026-01-05",
		);

		expect(summary?.streak).toBe(3);
	});
});

describe("lastWeekStart", () => {
	it("returns the previous Monday for any day of the week", () => {
		expect(lastWeekStart("2026-01-05")).toBe("2025-12-29"); // Monday
		expect(lastWeekStart("2026-01-07")).toBe("2025-12-29"); // Wednesday
		expect(lastWeekStart("2026-01-11")).toBe("2025-12-29"); // Sunday
		expect(lastWeekStart("2026-01-12")).toBe("2026-01-05"); // next Monday
	});
});
