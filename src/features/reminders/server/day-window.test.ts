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

	it("handles spring-forward at midnight in America/Havana", () => {
		// Havana jumps from 00:00 to 01:00 on 2026-03-08, so local midnight does
		// not exist and the day starts at 01:00 local (05:00Z).
		expect(
			localDayStartUtc(
				new Date("2026-03-08T12:00:00.000Z"),
				"America/Havana",
			).toISOString(),
		).toBe("2026-03-08T05:00:00.000Z");
	});

	it("handles historical Sao Paulo midnight transitions", () => {
		// 2018-11-04: clocks jumped 00:00 -> 01:00, day starts at 01:00 local.
		expect(
			localDayStartUtc(
				new Date("2018-11-04T12:00:00.000Z"),
				"America/Sao_Paulo",
			).toISOString(),
		).toBe("2018-11-04T03:00:00.000Z");
		// 2019-02-17: clocks fell back at midnight, so local midnight is the
		// second occurrence of 00:00 (03:00Z, UTC-3).
		expect(
			localDayStartUtc(
				new Date("2019-02-17T12:00:00.000Z"),
				"America/Sao_Paulo",
			).toISOString(),
		).toBe("2019-02-17T03:00:00.000Z");
	});

	it("handles the 30-minute DST shift in Australia/Lord_Howe", () => {
		// Lord Howe moves 02:00 -> 02:30 on 2026-10-04; midnight is still +10:30.
		expect(
			localDayStartUtc(
				new Date("2026-10-04T00:00:00.000Z"),
				"Australia/Lord_Howe",
			).toISOString(),
		).toBe("2026-10-03T13:30:00.000Z");
	});

	it("handles the Pacific/Apia date-line jump", () => {
		// Samoa skipped 2011-12-30 entirely; 2011-12-30T10:00Z is already
		// 2011-12-31 00:00 local (+14), so that day starts at 10:00Z.
		expect(
			localDayStartUtc(
				new Date("2011-12-30T12:00:00.000Z"),
				"Pacific/Apia",
			).toISOString(),
		).toBe("2011-12-30T10:00:00.000Z");
		// Just before the jump the local date is still 2011-12-29 (-10).
		expect(
			localDayStartUtc(
				new Date("2011-12-30T09:59:59.000Z"),
				"Pacific/Apia",
			).toISOString(),
		).toBe("2011-12-29T10:00:00.000Z");
	});
});
