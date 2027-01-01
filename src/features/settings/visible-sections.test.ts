import { describe, expect, it } from "vitest";
import { DEFAULT_VISIBLE_SECTIONS, visibleSections } from "./visible-sections";

describe("visibleSections", () => {
	it("uses the defaults while settings are unknown", () => {
		expect(visibleSections(undefined)).toEqual(DEFAULT_VISIBLE_SECTIONS);
		expect(visibleSections(null).showMeasurements).toBe(false);
	});

	it("keeps saved choices, including false", () => {
		expect(visibleSections({ showBmi: false, showMeasurements: true })).toEqual(
			{
				showMeasurements: true,
				showBmi: false,
				showStreak: true,
				showWeekSummary: true,
			},
		);
	});
});
