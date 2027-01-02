import { describe, expect, it } from "vitest";
import { nearestWeight } from "./nearest-weight";

const entry = (date: string, weightKg = 80) => ({ date, weightKg });

describe("nearestWeight", () => {
	it("prefers the entry of the same day", () => {
		const entries = [entry("2026-03-09"), entry("2026-03-10", 79)];

		expect(nearestWeight(entries, "2026-03-10")).toEqual(
			entry("2026-03-10", 79),
		);
	});

	it.each(["2026-03-07", "2026-03-13"])(
		"finds an entry three days away (%s)",
		(date) => {
			expect(nearestWeight([entry(date)], "2026-03-10")).toEqual(entry(date));
		},
	);

	it.each(["2026-03-06", "2026-03-14"])(
		"ignores an entry four days away (%s)",
		(date) => {
			expect(nearestWeight([entry(date)], "2026-03-10")).toBeNull();
		},
	);

	it("takes the closest day", () => {
		const entries = [entry("2026-03-08"), entry("2026-03-11", 79)];

		expect(nearestWeight(entries, "2026-03-10")).toEqual(
			entry("2026-03-11", 79),
		);
	});

	it("takes the earlier day on a tie, in any order", () => {
		const entries = [entry("2026-03-11", 79), entry("2026-03-09", 81)];

		expect(nearestWeight(entries, "2026-03-10")).toEqual(
			entry("2026-03-09", 81),
		);
	});

	it("respects another limit and handles an empty list", () => {
		expect(nearestWeight([entry("2026-03-09")], "2026-03-10", 0)).toBeNull();
		expect(nearestWeight([], "2026-03-10")).toBeNull();
	});
});
