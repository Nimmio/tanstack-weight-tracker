import { describe, expect, it } from "vitest";
import {
	createWeightSchema,
	importWeightsSchema,
	MAX_IMPORT_ROWS,
	updateWeightSchema,
} from "./schemas";

const valid = {
	date: "2026-01-01",
	weightKg: 72.4,
	note: "Morning",
};

describe("weight schemas", () => {
	it("accepts a valid entry", () => {
		expect(createWeightSchema.parse(valid)).toEqual(valid);
	});

	it("accepts weights at the boundaries", () => {
		expect(createWeightSchema.parse({ ...valid, weightKg: 20 }).weightKg).toBe(
			20,
		);
		expect(createWeightSchema.parse({ ...valid, weightKg: 500 }).weightKg).toBe(
			500,
		);
	});

	it("rejects weights outside 20-500 kg", () => {
		expect(
			createWeightSchema.safeParse({ ...valid, weightKg: 19.9 }).success,
		).toBe(false);
		expect(
			createWeightSchema.safeParse({ ...valid, weightKg: 500.1 }).success,
		).toBe(false);
	});

	it("rejects invalid and future dates", () => {
		expect(
			createWeightSchema.safeParse({ ...valid, date: "2026-02-30" }).success,
		).toBe(false);
		expect(
			createWeightSchema.safeParse({ ...valid, date: "2999-01-01" }).success,
		).toBe(false);
	});

	it("requires an id for updates", () => {
		expect(updateWeightSchema.safeParse(valid).success).toBe(false);
		expect(
			updateWeightSchema.safeParse({ ...valid, id: "entry-1" }).success,
		).toBe(true);
	});

	it("validates CSV import batches", () => {
		expect(importWeightsSchema.safeParse({ entries: [valid] }).success).toBe(
			true,
		);
		expect(importWeightsSchema.safeParse({ entries: [] }).success).toBe(false);
		expect(
			importWeightsSchema.safeParse({ entries: [valid, valid] }).success,
		).toBe(false);
		expect(
			importWeightsSchema.safeParse({
				entries: [
					{ date: "2026-01-01", weightKg: 70 },
					{ date: "2026-01-02", weightKg: 70 },
				],
			}).success,
		).toBe(true);
		expect(
			importWeightsSchema.safeParse({
				entries: Array.from({ length: MAX_IMPORT_ROWS + 1 }, () => ({
					date: "2026-01-01",
					weightKg: 70,
				})),
			}).success,
		).toBe(false);
	});
});
