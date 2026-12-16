import { describe, expect, it } from "vitest";
import {
	cmToIn,
	formatWeight,
	fromDisplay,
	inToCm,
	KG_TO_LB,
	kgToLb,
	lbToKg,
	lengthFromDisplay,
	lengthToDisplay,
	lengthUnitSymbol,
	toDisplay,
	unitSymbol,
} from "./units";

describe("cmToIn / inToCm", () => {
	it("converts height units and round-trips", () => {
		expect(cmToIn(2.54)).toBeCloseTo(1, 10);
		expect(inToCm(12)).toBeCloseTo(30.48, 10);
		expect(inToCm(cmToIn(175))).toBeCloseTo(175, 10);
	});

	it("converts body lengths at the display edge", () => {
		expect(lengthToDisplay(80, "KG")).toBe(80);
		expect(lengthToDisplay(80, "LB")).toBe(31.5);
		expect(lengthFromDisplay(31.5, "LB")).toBeCloseTo(80.01, 2);
		expect(lengthFromDisplay(80, "KG")).toBe(80);
		expect(lengthUnitSymbol("KG")).toBe("cm");
		expect(lengthUnitSymbol("LB")).toBe("in");
	});
});

describe("kgToLb / lbToKg", () => {
	it("round-trips every conversion", () => {
		for (const kg of [0, 20, 72.4, 99.95, 500]) {
			expect(lbToKg(kgToLb(kg))).toBeCloseTo(kg, 10);
		}
	});

	it("uses the standard conversion factor", () => {
		expect(kgToLb(1)).toBeCloseTo(KG_TO_LB, 10);
		expect(lbToKg(KG_TO_LB)).toBeCloseTo(1, 10);
	});

	it("handles zero", () => {
		expect(kgToLb(0)).toBe(0);
		expect(lbToKg(0)).toBe(0);
	});

	it("rejects negative or non-finite values", () => {
		expect(() => kgToLb(-1)).toThrow(RangeError);
		expect(() => lbToKg(-1)).toThrow(RangeError);
		expect(() => kgToLb(Number.NaN)).toThrow(RangeError);
		expect(() => lbToKg(Number.POSITIVE_INFINITY)).toThrow(RangeError);
	});
});

describe("toDisplay", () => {
	it("rounds to one decimal in kilograms", () => {
		expect(toDisplay(72.44, "KG")).toBe(72.4);
		expect(toDisplay(72.45, "KG")).toBe(72.5);
	});

	it("converts and rounds in pounds", () => {
		expect(toDisplay(72.4, "LB")).toBe(159.6);
	});
});

describe("fromDisplay", () => {
	it("keeps kilograms unchanged", () => {
		expect(fromDisplay(72.45, "KG")).toBe(72.45);
	});

	it("converts pounds to kilograms", () => {
		expect(fromDisplay(159.6, "LB")).toBeCloseTo(72.393, 3);
	});

	it("rejects invalid values", () => {
		expect(() => fromDisplay(Number.NaN, "KG")).toThrow(RangeError);
		expect(() => fromDisplay(-5, "LB")).toThrow(RangeError);
	});
});

describe("formatWeight", () => {
	it("shows one decimal and the unit symbol", () => {
		expect(formatWeight(72.4, "KG")).toBe("72.4 kg");
		expect(formatWeight(72.4, "LB")).toBe("159.6 lb");
	});

	it("labels units", () => {
		expect(unitSymbol("KG")).toBe("kg");
		expect(unitSymbol("LB")).toBe("lb");
	});
});
