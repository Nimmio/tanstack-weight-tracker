// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "#/db";
import { upsertGoalForUser } from "#/features/goal/server/goal.repo";
import { currentStreak } from "#/features/progress/streak";
import { updateReminderSetting } from "#/features/reminders/server/reminders.repo";
import {
	updateLocaleForUser,
	updateTimezoneForUser,
	updateWeeklySummaryForUser,
} from "#/features/settings/server/settings.repo";
import { createWeightEntry } from "#/features/weights/server/weights.repo";
import { addDaysIso } from "#/lib/dates";
import { createTestUser, resetDatabase } from "#/test/db";
import { weekSummary } from "../week";
import {
	buildWeeklySummaryText,
	STREAK_LOOKBACK_DAYS,
	SUMMARY_SEND_CONCURRENCY,
	sendWeeklySummaries,
} from "./summary.service";
import {
	createWeeklySummaryUnsubscribeToken,
	handleWeeklySummaryUnsubscribe,
	verifyWeeklySummaryUnsubscribeToken,
} from "./unsubscribe";

const mocks = vi.hoisted(() => ({
	sendEmail: vi.fn(),
	isEmailConfigured: vi.fn(() => true),
	env: {
		BETTER_AUTH_URL: "https://tracker.example",
		BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-hmac",
	},
}));

vi.mock("#/env", () => ({ env: mocks.env }));
vi.mock("#/lib/email", () => ({
	sendEmail: mocks.sendEmail,
	isEmailConfigured: mocks.isEmailConfigured,
}));

// Monday 2026-01-12, reporting on Jan 5-11.
const monday = new Date("2026-01-12T09:00:00.000Z");

async function setupUser(email = "ada@example.com") {
	const user = await createTestUser({ email });
	await updateWeeklySummaryForUser(user.id, true);
	return user;
}

