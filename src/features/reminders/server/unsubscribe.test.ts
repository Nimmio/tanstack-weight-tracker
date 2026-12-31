// @vitest-environment node
import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	env: {
		BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-hmac",
	},
	disableReminder: vi.fn(),
}));

vi.mock("#/env", () => ({ env: mocks.env }));
vi.mock("./reminders.repo", () => ({
	disableReminder: mocks.disableReminder,
}));

import {
	createUnsubscribeToken,
	handleReminderUnsubscribe,
	verifyUnsubscribeToken,
} from "./unsubscribe";

describe("reminder unsubscribe", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.disableReminder.mockResolvedValue(true);
	});

	it("verifies legacy tokens created with the original HMAC input", () => {
		const userId = "user-a";
		const encoded = Buffer.from(userId, "utf8").toString("base64url");
		const signature = createHmac("sha256", mocks.env.BETTER_AUTH_SECRET)
			.update(`reminder-unsubscribe:${userId}`)
			.digest("base64url");

		expect(verifyUnsubscribeToken(`${encoded}.${signature}`)).toBe(userId);
	});

	it("rejects tampered tokens and tokens from another purpose", () => {
		const token = createUnsubscribeToken("user-a");
		const encoded = Buffer.from("user-a", "utf8").toString("base64url");
		const otherSignature = createHmac("sha256", mocks.env.BETTER_AUTH_SECRET)
			.update("weekly-summary-unsubscribe:user-a")
			.digest("base64url");

		expect(verifyUnsubscribeToken(`${token}x`)).toBeNull();
		expect(verifyUnsubscribeToken(`${encoded}.${otherSignature}`)).toBeNull();
	});

	it("disables reminders for GET and RFC 8058 POST one-click", async () => {
		const token = createUnsubscribeToken("user-a");
		const url = `https://tracker.example/api/reminders/unsubscribe?token=${encodeURIComponent(token)}`;

		const getResponse = await handleReminderUnsubscribe(new Request(url));
		expect(getResponse.status).toBe(200);
		expect(await getResponse.text()).toContain("Reminders are off");

		const postResponse = await handleReminderUnsubscribe(
			new Request(url, {
				method: "POST",
				headers: { "content-type": "application/x-www-form-urlencoded" },
				body: "List-Unsubscribe=One-Click",
			}),
		);
		expect(postResponse.status).toBe(200);
		expect(mocks.disableReminder).toHaveBeenCalledTimes(2);
		expect(mocks.disableReminder).toHaveBeenCalledWith("user-a");
	});

	it("rejects invalid tokens and missing settings", async () => {
		const invalid = await handleReminderUnsubscribe(
			new Request(
				"https://tracker.example/api/reminders/unsubscribe?token=bad",
			),
		);
		expect(invalid.status).toBe(400);
		expect(mocks.disableReminder).not.toHaveBeenCalled();

		mocks.disableReminder.mockResolvedValue(false);
		const token = createUnsubscribeToken("user-a");
		const missing = await handleReminderUnsubscribe(
			new Request(
				`https://tracker.example/api/reminders/unsubscribe?token=${encodeURIComponent(token)}`,
			),
		);
		expect(missing.status).toBe(404);
	});

	it("never reflects a malicious token into the page", async () => {
		const response = await handleReminderUnsubscribe(
			new Request(
				`https://tracker.example/api/reminders/unsubscribe?token=${encodeURIComponent("<script>alert(1)</script>")}`,
			),
		);

		expect(response.status).toBe(400);
		const body = await response.text();
		expect(body).not.toContain("<script>");
	});
});
