import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDatabase } from "#/test/db";
import { getGoalForUser, upsertGoalForUser } from "./goal.repo";

const goal = {
	targetWeightKg: 70,
	startWeightKg: 80,
	targetDate: "2026-12-31",
};

describe("goal repository", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("creates and replaces a goal", async () => {
		const user = await createTestUser();

		const created = await upsertGoalForUser(user.id, goal);
		expect(created.targetWeightKg).toBe(70);
		expect(created.targetDate).toBe("2026-12-31");

		const updated = await upsertGoalForUser(user.id, {
			...goal,
			targetWeightKg: 68,
		});
		expect(updated.id).toBe(created.id);
		expect(updated.targetWeightKg).toBe(68);
	});

	it("returns null when there is no goal", async () => {
		const user = await createTestUser();
		expect(await getGoalForUser(user.id)).toBeNull();
	});

	it("keeps users isolated", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });

		await upsertGoalForUser(userA.id, goal);
		await upsertGoalForUser(userB.id, { targetWeightKg: 60 });

		expect((await getGoalForUser(userA.id))?.targetWeightKg).toBe(70);
		expect((await getGoalForUser(userB.id))?.targetWeightKg).toBe(60);

		await upsertGoalForUser(userB.id, { targetWeightKg: 59 });
		expect((await getGoalForUser(userA.id))?.targetWeightKg).toBe(70);
	});
});
