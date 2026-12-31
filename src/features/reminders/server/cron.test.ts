// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	env: {
		CRON_SECRET: "cron-secret-that-is-long-enough-123456" as string | undefined,
	},
	isEmailConfigured: vi.fn(() => true),
	sendDueReminders: vi.fn(),
	sendWeeklySummaries: vi.fn(),
}));

vi.mock("#/env", () => ({ env: mocks.env }));
vi.mock("#/lib/email", () => ({
	isEmailConfigured: mocks.isEmailConfigured,
}));
vi.mock("./reminders.service", () => ({
	sendDueReminders: mocks.sendDueReminders,
}));
vi.mock("#/features/summary/server/summary.service", () => ({
	sendWeeklySummaries: mocks.sendWeeklySummaries,
}));

import { handleReminderCron } from "./cron";

const now = new Date("2026-01-05T09:00:00.000Z");

function request(
	method = "POST",
	secret: string | null = mocks.env.CRON_SECRET ?? null,
) {
	const headers: Record<string, string> = {};
	if (secret !== null) headers["x-cron-secret"] = secret;
	return new Request("https://tracker.example/api/cron/reminders", {
		method,
		headers,
	});
}

describe("handleReminderCron", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.env.CRON_SECRET = "cron-secret-that-is-long-enough-123456";
		mocks.isEmailConfigured.mockReturnValue(true);
		mocks.sendDueReminders.mockResolvedValue({
			sent: 1,
			skipped: 2,
			failed: 0,
		});
		mocks.sendWeeklySummaries.mockResolvedValue({
			sent: 3,
			skipped: 0,
			failed: 1,
		});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("rejects non-POST methods with 405 and Allow: POST", async () => {
		const response = await handleReminderCron(request("GET"), now);

		expect(response.status).toBe(405);
		expect(response.headers.get("Allow")).toBe("POST");
		expect(mocks.sendDueReminders).not.toHaveBeenCalled();
	});

	it("is disabled with 503 when CRON_SECRET is unset", async () => {
		mocks.env.CRON_SECRET = undefined;

		const response = await handleReminderCron(request("POST", "anything"), now);

		expect(response.status).toBe(503);
	});

	it("rejects missing and wrong secrets with 401", async () => {
		expect((await handleReminderCron(request("POST", null), now)).status).toBe(
			401,
		);
		expect(
			(
				await handleReminderCron(
					request("POST", "wrong-secret-that-is-long-enough-123"),
					now,
				)
			).status,
		).toBe(401);
		expect(mocks.sendDueReminders).not.toHaveBeenCalled();
	});

	it("returns 503 when email is not configured", async () => {
		mocks.isEmailConfigured.mockReturnValue(false);

		const response = await handleReminderCron(request(), now);

		expect(response.status).toBe(503);
		expect(mocks.sendDueReminders).not.toHaveBeenCalled();
	});

	it("runs reminders and summaries and returns their counts", async () => {
		const response = await handleReminderCron(request(), now);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			sent: 1,
			skipped: 2,
			failed: 0,
			weeklySummaries: { sent: 3, skipped: 0, failed: 1 },
		});
		expect(mocks.sendDueReminders).toHaveBeenCalledWith(now);
		expect(mocks.sendWeeklySummaries).toHaveBeenCalledWith(now);
	});

	it("still sends summaries when reminders throw", async () => {
		mocks.sendDueReminders.mockRejectedValue(new Error("boom"));
		const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

		const response = await handleReminderCron(request(), now);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			sent: 0,
			skipped: 0,
			failed: 1,
			weeklySummaries: { sent: 3, skipped: 0, failed: 1 },
		});
		expect(errorLog).toHaveBeenCalled();
	});

	it("still sends reminders when summaries throw", async () => {
		mocks.sendWeeklySummaries.mockRejectedValue(new Error("boom"));
		const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

		const response = await handleReminderCron(request(), now);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			sent: 1,
			skipped: 2,
			failed: 0,
			weeklySummaries: { sent: 0, skipped: 0, failed: 1 },
		});
		expect(errorLog).toHaveBeenCalled();
	});
});
