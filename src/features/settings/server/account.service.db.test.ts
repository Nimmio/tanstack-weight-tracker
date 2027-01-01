import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "#/db";
import { createTestUser, resetDatabase } from "#/test/db";
import { deleteAccountForUser } from "./account.service";

const s3 = vi.hoisted(() => ({
	deleteAllUserObjects: vi.fn(),
}));

vi.mock("#/lib/s3", () => ({
	deleteAllUserObjects: s3.deleteAllUserObjects,
}));

describe("deleteAccountForUser", () => {
	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		s3.deleteAllUserObjects.mockResolvedValue(undefined);
	});

	it("deletes the user's S3 objects and rows but leaves other users alone", async () => {
		const userA = await createTestUser({ id: "user-a" });
		const userB = await createTestUser({ id: "user-b" });
		await prisma.photo.createMany({
			data: [
				{
					userId: userA.id,
					s3Key: "users/user-a/photos/one.jpg",
					takenOn: new Date("2026-01-01T00:00:00.000Z"),
					contentType: "image/jpeg",
					sizeBytes: 10,
				},
				{
					userId: userA.id,
					s3Key: "users/user-a/photos/two.jpg",
					takenOn: new Date("2026-01-02T00:00:00.000Z"),
					contentType: "image/jpeg",
					sizeBytes: 10,
				},
				{
					userId: userB.id,
					s3Key: "users/user-b/photos/keep.jpg",
					takenOn: new Date("2026-01-03T00:00:00.000Z"),
					contentType: "image/jpeg",
					sizeBytes: 10,
				},
			],
		});

		await deleteAccountForUser(userA.id);

		expect(s3.deleteAllUserObjects).toHaveBeenCalledWith(userA.id);
		expect(
			await prisma.user.findUnique({ where: { id: userA.id } }),
		).toBeNull();
		expect(await prisma.photo.count({ where: { userId: userA.id } })).toBe(0);
		expect(
			await prisma.user.findUnique({ where: { id: userB.id } }),
		).not.toBeNull();
		expect(await prisma.photo.count({ where: { userId: userB.id } })).toBe(1);
	});
});
