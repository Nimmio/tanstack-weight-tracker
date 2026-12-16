import { describe, expect, it } from "vitest";
import { isReminderDue, localDateInTimeZone } from "./due";

const base = {
	enabled: true,
	timeOfDay: "09:00",
	weekdays: [1, 2, 3, 4, 5, 6, 7],
	timezone: "UTC",
	lastSentOn: null as Date | null,
};

// Monday 2026-01-05 at 09:00 UTC.
const mondayMorning = new Date("2026-01-05T09:00:00.000Z");

describe("isReminderDue", () => {
	it("is due at the configured time on an enabled weekday", () => {
		expect(isReminderDue(base, mondayMorning, false)).toBe(true);
	});

	it("is not due while reminders are disabled", () => {
		expect(
			isReminderDue({ ...base, enabled: false }, mondayMorning, false),
		).toBe(false);
	});

	it("waits until the configured time", () => {
		const before = new Date("2026-01-05T08:59:00.000Z");
		expect(isReminderDue(base, before, false)).toBe(false);
	});

	it("skips weekdays that are not selected", () => {
		expect(
			isReminderDue({ ...base, weekdays: [2, 4] }, mondayMorning, false),
		).toBe(false);
		expect(
			isReminderDue({ ...base, weekdays: [1] }, mondayMorning, false),
		).toBe(true);
	});

	it("uses the user's timezone instead of server time", () => {
		const instant = new Date("2026-01-05T07:30:00.000Z");

		expect(
			isReminderDue(
				{ ...base, timezone: "America/New_York", timeOfDay: "07:00" },
				instant,
				false,
			),
		).toBe(false);
		expect(
			isReminderDue(
				{ ...base, timezone: "Europe/Berlin", timeOfDay: "07:00" },
				instant,
				false,
			),
		).toBe(true);
	});

	it("handles a DST spring-forward day in the user's timezone", () => {
		const setting = {
			...base,
			timezone: "Europe/Berlin",
			timeOfDay: "03:00",
		};

		expect(
			isReminderDue(setting, new Date("2026-03-29T00:30:00.000Z"), false),
		).toBe(false);
		expect(
			isReminderDue(setting, new Date("2026-03-29T01:30:00.000Z"), false),
		).toBe(true);
	});

	it("skips when a weight entry already exists today", () => {
		expect(isReminderDue(base, mondayMorning, true)).toBe(false);
	});

	it("skips when a reminder was already sent today", () => {
		expect(
			isReminderDue(
				{ ...base, lastSentOn: new Date("2026-01-05T08:00:00.000Z") },
				mondayMorning,
				false,
			),
		).toBe(false);
		expect(
			isReminderDue(
				{ ...base, lastSentOn: new Date("2026-01-04T23:59:00.000Z") },
				mondayMorning,
				false,
			),
		).toBe(true);
	});

	it("compares lastSentOn in the user's local calendar day", () => {
		// 23:30 UTC on Jan 4 is 00:30 on Jan 5 in Berlin, so it counts as today.
		expect(
			isReminderDue(
				{
					...base,
					timezone: "Europe/Berlin",
					lastSentOn: new Date("2026-01-04T23:30:00.000Z"),
				},
				mondayMorning,
				false,
			),
		).toBe(false);
	});

	it("returns false for an invalid timezone or time", () => {
		expect(
			isReminderDue({ ...base, timezone: "Not/AZone" }, mondayMorning, false),
		).toBe(false);
		expect(
			isReminderDue({ ...base, timeOfDay: "25:99" }, mondayMorning, false),
		).toBe(false);
	});

	it("returns false without selected weekdays", () => {
		expect(isReminderDue({ ...base, weekdays: [] }, mondayMorning, false)).toBe(
			false,
		);
	});
});

describe("localDateInTimeZone", () => {
	it("formats the local calendar date in the given timezone", () => {
		expect(
			localDateInTimeZone(
				new Date("2026-01-05T23:30:00.000Z"),
				"America/Los_Angeles",
			),
		).toBe("2026-01-05");
		expect(
			localDateInTimeZone(new Date("2026-01-05T23:30:00.000Z"), "Asia/Tokyo"),
		).toBe("2026-01-06");
	});
});
