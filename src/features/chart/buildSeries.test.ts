import { describe, expect, it } from "vitest";
import { buildSeries } from "./buildSeries";

describe("buildSeries", () => {
	it("merges weights and photos in ascending date order", () => {
		const series = buildSeries(
			[
				{ date: "2026-01-03", weightKg: 71 },
				{ date: "2026-01-01", weightKg: 73 },
			],
			[
				{ date: "2026-01-02", count: 1 },
				{ date: "2026-01-01", count: 2 },
			],
		);

		expect(series.map((point) => point.date)).toEqual([
			"2026-01-01",
			"2026-01-02",
			"2026-01-03",
		]);
		expect(series[0]).toMatchObject({
			weightKg: 73,
			hasWeight: true,
			photoCount: 2,
		});
		expect(series[1]).toMatchObject({
			weightKg: null,
			hasWeight: false,
			photoCount: 1,
		});
		expect(series[2]).toMatchObject({ weightKg: 71, photoCount: 0 });
	});

	it("carries the entry note for tooltips", () => {
		const series = buildSeries(
			[{ date: "2026-01-01", weightKg: 72, note: "After run" }],
			[],
		);

		expect(series[0]).toMatchObject({ note: "After run" });
	});

	it("adds the moving average to each date once there are enough entries", () => {
		const series = buildSeries(
			[
				{ date: "2026-01-01", weightKg: 80 },
				{ date: "2026-01-02", weightKg: 78 },
				{ date: "2026-01-03", weightKg: 76 },
			],
			[{ date: "2026-01-04", count: 1 }],
		);

		expect(series.map((point) => point.avgKg)).toEqual([null, null, 78, 78]);
	});

	it("leaves the average null until three entries fall in the window", () => {
		const series = buildSeries(
			[
				{ date: "2026-01-01", weightKg: 80 },
				{ date: "2026-01-02", weightKg: 78 },
			],
			[],
		);

		expect(series.map((point) => point.avgKg)).toEqual([null, null]);
	});

	it("returns an empty series without data", () => {
		expect(buildSeries([], [])).toEqual([]);
	});

	it("does not mutate the inputs", () => {
		const days = [{ date: "2026-01-01", count: 1 }];
		buildSeries([{ date: "2026-01-01", weightKg: 70 }], days);
		expect(days).toEqual([{ date: "2026-01-01", count: 1 }]);
	});
});
