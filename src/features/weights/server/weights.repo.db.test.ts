import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "#/db";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	bulkUpsertWeightEntries,
	countWeightEntries,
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

	it("clears the note on null and keeps it on undefined", async () => {
		const user = await createTestUser();
		const created = await createWeightEntry(user.id, entry);
		const change = { id: created.id, date: entry.date, weightKg: 71 };

		const kept = await updateWeightEntry(user.id, change);
		expect(kept).toMatchObject({ weightKg: 71, note: "Morning" });

		const cleared = await updateWeightEntry(user.id, { ...change, note: null });
		expect(cleared.note).toBeNull();
		expect((await listWeightEntries(user.id))[0].note).toBeNull();
	});

	it("does not let user B clear user A's note", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		const created = await createWeightEntry(userA.id, entry);

		await expect(
			updateWeightEntry(userB.id, { ...entry, id: created.id, note: null }),
		).rejects.toThrow("Not found");
		expect((await listWeightEntries(userA.id))[0].note).toBe("Morning");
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

	it("bulk imports new rows and skips existing dates by default", async () => {
		const user = await createTestUser();
		await createWeightEntry(user.id, entry);

		const counts = await bulkUpsertWeightEntries(user.id, [
			{ date: "2026-01-01", weightKg: 99 },
			{ date: "2026-01-02", weightKg: 71, note: "Imported" },
		]);

		expect(counts).toEqual({ created: 1, skipped: 1, updated: 0 });
		expect((await findWeightEntryByDate(user.id, "2026-01-01"))?.weightKg).toBe(
			72.4,
		);
		expect(await findWeightEntryByDate(user.id, "2026-01-02")).toMatchObject({
			weightKg: 71,
			note: "Imported",
		});
	});

	it("can update existing dates when requested", async () => {
		const user = await createTestUser();
		await createWeightEntry(user.id, entry);

		const counts = await bulkUpsertWeightEntries(
			user.id,
			[{ date: "2026-01-01", weightKg: 70, note: "Replaced" }],
			"update",
		);

		expect(counts).toEqual({ created: 0, skipped: 0, updated: 1 });
		expect(await findWeightEntryByDate(user.id, "2026-01-01")).toMatchObject({
			weightKg: 70,
			note: "Replaced",
		});
	});

	it("keeps the stored note, entry ID, and linked photo when replacing without a note", async () => {
		const user = await createTestUser();
		const created = await createWeightEntry(user.id, entry);
		const photo = await prisma.photo.create({
			data: {
				userId: user.id,
				s3Key: `test/${user.id}.jpg`,
				takenOn: new Date("2026-01-01T00:00:00.000Z"),
				weightEntryId: created.id,
				contentType: "image/jpeg",
				sizeBytes: 1,
			},
		});

		await bulkUpsertWeightEntries(
			user.id,
			[{ date: "2026-01-01", weightKg: 70 }],
			"update",
		);

		expect(await listWeightEntries(user.id)).toEqual([
			expect.objectContaining({
				id: created.id,
				weightKg: 70,
				note: "Morning",
			}),
		]);
		expect(
			await prisma.photo.findUniqueOrThrow({ where: { id: photo.id } }),
		).toMatchObject({ weightEntryId: created.id });
	});

	it("does not replace another user's entry", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		await createWeightEntry(userA.id, entry);
		await createWeightEntry(userB.id, { ...entry, weightKg: 90 });

		const counts = await bulkUpsertWeightEntries(
			userB.id,
			[{ date: "2026-01-01", weightKg: 80, note: "B" }],
			"update",
		);

		expect(counts).toEqual({ created: 0, skipped: 0, updated: 1 });
		expect(await listWeightEntries(userA.id)).toEqual([
			expect.objectContaining({ weightKg: 72.4, note: "Morning" }),
		]);
	});

	it("rolls back replaced entries when the import hits the entry limit", async () => {
		const user = await createTestUser();
		await createWeightEntry(user.id, entry);

		await expect(
			bulkUpsertWeightEntries(
				user.id,
				[
					{ date: "2026-01-01", weightKg: 99, note: "Lost?" },
					{ date: "2026-01-02", weightKg: 71 },
				],
				"update",
				{ maxEntries: 1 },
			),
		).rejects.toMatchObject({ code: "CONFLICT" });

		expect(await listWeightEntries(user.id)).toEqual([
			expect.objectContaining({ weightKg: 72.4, note: "Morning" }),
		]);
	});

	it("handles two concurrent imports without aborting or duplicating entries", async () => {
		const user = await createTestUser();
		const entries = Array.from({ length: 10 }, (_, index) => ({
			date: `2026-01-${String(index + 1).padStart(2, "0")}`,
			weightKg: 70 + index / 10,
			note: "Concurrent",
		}));

		const [first, second] = await Promise.all([
			bulkUpsertWeightEntries(user.id, entries),
			bulkUpsertWeightEntries(user.id, entries),
		]);

		expect(first.created + second.created).toBe(entries.length);
		expect(first.skipped + second.skipped).toBe(entries.length);
		expect(first.updated + second.updated).toBe(0);
		expect(await countWeightEntries(user.id)).toBe(entries.length);
	});

	it("checks the entry limit atomically when creating a single entry", async () => {
		const user = await createTestUser();
		await createWeightEntry(user.id, entry, { maxEntries: 1 });

		await expect(
			createWeightEntry(
				user.id,
				{ date: "2026-01-02", weightKg: 71 },
				{ maxEntries: 1 },
			),
		).rejects.toMatchObject({
			name: "AppError",
			code: "CONFLICT",
			message: "Entry limit reached",
		});
		expect(await countWeightEntries(user.id)).toBe(1);
	});

	it("checks the entry limit inside the import transaction", async () => {
		const user = await createTestUser();
		await createWeightEntry(user.id, entry);

		await expect(
			bulkUpsertWeightEntries(
				user.id,
				[
					{ date: "2026-01-02", weightKg: 71 },
					{ date: "2026-01-03", weightKg: 72 },
				],
				"skip",
				{ maxEntries: 2 },
			),
		).rejects.toMatchObject({
			name: "AppError",
			code: "CONFLICT",
			message: "Entry limit reached",
		});
		expect(await countWeightEntries(user.id)).toBe(1);
	});

	it("scopes bulk imports to the user", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		await createWeightEntry(userA.id, entry);

		const counts = await bulkUpsertWeightEntries(userB.id, [
			{ date: "2026-01-01", weightKg: 80 },
			{ date: "2026-01-02", weightKg: 79 },
		]);

		expect(counts).toEqual({ created: 2, skipped: 0, updated: 0 });
		expect(await findWeightEntryByDate(userA.id, "2026-01-01")).toMatchObject({
			weightKg: 72.4,
		});
		expect(await findWeightEntryByDate(userA.id, "2026-01-02")).toBeNull();
	});
});
