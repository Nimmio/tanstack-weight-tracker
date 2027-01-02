import { describe, expect, it } from "vitest";
import { buildSeries } from "./buildSeries";
import { splitAtGaps } from "./gaps";

const split = (dates: string[], photos: string[] = []) =>
	splitAtGaps(
		buildSeries(
			dates.map((date) => ({ date, weightKg: 80 })),
			photos.map((date) => ({ date, count: 1 })),
		),
	);

describe("splitAtGaps", () => {
	it("handles an empty series", () => {
		expect(splitAtGaps([])).toEqual({ segments: [], gaps: [] });
	});

	it("keeps weekly entries connected", () => {
		expect(split(["2026-01-01", "2026-01-08"])).toEqual({
			segments: [0, 0],
			gaps: [],
		});
	});

	it("breaks after more than seven days", () => {
		expect(split(["2026-01-01", "2026-01-09"])).toEqual({
			segments: [0, 1],
			gaps: [[0, 1]],
		});
	});

	it("numbers three sections", () => {
		expect(
			split(["2026-01-01", "2026-01-02", "2026-02-01", "2026-03-01"]),
		).toEqual({
			segments: [0, 0, 1, 2],
			gaps: [
				[1, 2],
				[2, 3],
			],
		});
	});

	it("gives photo days inside a gap their own section", () => {
		expect(
			split(["2026-01-01", "2026-01-20"], ["2026-01-05", "2026-01-10"]),
		).toEqual({ segments: [0, 1, 2, 3], gaps: [[0, 3]] });
	});

	it("keeps photo days between close entries on the line", () => {
		expect(split(["2026-01-01", "2026-01-05"], ["2026-01-03"])).toEqual({
			segments: [0, 0, 0],
			gaps: [],
		});
	});

	it("separates photo days far outside the logged weights", () => {
		expect(split(["2026-02-01"], ["2026-01-01", "2026-03-01"])).toEqual({
			segments: [0, 1, 2],
			gaps: [],
		});
	});
});
