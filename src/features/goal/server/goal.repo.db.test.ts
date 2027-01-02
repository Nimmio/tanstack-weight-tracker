import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "#/db";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	completeGoalAndStartNew,
	endActiveGoalForUser,
	getActiveGoal,
	getGoalForUser,
	listGoalsForUser,
	upsertGoalForUser,
} from "./goal.repo";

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

	it("completes the active goal and starts a new phase in one transaction", async () => {
		const user = await createTestUser();
		const first = await upsertGoalForUser(user.id, {
			...goal,
			type: "CUT",
		});

		const second = await completeGoalAndStartNew(user.id, {
			targetWeightKg: 78,
			startWeightKg: 70,
			type: "BULK",
		});

		expect(second.status).toBe("ACTIVE");
		expect(second.type).toBe("BULK");
		expect((await getActiveGoal(user.id))?.id).toBe(second.id);
		const history = await listGoalsForUser(user.id);
		expect(history.map((item) => item.id)).toEqual([second.id, first.id]);
		expect(history[1]).toMatchObject({ status: "DONE", type: "CUT" });
		expect(history[1]?.endedAt).toBeTruthy();
	});

	it("keeps a reached goal in the history when maintaining", async () => {
		const user = await createTestUser();
		const reached = await upsertGoalForUser(user.id, { ...goal, type: "CUT" });

		const maintain = await completeGoalAndStartNew(user.id, {
			targetWeightKg: 70,
			startWeightKg: 70,
			targetDate: null,
			type: "MAINTAIN",
			bandKg: null,
		});

		expect(maintain).toMatchObject({
			status: "ACTIVE",
			type: "MAINTAIN",
			targetDate: null,
			bandKg: 1,
		});
		const history = await listGoalsForUser(user.id);
		expect(history).toHaveLength(2);
		const previous = history.find((item) => item.id === reached.id);
		expect(previous).toMatchObject({
			status: "DONE",
			type: "CUT",
			targetWeightKg: 70,
			startWeightKg: 80,
			targetDate: "2026-12-31",
		});
		expect(previous?.endedAt).toBeTruthy();
	});

	it("enforces at most one active goal per user in the database", async () => {
		await prisma.$executeRawUnsafe(
			`CREATE UNIQUE INDEX IF NOT EXISTS "goal_one_active_per_user" ON "goal"("userId") WHERE "status" = 'ACTIVE'`,
		);
		const user = await createTestUser();
		await upsertGoalForUser(user.id, goal);

		await expect(
			prisma.goal.create({
				data: {
					userId: user.id,
					targetWeightKg: 75,
					status: "ACTIVE",
				},
			}),
		).rejects.toThrow();
	});

	it.each([
		["saving", upsertGoalForUser],
		["starting a new phase", completeGoalAndStartNew],
	])("handles several requests %s at the same time", async (_name, save) => {
		await prisma.$executeRawUnsafe(
			`CREATE UNIQUE INDEX IF NOT EXISTS "goal_one_active_per_user" ON "goal"("userId") WHERE "status" = 'ACTIVE'`,
		);
		const user = await createTestUser();

		const outcomes = await Promise.allSettled(
			Array.from({ length: 6 }, (_, index) =>
				save(user.id, { ...goal, targetWeightKg: 60 + index }),
			),
		);

		expect(outcomes.map((outcome) => outcome.status)).toEqual(
			Array.from({ length: 6 }, () => "fulfilled"),
		);
		const goals = await listGoalsForUser(user.id);
		expect(goals.filter((item) => item.status === "ACTIVE")).toHaveLength(1);
	});

	it("ends the active goal, keeps it in the history and allows a new one", async () => {
		const user = await createTestUser();
		const first = await upsertGoalForUser(user.id, goal);

		expect(await endActiveGoalForUser(user.id)).toEqual({ ended: true });

		expect(await getActiveGoal(user.id)).toBeNull();
		const history = await listGoalsForUser(user.id);
		expect(history).toHaveLength(1);
		expect(history[0]).toMatchObject({ id: first.id, status: "DONE" });
		expect(history[0]?.endedAt).toBeTruthy();

		const next = await upsertGoalForUser(user.id, { targetWeightKg: 68 });
		expect(next.id).not.toBe(first.id);
		expect((await getActiveGoal(user.id))?.id).toBe(next.id);
	});

	it("ends only the given user's goal", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		await upsertGoalForUser(userB.id, goal);

		expect(await endActiveGoalForUser(userA.id)).toEqual({ ended: false });

		expect(await getActiveGoal(userB.id)).toMatchObject({
			status: "ACTIVE",
			endedAt: null,
		});
	});

	it("reports nothing to end without a goal", async () => {
		const user = await createTestUser();
		expect(await endActiveGoalForUser(user.id)).toEqual({ ended: false });
		expect(await listGoalsForUser(user.id)).toEqual([]);
	});

	it("stores a target band for maintain goals", async () => {
		const user = await createTestUser();
		const maintain = await upsertGoalForUser(user.id, {
			targetWeightKg: 75,
			type: "MAINTAIN",
			bandKg: 1.5,
		});
		expect(maintain).toMatchObject({
			type: "MAINTAIN",
			bandKg: 1.5,
		});
	});
});
