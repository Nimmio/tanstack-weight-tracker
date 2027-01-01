// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	env: { BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-hmac" },
	disable: vi.fn(),
}));

vi.mock("#/env", () => ({ env: mocks.env }));

import { createSignedToken } from "./signed-token";
import { createUnsubscribeHandler } from "./unsubscribe-handler";

const PURPOSE = "test-unsubscribe";

const handle = createUnsubscribeHandler({
	purpose: PURPOSE,
	disable: mocks.disable,
	messages: {
		confirmTitle: "unsubscribe_reminders_confirm_title",
		confirmBody: "unsubscribe_reminders_confirm_body",
		confirmButton: "unsubscribe_confirm_button",
		done: "unsubscribe_reminders_done",
	},
});

describe("createUnsubscribeHandler", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.disable.mockResolvedValue(true);
	});

	it("renders a POST confirmation form on GET without side effects", async () => {
		const token = createSignedToken(PURPOSE, "user-a");
		const response = await handle(
			new Request(
				`https://tracker.example/unsubscribe?token=${encodeURIComponent(token)}`,
			),
		);

		expect(response.status).toBe(200);
		const body = await response.text();
		expect(body).toContain('<form method="post">');
		expect(body).toContain(`name="token" value="${token}"`);
		expect(mocks.disable).not.toHaveBeenCalled();
	});

	it("executes on POST with the token in the form body", async () => {
		const token = createSignedToken(PURPOSE, "user-a");
		const response = await handle(
			new Request("https://tracker.example/unsubscribe", {
				method: "POST",
				headers: { "content-type": "application/x-www-form-urlencoded" },
				body: new URLSearchParams({ token }).toString(),
			}),
		);

		expect(response.status).toBe(200);
		expect(await response.text()).toContain("Reminders are off");
		expect(mocks.disable).toHaveBeenCalledWith("user-a");
	});

	it("executes on RFC 8058 one-click POST with the token in the URL", async () => {
		const token = createSignedToken(PURPOSE, "user-a");
		const response = await handle(
			new Request(
				`https://tracker.example/unsubscribe?token=${encodeURIComponent(token)}`,
				{
					method: "POST",
					headers: { "content-type": "application/x-www-form-urlencoded" },
					body: "List-Unsubscribe=One-Click",
				},
			),
		);

		expect(response.status).toBe(200);
		expect(await response.text()).toContain("Reminders are off");
		expect(mocks.disable).toHaveBeenCalledOnce();
		expect(mocks.disable).toHaveBeenCalledWith("user-a");
	});

	it("rejects invalid or missing tokens without side effects", async () => {
		for (const url of [
			"https://tracker.example/unsubscribe",
			"https://tracker.example/unsubscribe?token=bad",
			`https://tracker.example/unsubscribe?token=${encodeURIComponent(createSignedToken("other-purpose", "user-a"))}`,
		]) {
			const response = await handle(new Request(url));
			expect(response.status).toBe(400);
		}
		expect(mocks.disable).not.toHaveBeenCalled();
	});

	it("returns 404 on POST when the token is valid but nothing was disabled", async () => {
		mocks.disable.mockResolvedValue(false);
		const token = createSignedToken(PURPOSE, "user-a");
		const response = await handle(
			new Request(
				`https://tracker.example/unsubscribe?token=${encodeURIComponent(token)}`,
				{ method: "POST" },
			),
		);

		expect(response.status).toBe(404);
	});

	it("never reflects a malicious token into the page", async () => {
		const response = await handle(
			new Request(
				`https://tracker.example/unsubscribe?token=${encodeURIComponent("<script>alert(1)</script>")}`,
			),
		);

		expect(response.status).toBe(400);
		expect(await response.text()).not.toContain("<script>");
	});
});
