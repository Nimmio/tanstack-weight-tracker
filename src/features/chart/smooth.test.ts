import { describe, expect, it } from "vitest";
import { movingAverage } from "./smooth";

describe("movingAverage", () => {
	it("returns an empty array without points", () => {
		expect(movingAverage([])).toEqual([]);
	});

	it("returns null until there are three points in the window", () => {
		expect(
			movingAverage([
				{ date: "2026-01-01", weightKg: 80 },
				{ date: "2026-01-02", weightKg: 78 },
			]),
		).toEqual([null, null]);
	});

	it("averages entries in the last seven calendar days", () => {
		expect(
			movingAverage([
				{ date: "2026-01-01", weightKg: 80 },
				{ date: "2026-01-02", weightKg: 78 },
				{ date: "2026-01-03", weightKg: 76 },
			]),
		).toEqual([null, null, 78]);
	});

	it("includes the edge of the seven-day window and drops older points", () => {
		const result = movingAverage([
			{ date: "2026-01-01", weightKg: 80 },
			{ date: "2026-01-02", weightKg: 78 },
			{ date: "2026-01-07", weightKg: 75 },
			{ date: "2026-01-08", weightKg: 74 },
		]);

		expect(result[2]).toBeCloseTo((80 + 78 + 75) / 3);
		expect(result[3]).toBeCloseTo((78 + 75 + 74) / 3);
	});

	it("starts over after a gap longer than the window", () => {
		expect(
			movingAverage([
				{ date: "2026-01-01", weightKg: 80 },
				{ date: "2026-01-02", weightKg: 78 },
				{ date: "2026-01-03", weightKg: 76 },
				{ date: "2026-01-20", weightKg: 72 },
				{ date: "2026-01-21", weightKg: 71 },
			]),
		).toEqual([null, null, 78, null, null]);
	});

	it("sorts input without mutating it", () => {
		const points = [
			{ date: "2026-01-03", weightKg: 76 },
			{ date: "2026-01-01", weightKg: 80 },
			{ date: "2026-01-02", weightKg: 78 },
		];

		expect(movingAverage(points)).toEqual([null, null, 78]);
		expect(points.map((point) => point.date)).toEqual([
			"2026-01-03",
			"2026-01-01",
			"2026-01-02",
		]);
	});

	it("supports photo-only days without counting them as entries", () => {
		expect(
			movingAverage([
				{ date: "2026-01-01", weightKg: 80 },
				{ date: "2026-01-02", weightKg: 78 },
				{ date: "2026-01-03", weightKg: null },
				{ date: "2026-01-04", weightKg: 76 },
			]),
		).toEqual([null, null, null, 78]);
	});

	it("respects a custom window size", () => {
		expect(
			movingAverage(
				[
					{ date: "2026-01-01", weightKg: 80 },
					{ date: "2026-01-02", weightKg: 78 },
					{ date: "2026-01-04", weightKg: 76 },
				],
				3,
			),
		).toEqual([null, null, null]);
	});
});
