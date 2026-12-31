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

	it("disables the weekly summary for GET and one-click POST", async () => {
		const token = createWeeklySummaryUnsubscribeToken("user-a");
		const url = `https://tracker.example/api/summary/unsubscribe?token=${encodeURIComponent(token)}`;

		const getResponse = await handleWeeklySummaryUnsubscribe(new Request(url));
		expect(getResponse.status).toBe(200);
		expect(await getResponse.text()).toContain("Weekly summary emails are off");

		const postResponse = await handleWeeklySummaryUnsubscribe(
			new Request(url, {
				method: "POST",
				body: "List-Unsubscribe=One-Click",
			}),
		);
		expect(postResponse.status).toBe(200);
		expect(mocks.updateMany).toHaveBeenCalledTimes(2);
		expect(mocks.updateMany).toHaveBeenCalledWith({
			where: { userId: "user-a" },
			data: { weeklySummary: false },
		});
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
			),
		);
		expect(response.status).toBe(404);
	});
});
