import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "#/db";
import { createTestUser, resetDatabase } from "./db";

describe("test database helpers", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("creates users with unique emails by default", async () => {
		const first = await createTestUser();
		const second = await createTestUser();

		expect(first.id).not.toBe(second.id);
		expect(first.email).not.toBe(second.email);
	});

	it("resets all auth tables", async () => {
		await createTestUser();
		await resetDatabase();

		expect(await prisma.user.count()).toBe(0);
	});
});
