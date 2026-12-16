import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	findReminderSetting,
	getOrCreateReminderSetting,
	markReminderSent,
	updateReminderSetting,
} from "./reminders.repo";

const input = {
	enabled: true,
	timeOfDay: "08:15",
	weekdays: [1, 3, 5],
	timezone: "Europe/Berlin",
	channel: "EMAIL" as const,
};

describe("reminders repository", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("creates disabled defaults lazily", async () => {
		const user = await createTestUser();

		expect(await findReminderSetting(user.id)).toBeNull();
		const setting = await getOrCreateReminderSetting(user.id);

		expect(setting).toMatchObject({
			userId: user.id,
			enabled: false,
			timeOfDay: "09:00",
			weekdays: [1, 2, 3, 4, 5, 6, 7],
			timezone: "UTC",
			channel: "EMAIL",
			lastSentOn: null,
		});
	});

	it("updates a user's reminder settings", async () => {
		const user = await createTestUser();

		const saved = await updateReminderSetting(user.id, input);

		expect(saved).toMatchObject(input);
		expect(await findReminderSetting(user.id)).toMatchObject(input);
	});

	it("keeps each user's reminder settings isolated", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });

		await updateReminderSetting(userA.id, input);
		const settingB = await getOrCreateReminderSetting(userB.id);

		expect(settingB.enabled).toBe(false);
		expect(settingB.timeOfDay).toBe("09:00");
		expect((await findReminderSetting(userA.id))?.enabled).toBe(true);
	});

	it("records when a reminder was last sent", async () => {
		const user = await createTestUser();
		await getOrCreateReminderSetting(user.id);
		const sentAt = new Date("2026-01-05T08:15:00.000Z");

		await markReminderSent(user.id, sentAt);

		expect((await findReminderSetting(user.id))?.lastSentOn).toEqual(sentAt);
	});
});
