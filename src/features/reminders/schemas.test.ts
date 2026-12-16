import { describe, expect, it } from "vitest";
import { saveReminderSchema } from "./schemas";

const valid = {
	enabled: true,
	timeOfDay: "08:30",
	weekdays: [1, 3, 5],
	timezone: "Europe/Berlin",
	channel: "EMAIL" as const,
};

describe("saveReminderSchema", () => {
	it("accepts a valid reminder", () => {
		expect(saveReminderSchema.parse(valid)).toMatchObject(valid);
	});

	it("rejects invalid times", () => {
		expect(
			saveReminderSchema.safeParse({ ...valid, timeOfDay: "24:00" }).success,
		).toBe(false);
		expect(
			saveReminderSchema.safeParse({ ...valid, timeOfDay: "8:30" }).success,
		).toBe(false);
		expect(
			saveReminderSchema.safeParse({ ...valid, timeOfDay: "08:60" }).success,
		).toBe(false);
	});

	it("rejects an invalid timezone", () => {
		expect(
			saveReminderSchema.safeParse({ ...valid, timezone: "Mars/Olympus" })
				.success,
		).toBe(false);
	});

	it("rejects empty, duplicate, or out-of-range weekdays", () => {
		expect(
			saveReminderSchema.safeParse({ ...valid, weekdays: [] }).success,
		).toBe(false);
		expect(
			saveReminderSchema.safeParse({ ...valid, weekdays: [1, 1] }).success,
		).toBe(false);
		expect(
			saveReminderSchema.safeParse({ ...valid, weekdays: [0] }).success,
		).toBe(false);
		expect(
			saveReminderSchema.safeParse({ ...valid, weekdays: [8] }).success,
		).toBe(false);
	});

	it("defaults to the email channel", () => {
		const { channel: _channel, ...withoutChannel } = valid;
		expect(saveReminderSchema.parse(withoutChannel).channel).toBe("EMAIL");
	});
});
