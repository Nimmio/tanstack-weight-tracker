import { describe, expect, it } from "vitest";
import { bmi } from "./bmi";

describe("bmi", () => {
	it("returns one decimal and the WHO category", () => {
		expect(bmi(70, 175)).toEqual({ value: 22.9, category: "normal" });
		expect(bmi(50, 175)).toEqual({ value: 16.3, category: "underweight" });
		expect(bmi(80, 175)).toEqual({ value: 26.1, category: "overweight" });
		expect(bmi(100, 175)).toEqual({ value: 32.7, category: "obese" });
	});

	it("uses the standard category boundaries", () => {
		expect(bmi(18.5, 100)).toEqual({ value: 18.5, category: "normal" });
		expect(bmi(25, 100)).toEqual({ value: 25, category: "overweight" });
		expect(bmi(30, 100)).toEqual({ value: 30, category: "obese" });
		expect(bmi(18.4, 100)).toEqual({
			value: 18.4,
			category: "underweight",
		});
	});

	it("returns null for missing or invalid measurements", () => {
		expect(bmi(70, 0)).toBeNull();
		expect(bmi(70, -175)).toBeNull();
		expect(bmi(0, 175)).toBeNull();
		expect(bmi(Number.NaN, 175)).toBeNull();
	});
});
