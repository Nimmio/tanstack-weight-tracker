import { describe, expect, it } from "vitest";
import { parseMeasurementInput } from "./parseMeasurementInput";

describe("parseMeasurementInput", () => {
	it("accepts comma and dot decimal separators", () => {
		expect(parseMeasurementInput("79.5")).toBe(79.5);
		expect(parseMeasurementInput("79,5")).toBe(79.5);
		expect(parseMeasurementInput(" 22 ")).toBe(22);
		expect(parseMeasurementInput("-1.5")).toBe(-1.5);
	});

	it("rejects empty and malformed input instead of returning NaN", () => {
		expect(parseMeasurementInput("")).toBeNull();
		expect(parseMeasurementInput("   ")).toBeNull();
		expect(parseMeasurementInput("abc")).toBeNull();
		expect(parseMeasurementInput("1,2,3")).toBeNull();
		expect(parseMeasurementInput("1.2.3")).toBeNull();
		expect(parseMeasurementInput("1,2.3")).toBeNull();
		expect(parseMeasurementInput("Infinity")).toBeNull();
		expect(parseMeasurementInput("NaN")).toBeNull();
	});
});
