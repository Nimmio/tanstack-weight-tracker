// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { updateLocaleForUser } from "#/features/settings/server/settings.repo";
import { createWeightEntry } from "#/features/weights/server/weights.repo";
import { createTestUser, resetDatabase } from "#/test/db";
import { handleReminderCron } from "./cron";
import { findReminderSetting, updateReminderSetting } from "./reminders.repo";
import { sendDueReminders } from "./reminders.service";
import {
	createUnsubscribeToken,
	handleReminderUnsubscribe,
	verifyUnsubscribeToken,
} from "./unsubscribe";

const mocks = vi.hoisted(() => ({
	sendEmail: vi.fn(),
	isEmailConfigured: vi.fn(() => true),
	env: {
		BETTER_AUTH_URL: "https://tracker.example",
		BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-hmac",
		CRON_SECRET: "cron-secret-that-is-long-enough-123456" as string | undefined,
	},
}));

vi.mock("#/env", () => ({ env: mocks.env }));
vi.mock("#/lib/email", () => ({
	sendEmail: mocks.sendEmail,
	isEmailConfigured: mocks.isEmailConfigured,
}));

const now = new Date("2026-01-05T09:00:00.000Z");
const enabledInput = {
	enabled: true,
	timeOfDay: "09:00",
	weekdays: [1, 2, 3, 4, 5, 6, 7],
	timezone: "UTC",
	channel: "EMAIL" as const,
};

