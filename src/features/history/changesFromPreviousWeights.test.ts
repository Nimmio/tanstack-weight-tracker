import { describe, expect, it } from "vitest";
import { changesFromPreviousWeights } from "./changesFromPreviousWeights";

describe("changesFromPreviousWeights", () => {
	it("derives deltas from previousWeightKg across page boundaries", () => {
		const changes = changesFromPreviousWeights([
			// Newest page: previous weight of entry-2 is entry-1 from page one.
			{ id: "entry-3", weightKg: 71, previousWeightKg: 72 },
			{ id: "entry-2", weightKg: 72, previousWeightKg: 73 },
			// Oldest page start.
			{ id: "entry-1", weightKg: 73, previousWeightKg: null },
		]);

		expect(changes.get("entry-3")).toBeCloseTo(-1);
		expect(changes.get("entry-2")).toBeCloseTo(-1);
		expect(changes.get("entry-1")).toBeNull();
	});

	it("keeps the delta for the first entry of a filtered month", () => {
		const changes = changesFromPreviousWeights([
			// First February entry points at January's last weight from full history.
			{ id: "feb-1", weightKg: 70, previousWeightKg: 72 },
		]);

		expect(changes.get("feb-1")).toBeCloseTo(-2);
	});
});
