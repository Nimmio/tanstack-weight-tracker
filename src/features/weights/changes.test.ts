import { describe, expect, it } from "vitest";
import { computeChanges } from "./changes";

const entry = (id: string, date: string, weightKg: number) => ({
	id,
	date,
	weightKg,
});

describe("computeChanges", () => {
	it("returns null for the only entry", () => {
		const changes = computeChanges([entry("a", "2026-01-01", 72)]);

		expect(changes.get("a")).toBeNull();
	});

	it("computes deltas from an unsorted list", () => {
		const changes = computeChanges([
			entry("c", "2026-01-10", 70),
			entry("a", "2026-01-01", 72),
			entry("b", "2026-01-05", 71),
		]);

		expect(changes.get("a")).toBeNull();
		expect(changes.get("b")).toBeCloseTo(-1);
		expect(changes.get("c")).toBeCloseTo(-1);
	});

	it("compares across date gaps and mixed directions", () => {
		const changes = computeChanges([
			entry("jan", "2026-01-01", 80),
			entry("mar", "2026-03-15", 82.5),
			entry("jun", "2026-06-01", 79),
		]);

		expect(changes.get("jan")).toBeNull();
		expect(changes.get("mar")).toBeCloseTo(2.5);
		expect(changes.get("jun")).toBeCloseTo(-3.5);
	});

	it("returns an empty map without entries", () => {
		expect(computeChanges([]).size).toBe(0);
	});
});
