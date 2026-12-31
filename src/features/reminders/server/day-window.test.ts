import { describe, expect, it } from "vitest";
import { localDayStartUtc } from "./day-window";

describe("localDayStartUtc", () => {
	it("returns UTC midnight for UTC users", () => {
		expect(
			localDayStartUtc(
				new Date("2026-01-05T09:00:00.000Z"),
				"UTC",
			).toISOString(),
		).toBe("2026-01-05T00:00:00.000Z");
	});

	it("returns the UTC instant of local midnight in another timezone", () => {
		expect(
			localDayStartUtc(
				new Date("2026-01-05T09:00:00.000Z"),
				"America/New_York",
			).toISOString(),
		).toBe("2026-01-05T05:00:00.000Z");
	});

	it("handles a DST transition day", () => {
		// Berlin switches to summer time on 2026-03-29 at 02:00 local.
		expect(
			localDayStartUtc(
				new Date("2026-03-29T12:00:00.000Z"),
				"Europe/Berlin",
			).toISOString(),
		).toBe("2026-03-28T23:00:00.000Z");
	});
});
