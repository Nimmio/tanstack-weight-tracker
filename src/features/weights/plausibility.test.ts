import { describe, expect, it } from "vitest";
import { addDaysIso } from "#/lib/dates";
import { findUnusualRows, findUnusualWeight } from "./plausibility";

const at = (date: string, weightKg: number) => ({ date, weightKg });

describe("findUnusualWeight", () => {
	it.each([
		["typo next to the last entry", 28.6, "2026-01-02", true],
		["exactly 3.0 kg after one day", 79.6, "2026-01-02", false],
		["3.1 kg after one day", 79.5, "2026-01-02", true],
		["3.3 kg after two days", 79.3, "2026-01-03", false],
		["10 kg after 30 days", 72.6, "2026-01-31", false],
		["10.1 kg after 30 days", 72.5, "2026-01-31", true],
		["backdated entry", 28.6, "2025-12-31", true],
	])("%s", (_name, weightKg, date, unusual) => {
		const result = findUnusualWeight(at(date, weightKg), [
			at("2026-01-01", 82.6),
		]);
		expect(result !== null).toBe(unusual);
	});

	it("reports the compared entry and the distance", () => {
		const result = findUnusualWeight(at("2026-01-04", 28.6), [
			at("2026-01-03", 82.6),
			at("2026-01-01", 30),
		]);
		expect(result).toMatchObject({ date: "2026-01-03", weightKg: 82.6 });
		expect(result?.diffKg).toBeCloseTo(54);
	});

	it("ignores an entry on the same day", () => {
		expect(
			findUnusualWeight(at("2026-01-02", 82.6), [
				at("2026-01-02", 28.6),
				at("2026-01-01", 82.5),
			]),
		).toBeNull();
	});

	it("prefers the closer weight when two entries are equally near", () => {
		const entries = [at("2026-01-01", 82.6), at("2026-01-03", 70)];
		expect(findUnusualWeight(at("2026-01-02", 71), entries)).toBeNull();
		expect(
			findUnusualWeight(at("2026-01-02", 71), [...entries].reverse()),
		).toBeNull();
	});

	it("returns null without an entry to compare", () => {
		expect(findUnusualWeight(at("2026-01-02", 28.6), [])).toBeNull();
	});
});

describe("findUnusualRows", () => {
	it("compares rows with imported and stored entries", () => {
		const typo = at("2026-01-03", 28.6);
		expect(
			findUnusualRows(
				[at("2026-01-04", 82.4), typo, at("2026-01-02", 82.5)],
				[at("2026-01-01", 82.6), at("2026-01-05", 82.3)],
			),
		).toEqual([typo]);
	});

	it("ignores the stored entry of the same day", () => {
		expect(
			findUnusualRows([at("2026-01-01", 82.6)], [at("2026-01-01", 28.6)]),
		).toEqual([]);
	});

	it("checks 5,000 rows in under 200 ms", () => {
		const rows = Array.from({ length: 5000 }, (_, index) =>
			at(addDaysIso("2010-01-01", index), index === 2500 ? 28.6 : 82.6),
		);
		const start = performance.now();
		const result = findUnusualRows(rows, rows);
		expect(performance.now() - start).toBeLessThan(200);
		expect(result).toHaveLength(1);
	});
});
