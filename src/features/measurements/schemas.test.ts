import { describe, expect, it } from "vitest";
import { isLengthMeasurement, saveMeasurementSchema } from "./schemas";

describe("measurement schemas", () => {
	it("accepts valid length and body fat entries", () => {
		expect(
			saveMeasurementSchema.safeParse({
				date: "2026-01-01",
				type: "WAIST",
				value: 80,
			}).success,
		).toBe(true);
		expect(
			saveMeasurementSchema.safeParse({
				date: "2026-01-01",
				type: "BODY_FAT",
				value: 22.5,
			}).success,
		).toBe(true);
	});

	it("rejects out-of-range values and future dates", () => {
		expect(
			saveMeasurementSchema.safeParse({
				date: "2026-01-01",
				type: "WAIST",
				value: 10,
			}).success,
		).toBe(false);
		expect(
			saveMeasurementSchema.safeParse({
				date: "2026-01-01",
				type: "BODY_FAT",
				value: 90,
			}).success,
		).toBe(false);
		expect(
			saveMeasurementSchema.safeParse({
				date: "2999-01-01",
				type: "WAIST",
				value: 80,
			}).success,
		).toBe(false);
	});

	it("distinguishes length measurements from body fat", () => {
		expect(isLengthMeasurement("WAIST")).toBe(true);
		expect(isLengthMeasurement("BODY_FAT")).toBe(false);
	});
});
