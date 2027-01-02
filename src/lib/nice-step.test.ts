import { describe, expect, it } from "vitest";
import { niceStep } from "./nice-step";

describe("niceStep", () => {
	it.each([
		[10, 5, 2],
		[40, 5, 10],
		[88, 5, 20],
		[3, 5, 1],
		[0, 5, 1],
		[10, 0, 1],
	])("splits %d into at most %d steps of %d", (span, intervals, step) => {
		expect(niceStep(span, intervals)).toBe(step);
	});
});
