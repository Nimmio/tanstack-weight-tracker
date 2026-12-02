import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	createWeightEntry,
	findWeightEntryByDate,
	listWeightEntries,
	removeWeightEntry,
	updateWeightEntry,
} from "./weights.repo";

const entry = {
	date: "2026-01-01",
	weightKg: 72.4,
	note: "Morning",
};

describe("weights repository", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("creates entries and lists them newest first", async () => {
		const user = await createTestUser();

		await createWeightEntry(user.id, entry);
		await createWeightEntry(user.id, { ...entry, date: "2026-01-03" });
		await createWeightEntry(user.id, { ...entry, date: "2026-01-02" });

		const list = await listWeightEntries(user.id);
		expect(list.map((item) => item.date)).toEqual([
			"2026-01-03",
			"2026-01-02",
			"2026-01-01",
		]);
		expect(list[0].weightKg).toBe(72.4);
	});

	it("finds an entry by date", async () => {
		const user = await createTestUser();
		const created = await createWeightEntry(user.id, entry);

		expect(await findWeightEntryByDate(user.id, entry.date)).toEqual(created);
		expect(await findWeightEntryByDate(user.id, "2026-01-02")).toBeNull();
	});

	it("reports a friendly conflict for a duplicate date", async () => {
		const user = await createTestUser();
		await createWeightEntry(user.id, entry);

		await expect(createWeightEntry(user.id, entry)).rejects.toMatchObject({
			name: "AppError",
			code: "CONFLICT",
			message: "An entry for this date already exists",
		});
	});

	it("reports a friendly conflict when an update collides with another date", async () => {
		const user = await createTestUser();
		await createWeightEntry(user.id, entry);
		const second = await createWeightEntry(user.id, {
			...entry,
			date: "2026-01-02",
		});

		await expect(
			updateWeightEntry(user.id, {
				id: second.id,
				...entry,
				weightKg: 71,
			}),
		).rejects.toMatchObject({
			name: "AppError",
			code: "CONFLICT",
			message: "An entry for this date already exists",
		});
	});

	it("allows different users to log the same date", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });

		await createWeightEntry(userA.id, entry);
		await createWeightEntry(userB.id, { ...entry, weightKg: 80 });

		expect(await listWeightEntries(userA.id)).toHaveLength(1);
		expect(await listWeightEntries(userB.id)).toHaveLength(1);
	});

	it("does not let user B update user A's entry", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		const created = await createWeightEntry(userA.id, entry);

		await expect(
			updateWeightEntry(userB.id, {
				id: created.id,
				...entry,
				weightKg: 99,
			}),
		).rejects.toThrow("Not found");

		const list = await listWeightEntries(userA.id);
		expect(list[0].weightKg).toBe(72.4);
	});

	it("does not let user B delete user A's entry", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		const created = await createWeightEntry(userA.id, entry);

		expect(await removeWeightEntry(userB.id, created.id)).toBe(false);
		expect(await listWeightEntries(userA.id)).toHaveLength(1);
		expect(await removeWeightEntry(userA.id, created.id)).toBe(true);
		expect(await listWeightEntries(userA.id)).toHaveLength(0);
	});
});
