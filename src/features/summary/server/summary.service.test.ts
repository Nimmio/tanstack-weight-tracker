// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "#/db";
import { updateWeeklySummaryForUser } from "#/features/settings/server/settings.repo";
import { createWeightEntry } from "#/features/weights/server/weights.repo";
import { createTestUser, resetDatabase } from "#/test/db";
import { buildWeeklySummaryText, sendWeeklySummaries } from "./summary.service";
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