describe("reminders worker", () => {
	beforeEach(async () => {
		await resetDatabase();
		vi.clearAllMocks();
		mocks.env.CRON_SECRET = "cron-secret-that-is-long-enough-123456";
		mocks.isEmailConfigured.mockReturnValue(true);
		mocks.sendEmail.mockResolvedValue(undefined);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("sends exactly one reminder per day to a due user", async () => {
		const user = await createTestUser({ email: "ada@example.com" });
		await updateReminderSetting(user.id, enabledInput);

		const first = await sendDueReminders(now);

		expect(first).toEqual({ sent: 1, skipped: 0, failed: 0 });
		expect(mocks.sendEmail).toHaveBeenCalledOnce();
		const mail = mocks.sendEmail.mock.calls[0]?.[0] as {
			to: string;
			subject: string;
			text: string;
			headers?: Record<string, string>;
		};
		expect(mail.to).toBe("ada@example.com");
		expect(mail.subject).toBe("Time to log your weight");
		expect(mail.text).toContain("https://tracker.example/");
		expect(mail.text).toContain("/api/reminders/unsubscribe?token=");
		expect(mail.headers?.["List-Unsubscribe"]).toMatch(
			/^<https:\/\/tracker\.example\/api\/reminders\/unsubscribe\?token=/,
		);
		expect(mail.headers?.["List-Unsubscribe-Post"]).toBe(
			"List-Unsubscribe=One-Click",
		);
		expect((await findReminderSetting(user.id))?.lastSentOn).toEqual(now);

		const second = await sendDueReminders(now);
		expect(second).toEqual({ sent: 0, skipped: 1, failed: 0 });
		expect(mocks.sendEmail).toHaveBeenCalledOnce();
	});

	it("sends the reminder in the user's stored language", async () => {
		const user = await createTestUser({ email: "ada@example.com" });
		await updateReminderSetting(user.id, enabledInput);
		await updateLocaleForUser(user.id, "de");

		const result = await sendDueReminders(now);

		expect(result).toEqual({ sent: 1, skipped: 0, failed: 0 });
		const mail = mocks.sendEmail.mock.calls[0]?.[0] as {
			subject: string;
			text: string;
		};
		expect(mail.subject).toBe("Zeit, dein Gewicht einzutragen");
		expect(mail.text).toContain(
			"Trage das heutige Gewicht ein: https://tracker.example/",
		);
		expect(mail.text).toContain("Abmelden: https://tracker.example/");
	});

	it("skips a user who already logged a weight today", async () => {
		const user = await createTestUser({ email: "ada@example.com" });
		await updateReminderSetting(user.id, enabledInput);
		await createWeightEntry(user.id, {
			date: "2026-01-05",
			weightKg: 70,
		});

		const result = await sendDueReminders(now);

		expect(result).toEqual({ sent: 0, skipped: 1, failed: 0 });
		expect(mocks.sendEmail).not.toHaveBeenCalled();
		expect((await findReminderSetting(user.id))?.lastSentOn).toBeNull();
	});

	it("releases the claim when delivery fails so a later run retries", async () => {
		const user = await createTestUser({ email: "ada@example.com" });
		await updateReminderSetting(user.id, enabledInput);
		mocks.sendEmail.mockRejectedValueOnce(new Error("SMTP down"));

		const first = await sendDueReminders(now);
		expect(first).toEqual({ sent: 0, skipped: 0, failed: 1 });
		expect((await findReminderSetting(user.id))?.lastSentOn).toBeNull();

		mocks.sendEmail.mockResolvedValueOnce(undefined);
		const second = await sendDueReminders(now);
		expect(second).toEqual({ sent: 1, skipped: 0, failed: 0 });
		expect(mocks.sendEmail).toHaveBeenCalledTimes(2);
	});

	it("does nothing when email is not configured", async () => {
		const user = await createTestUser({ email: "ada@example.com" });
		await updateReminderSetting(user.id, enabledInput);
		mocks.isEmailConfigured.mockReturnValue(false);

		const result = await sendDueReminders(now);

		expect(result).toEqual({ sent: 0, skipped: 0, failed: 0 });
		expect(mocks.sendEmail).not.toHaveBeenCalled();
		expect((await findReminderSetting(user.id))?.lastSentOn).toBeNull();
	});
});

describe("cron endpoint handler", () => {
	beforeEach(async () => {
		await resetDatabase();
		vi.clearAllMocks();
		mocks.env.CRON_SECRET = "cron-secret-that-is-long-enough-123456";
		mocks.isEmailConfigured.mockReturnValue(true);
		mocks.sendEmail.mockResolvedValue(undefined);
	});

	it("rejects a request without the secret header", async () => {
		const response = await handleReminderCron(
			new Request("https://tracker.example/api/cron/reminders", {
				method: "POST",
			}),
			now,
		);

		expect(response.status).toBe(401);
		expect(mocks.sendEmail).not.toHaveBeenCalled();
	});

	it("rejects a wrong secret header", async () => {
		const response = await handleReminderCron(
			new Request("https://tracker.example/api/cron/reminders", {
				method: "POST",
				headers: { "x-cron-secret": "wrong-secret-that-is-long-enough-123" },
			}),
			now,
		);

		expect(response.status).toBe(401);
	});

	it("is disabled when CRON_SECRET is unset", async () => {
		mocks.env.CRON_SECRET = undefined;
		const response = await handleReminderCron(
			new Request("https://tracker.example/api/cron/reminders", {
				method: "POST",
				headers: { "x-cron-secret": "anything" },
			}),
			now,
		);

		expect(response.status).toBe(503);
	});

	it("sends once for a due user with the correct secret", async () => {
		const user = await createTestUser({ email: "ada@example.com" });
		await updateReminderSetting(user.id, enabledInput);
		const request = () =>
			new Request("https://tracker.example/api/cron/reminders", {
				method: "POST",
				headers: { "x-cron-secret": mocks.env.CRON_SECRET ?? "" },
			});

		const first = await handleReminderCron(request(), now);

		expect(first.status).toBe(200);
		expect(await first.json()).toEqual({
			sent: 1,
			skipped: 0,
			failed: 0,
			weeklySummaries: { sent: 0, skipped: 0, failed: 0 },
		});
		expect(mocks.sendEmail).toHaveBeenCalledOnce();

		const second = await handleReminderCron(request(), now);
		expect(second.status).toBe(200);
		expect(await second.json()).toEqual({
			sent: 0,
			skipped: 1,
			failed: 0,
			weeklySummaries: { sent: 0, skipped: 0, failed: 0 },
		});
		expect(mocks.sendEmail).toHaveBeenCalledOnce();
	});
});

describe("unsubscribe links", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("creates a verifiable token and rejects tampering", () => {
		const token = createUnsubscribeToken("user-a");

		expect(verifyUnsubscribeToken(token)).toBe("user-a");
		expect(verifyUnsubscribeToken(`${token}x`)).toBeNull();
		expect(verifyUnsubscribeToken("not-a-token")).toBeNull();
	});

	it("turns off only the token owner's reminders", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		await updateReminderSetting(userA.id, enabledInput);
		await updateReminderSetting(userB.id, enabledInput);
		const token = createUnsubscribeToken(userA.id);

		const response = await handleReminderUnsubscribe(
			new Request(
				`https://tracker.example/api/reminders/unsubscribe?token=${encodeURIComponent(token)}`,
				{ method: "POST" },
			),
		);

		expect(response.status).toBe(200);
		expect(await response.text()).toContain("Reminders are off");
		expect((await findReminderSetting(userA.id))?.enabled).toBe(false);
		expect((await findReminderSetting(userB.id))?.enabled).toBe(true);
	});

	it("rejects an invalid token", async () => {
		const response = await handleReminderUnsubscribe(
			new Request(
				"https://tracker.example/api/reminders/unsubscribe?token=bad",
			),
		);

		expect(response.status).toBe(400);
	});
});
