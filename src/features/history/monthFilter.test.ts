import { describe, expect, it } from "vitest";
import {
	ALL_MONTHS,
	filterByMonth,
	resolveEffectiveMonth,
} from "./monthFilter";

describe("resolveEffectiveMonth", () => {
	it("keeps all months selected", () => {
		expect(resolveEffectiveMonth(ALL_MONTHS, ["2026-01"])).toBe(ALL_MONTHS);
	});

	it("keeps a month that still has entries", () => {
		expect(resolveEffectiveMonth("2026-01", ["2026-02", "2026-01"])).toBe(
			"2026-01",
		);
	});

	it("falls back to all months after the month disappears", () => {
		expect(resolveEffectiveMonth("2026-01", ["2026-02"])).toBe(ALL_MONTHS);
		expect(resolveEffectiveMonth("2026-01", [])).toBe(ALL_MONTHS);
	});
});

describe("filterByMonth", () => {
	const entries = [
		{ id: "a", date: "2026-01-02" },
		{ id: "b", date: "2026-02-01" },
		{ id: "c", date: "2026-01-20" },
	];

	it("returns all entries for all months", () => {
		expect(filterByMonth(entries, ALL_MONTHS)).toEqual(entries);
	});

	it("returns only the matching month", () => {
		expect(filterByMonth(entries, "2026-01").map((entry) => entry.id)).toEqual([
			"a",
			"c",
		]);
	});
});
