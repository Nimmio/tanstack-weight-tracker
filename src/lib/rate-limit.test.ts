import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "#/db";
import { resetDatabase } from "#/test/db";
import { consumeRateLimit } from "./rate-limit";

describe("consumeRateLimit", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("allows attempts up to the limit and rejects the next one", async () => {
		expect(await consumeRateLimit("sign-in-email:a@example.com", 60, 2)).toBe(
			true,
		);
		expect(await consumeRateLimit("sign-in-email:a@example.com", 60, 2)).toBe(
			true,
		);
		expect(await consumeRateLimit("sign-in-email:a@example.com", 60, 2)).toBe(
			false,
		);
	});

	it("keeps separate buckets per key", async () => {
		expect(await consumeRateLimit("sign-in-email:a@example.com", 60, 1)).toBe(
			true,
		);
		expect(await consumeRateLimit("sign-in-email:b@example.com", 60, 1)).toBe(
			true,
		);
		expect(await consumeRateLimit("sign-in-email:a@example.com", 60, 1)).toBe(
			false,
		);
	});

	it("resets the counter after the window elapses", async () => {
		expect(await consumeRateLimit("delete-account:user-a", 1, 1)).toBe(true);
		expect(await consumeRateLimit("delete-account:user-a", 1, 1)).toBe(false);

		await prisma.rateLimit.update({
			where: { key: "delete-account:user-a" },
			data: { lastRequest: BigInt(Date.now() - 2000) },
		});

		expect(await consumeRateLimit("delete-account:user-a", 1, 1)).toBe(true);
	});

	it("never allows more than the limit under concurrent calls", async () => {
		const results = await Promise.all(
			Array.from({ length: 10 }, () =>
				consumeRateLimit("concurrent:user-a", 60, 3),
			),
		);

		expect(results.filter(Boolean)).toHaveLength(3);
		const row = await prisma.rateLimit.findUnique({
			where: { key: "concurrent:user-a" },
		});
		// The counter stops at max + 1 so repeated blocked attempts stay rejected
		// without growing the column without bound.
		expect(row?.count).toBe(4);
	});
});