describe("weekly summary emails", () => {
	beforeEach(async () => {
		await resetDatabase();
		vi.clearAllMocks();
		mocks.isEmailConfigured.mockReturnValue(true);
		mocks.sendEmail.mockResolvedValue({ messageId: "summary-id" });
	});

	it("sends one summary on Monday for the previous week", async () => {
		const user = await setupUser();
		await createWeightEntry(user.id, { date: "2026-01-05", weightKg: 80 });
		await createWeightEntry(user.id, { date: "2026-01-08", weightKg: 78 });
		await createWeightEntry(user.id, { date: "2026-01-11", weightKg: 76 });

		const first = await sendWeeklySummaries(monday);

		expect(first).toEqual({ sent: 1, skipped: 0, failed: 0 });
		expect(mocks.sendEmail).toHaveBeenCalledOnce();
		const mail = mocks.sendEmail.mock.calls[0]?.[0] as {
			to: string;
			text: string;
			headers?: Record<string, string>;
		};
		expect(mail.to).toBe("ada@example.com");
		expect(mail.text).toContain("Start: 80.0 kg");
		expect(mail.text).toContain("End: 76.0 kg");
		expect(mail.text).toContain("Change: -4.0 kg");
		expect(mail.text).toContain("Average: 78.0 kg");
		expect(mail.text).toContain("Entries logged: 3");
		expect(mail.text).toContain("/api/summary/unsubscribe?token=");
		expect(mail.headers?.["List-Unsubscribe"]).toMatch(
			/^<https:\/\/tracker\.example\/api\/summary\/unsubscribe\?token=/,
		);
		expect(mail.headers?.["List-Unsubscribe-Post"]).toBe(
			"List-Unsubscribe=One-Click",
		);

		const second = await sendWeeklySummaries(monday);
		expect(second).toEqual({ sent: 0, skipped: 1, failed: 0 });
		expect(mocks.sendEmail).toHaveBeenCalledOnce();
	});

	it("skips empty weeks, other days, and opted-out users", async () => {
		const user = await setupUser();
		await createWeightEntry(user.id, { date: "2025-01-01", weightKg: 80 });

		const empty = await sendWeeklySummaries(monday);
		expect(empty).toEqual({ sent: 0, skipped: 1, failed: 0 });

		await createWeightEntry(user.id, { date: "2026-01-06", weightKg: 80 });
		const tuesday = await sendWeeklySummaries(
			new Date("2026-01-13T09:00:00.000Z"),
		);
		expect(tuesday.sent).toBe(0);

		await updateWeeklySummaryForUser(user.id, false);
		const optedOut = await sendWeeklySummaries(monday);
		expect(optedOut.sent).toBe(0);
		expect(mocks.sendEmail).not.toHaveBeenCalled();
	});

	it("uses the user's weight unit in the email", async () => {
		const user = await setupUser();
		await prisma.userSettings.update({
			where: { userId: user.id },
			data: { weeklySummary: true, weightUnit: "LB" },
		});
		await createWeightEntry(user.id, { date: "2026-01-09", weightKg: 80 });
		await createWeightEntry(user.id, { date: "2026-01-11", weightKg: 75 });

		await sendWeeklySummaries(monday);

		const mail = mocks.sendEmail.mock.calls[0]?.[0] as { text: string };
		expect(mail.text).toContain("Start: 176.4 lb");
		expect(mail.text).toContain("End: 165.3 lb");
	});

	it("releases the claim when delivery fails", async () => {
		const user = await setupUser();
		await createWeightEntry(user.id, { date: "2026-01-09", weightKg: 80 });
		mocks.sendEmail.mockRejectedValueOnce(new Error("SMTP down"));

		const first = await sendWeeklySummaries(monday);
		expect(first).toEqual({ sent: 0, skipped: 0, failed: 1 });
		const settings = await prisma.userSettings.findUnique({
			where: { userId: user.id },
		});
		expect(settings?.lastSummarySentOn).toBeNull();

		mocks.sendEmail.mockResolvedValueOnce({ messageId: "retry" });
		const second = await sendWeeklySummaries(monday);
		expect(second).toEqual({ sent: 1, skipped: 0, failed: 0 });
	});

	it("sends the summary in the user's stored language", async () => {
		const user = await setupUser();
		await updateLocaleForUser(user.id, "de");
		await createWeightEntry(user.id, { date: "2026-01-05", weightKg: 80 });
		await createWeightEntry(user.id, { date: "2026-01-11", weightKg: 76 });

		const result = await sendWeeklySummaries(monday);

		expect(result).toEqual({ sent: 1, skipped: 0, failed: 0 });
		const mail = mocks.sendEmail.mock.calls[0]?.[0] as {
			subject: string;
			text: string;
		};
		expect(mail.subject).toBe(
			"Deine Wochenszusammenfassung für Weight Tracker",
		);
		expect(mail.text).toContain("Start: 80,0 kg");
		expect(mail.text).toContain("Ende: 76,0 kg");
		expect(mail.text).toContain("Veränderung: -4,0 kg");
		expect(mail.text).toContain("Eingetragene Einträge: 2");
		expect(mail.text).toContain("Abmelden: https://tracker.example/");
	});

	it("keeps streak results equal to computing from full history", async () => {
		const user = await setupUser();
		// A 23-day streak ending on Sunday Jan 11 plus an older unrelated entry.
		const entries: Array<{ date: string; weightKg: number }> = [];
		await createWeightEntry(user.id, { date: "2020-01-01", weightKg: 95 });
		for (let day = 0; day < 23; day += 1) {
			const iso = new Date(Date.UTC(2025, 11, 20 + day))
				.toISOString()
				.slice(0, 10);
			entries.push({ date: iso, weightKg: 85 - day * 0.1 });
			await createWeightEntry(user.id, { date: iso, weightKg: 85 - day * 0.1 });
		}
		const expected = weekSummary(entries, null, "2026-01-05");
		expect(expected?.streak).toBe(23);

		await sendWeeklySummaries(monday);

		const mail = mocks.sendEmail.mock.calls[0]?.[0] as { text: string };
		expect(mail.text).toContain(`Streak: ${expected?.streak} days`);
	});

	it("reports streaks longer than the lookback window", async () => {
		const user = await setupUser();
		const end = "2026-01-11";
		const length = 400;
		const dates = Array.from({ length }, (_, index) =>
			addDaysIso(end, index - (length - 1)),
		);
		const expected = currentStreak(dates, end);
		expect(expected).toBe(length);
		await prisma.weightEntry.createMany({
			data: dates.map((date, index) => ({
				userId: user.id,
				date: new Date(`${date}T00:00:00.000Z`),
				weightKg: 80 - index * 0.05,
			})),
		});

		await sendWeeklySummaries(monday);

		const mail = mocks.sendEmail.mock.calls[0]?.[0] as { text: string };
		expect(mail.text).toContain(`Streak: ${expected} days`);
	});

	it("sends exactly one summary when two workers run concurrently", async () => {
		const user = await setupUser();
		await createWeightEntry(user.id, { date: "2026-01-09", weightKg: 80 });

		const [first, second] = await Promise.all([
			sendWeeklySummaries(monday),
			sendWeeklySummaries(monday),
		]);

		expect(first.sent + second.sent).toBe(1);
		expect(mocks.sendEmail).toHaveBeenCalledOnce();
	});

	it("keeps goal progress equal when the goal's start predates the lookback", async () => {
		const user = await setupUser();
		await upsertGoalForUser(user.id, {
			targetWeightKg: 70,
			startWeightKg: null,
			targetDate: "2026-06-01",
		});
		await prisma.goal.updateMany({
			where: { userId: user.id },
			data: { createdAt: new Date("2020-02-01T12:00:00.000Z") },
		});
		await createWeightEntry(user.id, { date: "2019-01-01", weightKg: 60 });
		await createWeightEntry(user.id, { date: "2020-01-01", weightKg: 95 });
		await createWeightEntry(user.id, { date: "2026-01-11", weightKg: 80 });
		const expected = weekSummary(
			[
				{ date: "2019-01-01", weightKg: 60 },
				{ date: "2020-01-01", weightKg: 95 },
				{ date: "2026-01-11", weightKg: 80 },
			],
			{
				type: "CUT",
				targetWeightKg: 70,
				startWeightKg: null,
				createdAt: "2020-02-01",
			},
			"2026-01-05",
		);
		expect(expected?.goalProgress).toBeCloseTo(60);
		expect(STREAK_LOOKBACK_DAYS).toBe(365);

		await sendWeeklySummaries(monday);

		const mail = mocks.sendEmail.mock.calls[0]?.[0] as { text: string };
		expect(mail.text).toContain(
			`Goal progress: ${Math.round(expected?.goalProgress ?? -1)}%`,
		);
	});

	it.each([
		["before the first entry", "2018-01-01T12:00:00.000Z", 60],
		["after the reported week", "2026-01-12T06:00:00.000Z", 0],
	])("resolves the start of a goal set %s", async (_, createdAt, percent) => {
		const user = await setupUser();
		await upsertGoalForUser(user.id, {
			targetWeightKg: 70,
			startWeightKg: null,
		});
		await prisma.goal.updateMany({
			where: { userId: user.id },
			data: { createdAt: new Date(createdAt) },
		});
		await createWeightEntry(user.id, { date: "2020-01-01", weightKg: 95 });
		await createWeightEntry(user.id, { date: "2026-01-11", weightKg: 80 });

		await sendWeeklySummaries(monday);

		const mail = mocks.sendEmail.mock.calls[0]?.[0] as { text: string };
		expect(mail.text).toContain(`Goal progress: ${percent}%`);
	});

	it("checks the user's local Monday before loading entries", async () => {
		const user = await setupUser();
		await updateReminderSetting(user.id, {
			enabled: false,
			timeOfDay: "09:00",
			weekdays: [1, 2, 3, 4, 5, 6, 7],
			timezone: "Asia/Tokyo",
			channel: "EMAIL",
		});
		await createWeightEntry(user.id, { date: "2026-01-09", weightKg: 80 });
		// Sunday 23:30 UTC is already Monday 08:30 in Tokyo.
		const sundayUtc = new Date("2026-01-11T23:30:00.000Z");

		const result = await sendWeeklySummaries(sundayUtc);

		expect(result).toEqual({ sent: 1, skipped: 0, failed: 0 });
	});

	it("uses the settings timezone without a reminder setting", async () => {
		const auckland = await setupUser("auckland@example.com");
		const losAngeles = await setupUser("la@example.com");
		await updateTimezoneForUser(auckland.id, "Pacific/Auckland");
		await updateTimezoneForUser(losAngeles.id, "America/Los_Angeles");
		await createWeightEntry(auckland.id, {
			date: "2026-01-09",
			weightKg: 80,
		});
		await createWeightEntry(losAngeles.id, {
			date: "2026-01-09",
			weightKg: 80,
		});
		// Sunday 23:30 UTC is already Monday 12:30 in Auckland, still Sunday in LA.
		const sundayUtc = new Date("2026-01-11T23:30:00.000Z");

		const result = await sendWeeklySummaries(sundayUtc);

		expect(result).toEqual({ sent: 1, skipped: 1, failed: 0 });
		const mail = mocks.sendEmail.mock.calls[0]?.[0] as { to: string };
		expect(mail.to).toBe("auckland@example.com");
	});

	it("prefers the settings timezone over the reminder timezone", async () => {
		const user = await setupUser();
		await updateTimezoneForUser(user.id, "America/Los_Angeles");
		await updateReminderSetting(user.id, {
			enabled: false,
			timeOfDay: "09:00",
			weekdays: [1, 2, 3, 4, 5, 6, 7],
			timezone: "Pacific/Auckland",
			channel: "EMAIL",
		});
		await createWeightEntry(user.id, { date: "2026-01-09", weightKg: 80 });
		// Monday in Auckland but still Sunday in Los Angeles.
		const sundayUtc = new Date("2026-01-11T23:30:00.000Z");

		const result = await sendWeeklySummaries(sundayUtc);

		expect(result).toEqual({ sent: 0, skipped: 1, failed: 0 });
		expect(mocks.sendEmail).not.toHaveBeenCalled();
	});

	it("falls back to the reminder timezone and then UTC", async () => {
		const tokyo = await setupUser("tokyo@example.com");
		const utcUser = await setupUser("utc@example.com");
		await updateReminderSetting(tokyo.id, {
			enabled: false,
			timeOfDay: "09:00",
			weekdays: [1, 2, 3, 4, 5, 6, 7],
			timezone: "Asia/Tokyo",
			channel: "EMAIL",
		});
		await createWeightEntry(tokyo.id, { date: "2026-01-09", weightKg: 80 });
		await createWeightEntry(utcUser.id, { date: "2026-01-09", weightKg: 80 });
		// Sunday 23:30 UTC: Monday in Tokyo, still Sunday in UTC.
		const sundayUtc = new Date("2026-01-11T23:30:00.000Z");

		const result = await sendWeeklySummaries(sundayUtc);

		expect(result).toEqual({ sent: 1, skipped: 1, failed: 0 });
		const mail = mocks.sendEmail.mock.calls[0]?.[0] as { to: string };
		expect(mail.to).toBe("tokyo@example.com");
	});

	it("limits concurrent sends while isolating failures", async () => {
		const users = [];
		for (let index = 0; index < 7; index += 1) {
			const user = await setupUser(`user${index}@example.com`);
			await createWeightEntry(user.id, { date: "2026-01-10", weightKg: 80 });
			users.push(user);
		}
		let active = 0;
		let maxActive = 0;
		mocks.sendEmail.mockImplementation(async (message: { to: string }) => {
			active += 1;
			maxActive = Math.max(maxActive, active);
			await new Promise((resolve) => setTimeout(resolve, 15));
			active -= 1;
			if (message.to === "user3@example.com") {
				throw new Error("SMTP down");
			}
			return { messageId: "ok" };
		});

		const result = await sendWeeklySummaries(monday);

		expect(users).toHaveLength(7);
		expect(result).toEqual({ sent: 6, skipped: 0, failed: 1 });
		expect(maxActive).toBeGreaterThan(1);
		expect(maxActive).toBeLessThanOrEqual(SUMMARY_SEND_CONCURRENCY);
	});

	it("formats goal progress in the template", () => {
		const text = buildWeeklySummaryText(
			{
				weekStart: "2026-01-05",
				weekEnd: "2026-01-11",
				startWeightKg: 80,
				endWeightKg: 76,
				changeKg: -4,
				averageKg: 78,
				entriesLogged: 3,
				streak: 2,
				goalProgress: 40,
			},
			"KG",
			"https://tracker.example/api/summary/unsubscribe?token=abc",
		);
		expect(text).toContain("Goal progress: 40%");
		expect(text).toContain("Streak: 2 days");
		expect(text).toContain("Unsubscribe: https://tracker.example");
	});
});

describe("weekly summary unsubscribe", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("disables only the token owner's weekly summary", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		await updateWeeklySummaryForUser(userA.id, true);
		await updateWeeklySummaryForUser(userB.id, true);
		const token = createWeeklySummaryUnsubscribeToken(userA.id);
		expect(verifyWeeklySummaryUnsubscribeToken(token)).toBe(userA.id);
		expect(verifyWeeklySummaryUnsubscribeToken(`${token}x`)).toBeNull();

		const response = await handleWeeklySummaryUnsubscribe(
			new Request(
				`https://tracker.example/api/summary/unsubscribe?token=${encodeURIComponent(token)}`,
				{ method: "POST" },
			),
		);

		expect(response.status).toBe(200);
		const settingsA = await prisma.userSettings.findUnique({
			where: { userId: userA.id },
		});
		const settingsB = await prisma.userSettings.findUnique({
			where: { userId: userB.id },
		});
		expect(settingsA?.weeklySummary).toBe(false);
		expect(settingsB?.weeklySummary).toBe(true);
	});
});
