import { describe, expect, it } from "vitest";
import { tapeBounds, tapeTicks, tapeValueAfterDrag } from "./tape";

const kg = tapeBounds("KG");

describe("tapeBounds", () => {
	it("stays inside the allowed weight in both units", () => {
		expect(kg).toEqual({ min: 20, max: 500 });
		expect(tapeBounds("LB")).toEqual({ min: 44.1, max: 1102.3 });
	});
});

describe("tapeValueAfterDrag", () => {
	it.each([
		[80.9, -10, 81],
		[80.9, -7, 81],
		[80.9, -4, 80.9],
		[80.9, 4, 80.9],
		[80.9, 10, 80.8],
		[81, 120, 79.8],
		[20.1, 500, 20],
		[499.9, -500, 500],
	])("moves %f by %i px to %f", (start, deltaX, expected) => {
		expect(tapeValueAfterDrag(start, deltaX, kg)).toBe(expected);
	});

	it("respects the pound limits", () => {
		const lb = tapeBounds("LB");
		expect(tapeValueAfterDrag(45, 900, lb)).toBe(44.1);
		expect(tapeValueAfterDrag(1102, -900, lb)).toBe(1102.3);
	});
});

describe("tapeTicks", () => {
	it("centres the ticks on the value and marks halves and whole numbers", () => {
		expect(tapeTicks(80.9, 4)).toEqual([
			{ value: 80.5, offsetPx: -40, kind: "half" },
			{ value: 80.6, offsetPx: -30, kind: "minor" },
			{ value: 80.7, offsetPx: -20, kind: "minor" },
			{ value: 80.8, offsetPx: -10, kind: "minor" },
			{ value: 80.9, offsetPx: 0, kind: "minor" },
			{ value: 81, offsetPx: 10, kind: "major" },
			{ value: 81.1, offsetPx: 20, kind: "minor" },
			{ value: 81.2, offsetPx: 30, kind: "minor" },
			{ value: 81.3, offsetPx: 40, kind: "minor" },
		]);
	});

	it("covers the widest drawer", () => {
		expect(tapeTicks(80)).toHaveLength(81);
	});
});
