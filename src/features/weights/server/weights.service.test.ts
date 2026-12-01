import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	createWeightForUser,
	listWeightsForUser,
	removeWeightForUser,
	updateWeightForUser,
} from "./weights.service";

const input = {
	date: "2026-01-01",
	weightKg: 70,
	note: "First",
};

describe("weight server logic", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("lists only the requested user's entries", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		await createWeightForUser(userA.id, input);

		expect(await listWeightsForUser(userA.id)).toHaveLength(1);
		expect(await listWeightsForUser(userB.id)).toHaveLength(0);
	});

	it("does not update another user's entry", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		const created = await createWeightForUser(userA.id, input);

		await expect(
			updateWeightForUser(userB.id, {
				id: created.id,
				...input,
				weightKg: 80,
			}),
		).rejects.toThrow("Weight entry not found");
	});

	it("does not delete another user's entry", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		const created = await createWeightForUser(userA.id, input);

		expect(await removeWeightForUser(userB.id, created.id)).toBe(false);
		expect(await listWeightsForUser(userA.id)).toHaveLength(1);
	});
});
