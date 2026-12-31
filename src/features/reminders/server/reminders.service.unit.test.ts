// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	env: {
		BETTER_AUTH_URL: "https://tracker.example",
		BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-hmac",
	},
	isEmailConfigured: vi.fn(() => true),
	sendEmail: vi.fn(),
	findWeightEntryByDate: vi.fn(),
	listEnabledReminderSettings: vi.fn(),
	claimReminderSend: vi.fn(),
	releaseReminderSend: vi.fn(),
}));

vi.mock("#/env", () => ({ env: mocks.env }));
vi.mock("#/lib/email", () => ({
	isEmailConfigured: mocks.isEmailConfigured,
	sendEmail: mocks.sendEmail,
}));
vi.mock("#/features/weights/server/weights.repo", () => ({
	findWeightEntryByDate: mocks.findWeightEntryByDate,
}));
vi.mock("./reminders.repo", () => ({
	claimReminderSend: mocks.claimReminderSend,
	getOrCreateReminderSetting: vi.fn(),
	listEnabledReminderSettings: mocks.listEnabledReminderSettings,
	releaseReminderSend: mocks.releaseReminderSend,
	disableReminder: vi.fn(),
	updateReminderSetting: vi.fn(),
}));

import { sendDueReminders } from "./reminders.service";

const now = new Date("2026-01-05T09:00:00.000Z");

function setting(userId: string, email: string, timezone = "UTC") {
	return {
		id: `setting-${userId}`,
		userId,
		enabled: true,
		timeOfDay: "09:00",
		weekdays: [1, 2, 3, 4, 5, 6, 7],
		timezone,
		channel: "EMAIL",
		lastSentOn: null,
		user: { id: userId, email },
	};
}

describe("sendDueReminders user isolation", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.isEmailConfigured.mockReturnValue(true);
		mocks.sendEmail.mockResolvedValue(undefined);
		mocks.claimReminderSend.mockResolvedValue(true);
		mocks.findWeightEntryByDate.mockResolvedValue(null);
		mocks.listEnabledReminderSettings.mockResolvedValue([
			setting("user-a", "a@example.com"),
			setting("user-b", "b@example.com"),
		]);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("continues with other users when one user's lookup fails", async () => {
		const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
		mocks.findWeightEntryByDate.mockImplementation((userId: string) => {
			if (userId === "user-a") return Promise.reject(new Error("db down"));
			return Promise.resolve(null);
		});

		const result = await sendDueReminders(now);

		expect(result).toEqual({ sent: 1, skipped: 0, failed: 1 });
		expect(mocks.sendEmail).toHaveBeenCalledOnce();
		expect(mocks.sendEmail.mock.calls[0]?.[0]).toMatchObject({
			to: "b@example.com",
		});
		expect(errorLog).toHaveBeenCalled();
	});

	it("skips a user when another worker already claimed today", async () => {
		mocks.claimReminderSend.mockResolvedValue(false);

		const result = await sendDueReminders(now);

		expect(result).toEqual({ sent: 0, skipped: 2, failed: 0 });
		expect(mocks.sendEmail).not.toHaveBeenCalled();
	});

	it("releases the claim and counts a failed delivery", async () => {
		mocks.listEnabledReminderSettings.mockResolvedValue([
			setting("user-a", "a@example.com"),
		]);
		mocks.sendEmail.mockRejectedValue(new Error("SMTP down"));

		const result = await sendDueReminders(now);

		expect(result).toEqual({ sent: 0, skipped: 0, failed: 1 });
		expect(mocks.releaseReminderSend).toHaveBeenCalledWith("user-a", now, null);
	});

	it("skips users with an invalid timezone without failing the run", async () => {
		mocks.listEnabledReminderSettings.mockResolvedValue([
			setting("user-a", "a@example.com", "Not/AZone"),
			setting("user-b", "b@example.com"),
		]);

		const result = await sendDueReminders(now);

		expect(result).toEqual({ sent: 1, skipped: 1, failed: 0 });
	});
});
