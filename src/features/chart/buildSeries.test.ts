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
				{ id: "p1", takenOn: "2026-01-02" },
				{ id: "p2", takenOn: "2026-01-01" },
			],
		);

		expect(series.map((point) => point.date)).toEqual([
			"2026-01-01",
			"2026-01-02",
			"2026-01-03",
		]);
		expect(series[0]).toMatchObject({ weightKg: 73, photos: [{ id: "p2" }] });
		expect(series[1]).toMatchObject({ weightKg: null, photos: [{ id: "p1" }] });
		expect(series[2]).toMatchObject({ weightKg: 71, photos: [] });
	});

	it("groups multiple photos on the same day", () => {
		const series = buildSeries(
			[],
			[
				{ id: "b", takenOn: "2026-01-01" },
				{ id: "a", takenOn: "2026-01-01" },
			],
		);

		expect(series).toHaveLength(1);
		expect(series[0].photos.map((photo) => photo.id)).toEqual(["a", "b"]);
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
			[{ id: "p1", takenOn: "2026-01-04" }],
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
		const photos = [{ id: "p1", takenOn: "2026-01-01" }];
		buildSeries([], photos);
		expect(photos).toEqual([{ id: "p1", takenOn: "2026-01-01" }]);
	});
});
