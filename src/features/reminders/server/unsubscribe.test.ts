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

	it("shows only a POST confirmation form on GET and does not disable", async () => {
		const token = createUnsubscribeToken("user-a");
		const url = `https://tracker.example/api/reminders/unsubscribe?token=${encodeURIComponent(token)}`;

		const response = await handleReminderUnsubscribe(new Request(url));

		expect(response.status).toBe(200);
		const body = await response.text();
		expect(body).toContain(`<form method="post">`);
		expect(body).toContain(`name="token" value="${token}"`);
		expect(body).toContain("Turn off reminders?");
		expect(mocks.disableReminder).not.toHaveBeenCalled();

		const formPost = await handleReminderUnsubscribe(
			new Request(url.replace(/\?.*$/, ""), {
				method: "POST",
				headers: { "content-type": "application/x-www-form-urlencoded" },
				body: new URLSearchParams({ token }).toString(),
			}),
		);
		expect(formPost.status).toBe(200);
		expect(await formPost.text()).toContain("Reminders are off");
		expect(mocks.disableReminder).toHaveBeenCalledWith("user-a");
	});

	it("supports RFC 8058 POST one-click unsubscribe", async () => {
		const token = createUnsubscribeToken("user-a");
		const url = `https://tracker.example/api/reminders/unsubscribe?token=${encodeURIComponent(token)}`;

		const postResponse = await handleReminderUnsubscribe(
			new Request(url, {
				method: "POST",
				headers: { "content-type": "application/x-www-form-urlencoded" },
				body: "List-Unsubscribe=One-Click",
			}),
		);

		expect(postResponse.status).toBe(200);
		expect(await postResponse.text()).toContain("Reminders are off");
		expect(mocks.disableReminder).toHaveBeenCalledOnce();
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
				{ method: "POST" },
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
