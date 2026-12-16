import { describe, expect, it } from "vitest";
import { describeDevice } from "./device";

describe("describeDevice", () => {
	it("identifies common browsers and operating systems", () => {
		expect(
			describeDevice(
				"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36",
			),
		).toBe("Chrome · Linux");
		expect(
			describeDevice(
				"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
			),
		).toBe("Safari · iOS");
	});

	it("returns null for missing user agents and falls back for unknown ones", () => {
		expect(describeDevice(null)).toBeNull();
		expect(describeDevice("  ")).toBeNull();
		expect(describeDevice("custom-client/1.0")).toBe("custom-client/1.0");
	});
});
