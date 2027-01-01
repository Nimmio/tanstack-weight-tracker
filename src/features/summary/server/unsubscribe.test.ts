// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	env: {
		BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-hmac",
	},
	updateMany: vi.fn(),
}));

vi.mock("#/env", () => ({ env: mocks.env }));
vi.mock("#/db", () => ({
	prisma: { userSettings: { updateMany: mocks.updateMany } },
}));

import {
	createWeeklySummaryUnsubscribeToken,
	handleWeeklySummaryUnsubscribe,
	verifyWeeklySummaryUnsubscribeToken,
} from "./unsubscribe";

describe("weekly summary unsubscribe", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.updateMany.mockResolvedValue({ count: 1 });
	});

	it("verifies a token and rejects tampering", () => {
		const token = createWeeklySummaryUnsubscribeToken("user-a");

		expect(verifyWeeklySummaryUnsubscribeToken(token)).toBe("user-a");
		expect(verifyWeeklySummaryUnsubscribeToken(`${token}x`)).toBeNull();
	});

	it("shows only a POST confirmation form on GET and does not disable", async () => {
		const token = createWeeklySummaryUnsubscribeToken("user-a");
		const url = `https://tracker.example/api/summary/unsubscribe?token=${encodeURIComponent(token)}`;

		const getResponse = await handleWeeklySummaryUnsubscribe(new Request(url));
		expect(getResponse.status).toBe(200);
		const body = await getResponse.text();
		expect(body).toContain(`<form method="post">`);
		expect(body).toContain(`name="token" value="${token}"`);
		expect(body).toContain("Turn off weekly summaries?");
		expect(mocks.updateMany).not.toHaveBeenCalled();

		const formPost = await handleWeeklySummaryUnsubscribe(
			new Request(url.replace(/\?.*$/, ""), {
				method: "POST",
				headers: { "content-type": "application/x-www-form-urlencoded" },
				body: new URLSearchParams({ token }).toString(),
			}),
		);
		expect(formPost.status).toBe(200);
		expect(await formPost.text()).toContain("Weekly summary emails are off");
		expect(mocks.updateMany).toHaveBeenCalledWith({
			where: { userId: "user-a" },
			data: { weeklySummary: false },
		});
	});

	it("supports RFC 8058 POST one-click unsubscribe", async () => {
		const token = createWeeklySummaryUnsubscribeToken("user-a");
		const url = `https://tracker.example/api/summary/unsubscribe?token=${encodeURIComponent(token)}`;

		const postResponse = await handleWeeklySummaryUnsubscribe(
			new Request(url, {
				method: "POST",
				body: "List-Unsubscribe=One-Click",
			}),
		);
		expect(postResponse.status).toBe(200);
		expect(mocks.updateMany).toHaveBeenCalledOnce();
	});

	it("returns 400 for invalid tokens and 404 when no settings row exists", async () => {
		expect(
			(
				await handleWeeklySummaryUnsubscribe(
					new Request(
						"https://tracker.example/api/summary/unsubscribe?token=bad",
					),
				)
			).status,
		).toBe(400);

		mocks.updateMany.mockResolvedValue({ count: 0 });
		const token = createWeeklySummaryUnsubscribeToken("user-a");
		const response = await handleWeeklySummaryUnsubscribe(
			new Request(
				`https://tracker.example/api/summary/unsubscribe?token=${encodeURIComponent(token)}`,
				{ method: "POST" },
			),
		);
		expect(response.status).toBe(404);
	});
});
