// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "#/db";
import { createWeightEntry } from "#/features/weights/server/weights.repo";
import { createTestUser, resetDatabase } from "#/test/db";
import type { PhotoAngle } from "../schemas";

const s3 = vi.hoisted(() => ({
	head: vi.fn(),
	delete: vi.fn(),
	presignGet: vi.fn(),
	presignPut: vi.fn(),
	promote: vi.fn(),
	readHeader: vi.fn(),
}));

vi.mock("#/lib/s3", async () => ({
	...(await vi.importActual<typeof import("#/lib/s3-keys")>("#/lib/s3-keys")),
	headPhotoObject: s3.head,
	readPhotoHeader: s3.readHeader,
	deleteObject: s3.delete,
	presignGet: s3.presignGet,
	presignPut: s3.presignPut,
	promotePhotoObject: s3.promote,
}));

import {
	getPhotoForUser,
	listPhotoDaysForUser,
	listPhotoPickerOptionsForUser,
	listPhotosForDayForUser,
	listPhotosPageForUser,
} from "./photos.service";

type SeedPhoto = {
	id: string;
	takenOn: string;
	createdAt: string;
	angle?: PhotoAngle;
	weightEntryId?: string;
};

/**
 * Inserts a photo with deterministic ordering fields for service tests.
 *
 * @param userId - Owner of the photo.
 * @param seed - Explicit ID, date, timestamp, and optional tags.
 */
async function seedPhoto(userId: string, seed: SeedPhoto) {
	await prisma.photo.create({
		data: {
			id: seed.id,
			userId,
			s3Key: `users/${userId}/photos/${seed.id}.jpg`,
			takenOn: new Date(`${seed.takenOn}T00:00:00.000Z`),
			createdAt: new Date(seed.createdAt),
			angle: seed.angle ?? null,
			weightEntryId: seed.weightEntryId ?? null,
			contentType: "image/jpeg",
			sizeBytes: 100,
		},
	});
}

describe("paginated photo service", () => {
	let userId: string;

	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		const user = await createTestUser({ id: "user-a" });
		userId = user.id;
		s3.presignGet.mockImplementation(
			async (_userId: string, key: string) => `https://signed.example/${key}`,
		);
	});

	it("paginates over more than two pages and presigns only the returned page", async () => {
		const seeds: SeedPhoto[] = [
			{
				id: "p1",
				takenOn: "2026-01-01",
				createdAt: "2026-01-01T10:00:00.000Z",
			},
			{
				id: "p2",
				takenOn: "2026-01-01",
				createdAt: "2026-01-01T10:00:00.000Z",
			},
			{
				id: "p3",
				takenOn: "2026-01-02",
				createdAt: "2026-01-02T10:00:00.000Z",
			},
			{
				id: "p4",
				takenOn: "2026-01-02",
				createdAt: "2026-01-02T12:00:00.000Z",
			},
			{
				id: "p5",
				takenOn: "2026-01-03",
				createdAt: "2026-01-03T10:00:00.000Z",
			},
		];
		for (const seed of seeds) await seedPhoto(userId, seed);

		const first = await listPhotosPageForUser(userId, { limit: 2 });
		expect(first.items.map((item) => item.id)).toEqual(["p5", "p4"]);
		expect(first.nextCursor).toEqual(expect.any(String));
		expect(first.items[0]?.url).toBe(
			"https://signed.example/users/user-a/photos/p5.jpg",
		);
		// Look-ahead row must not trigger an extra presign call.
		expect(s3.presignGet).toHaveBeenCalledTimes(2);

		const second = await listPhotosPageForUser(userId, {
			limit: 2,
			cursor: first.nextCursor ?? undefined,
		});
		expect(second.items.map((item) => item.id)).toEqual(["p3", "p2"]);
		expect(second.nextCursor).toEqual(expect.any(String));
		expect(s3.presignGet).toHaveBeenCalledTimes(4);

		const third = await listPhotosPageForUser(userId, {
			limit: 2,
			cursor: second.nextCursor ?? undefined,
		});
		expect(third.items.map((item) => item.id)).toEqual(["p1"]);
		expect(third.nextCursor).toBeNull();
		expect(s3.presignGet).toHaveBeenCalledTimes(5);
	});

	it("rejects an invalid cursor before querying S3", async () => {
		await seedPhoto(userId, {
			id: "p1",
			takenOn: "2026-01-01",
			createdAt: "2026-01-01T10:00:00.000Z",
		});

		await expect(
			listPhotosPageForUser(userId, { cursor: "tampered" }),
		).rejects.toMatchObject({ name: "AppError", code: "BAD_REQUEST" });
		expect(s3.presignGet).not.toHaveBeenCalled();
	});

	it("applies angle and date filters to the page", async () => {
		await seedPhoto(userId, {
			id: "front-in",
			takenOn: "2026-01-02",
			createdAt: "2026-01-02T10:00:00.000Z",
			angle: "FRONT",
		});
		await seedPhoto(userId, {
			id: "front-out",
			takenOn: "2026-01-05",
			createdAt: "2026-01-05T10:00:00.000Z",
			angle: "FRONT",
		});
		await seedPhoto(userId, {
			id: "none-in",
			takenOn: "2026-01-02",
			createdAt: "2026-01-02T10:00:00.000Z",
		});

		const front = await listPhotosPageForUser(userId, {
			angle: "FRONT",
			from: "2026-01-01",
			to: "2026-01-03",
		});
		expect(front.items.map((item) => item.id)).toEqual(["front-in"]);

		const none = await listPhotosPageForUser(userId, { angle: "NONE" });
		expect(none.items.map((item) => item.id)).toEqual(["none-in"]);
	});

	it("returns an empty page for a user with no photos and isolates users", async () => {
		const userB = await createTestUser({ id: "user-b" });
		await seedPhoto(userId, {
			id: "p1",
			takenOn: "2026-01-01",
			createdAt: "2026-01-01T10:00:00.000Z",
		});

		expect(await listPhotosPageForUser(userB.id, {})).toEqual({
			items: [],
			nextCursor: null,
		});
		expect(await listPhotoDaysForUser(userB.id)).toEqual([]);
		expect(
			await listPhotosForDayForUser(userB.id, { date: "2026-01-01" }),
		).toEqual([]);
		expect(await listPhotoPickerOptionsForUser(userB.id)).toEqual([]);
		expect(s3.presignGet).not.toHaveBeenCalled();
	});

	it("aggregates photo days without presigning URLs", async () => {
		await seedPhoto(userId, {
			id: "a1",
			takenOn: "2026-01-01",
			createdAt: "2026-01-01T10:00:00.000Z",
		});
		await seedPhoto(userId, {
			id: "a2",
			takenOn: "2026-01-01",
			createdAt: "2026-01-01T12:00:00.000Z",
		});

		expect(await listPhotoDaysForUser(userId)).toEqual([
			{ date: "2026-01-01", count: 2, firstPhotoId: "a2" },
		]);
		expect(s3.presignGet).not.toHaveBeenCalled();
	});

	it("lists one day's photos with presigned URLs", async () => {
		await seedPhoto(userId, {
			id: "m1",
			takenOn: "2026-01-02",
			createdAt: "2026-01-02T10:00:00.000Z",
		});
		await seedPhoto(userId, {
			id: "m2",
			takenOn: "2026-01-02",
			createdAt: "2026-01-02T11:00:00.000Z",
		});
		await seedPhoto(userId, {
			id: "other",
			takenOn: "2026-01-03",
			createdAt: "2026-01-03T10:00:00.000Z",
		});

		const day = await listPhotosForDayForUser(userId, { date: "2026-01-02" });
		expect(day.map((item) => item.id)).toEqual(["m2", "m1"]);
		expect(
			day.every((item) => item.url.startsWith("https://signed.example/")),
		).toBe(true);
		expect(s3.presignGet).toHaveBeenCalledTimes(2);
	});

	it("loads a single photo for its owner and rejects foreign or missing photos", async () => {
		const userB = await createTestUser({ id: "user-b" });
		await seedPhoto(userId, {
			id: "p1",
			takenOn: "2026-01-01",
			createdAt: "2026-01-01T10:00:00.000Z",
		});

		const photo = await getPhotoForUser(userId, "p1");
		expect(photo.id).toBe("p1");
		expect(photo.url).toBe("https://signed.example/users/user-a/photos/p1.jpg");
		expect(s3.presignGet).toHaveBeenCalledTimes(1);

		await expect(getPhotoForUser(userB.id, "p1")).rejects.toMatchObject({
			name: "AppError",
			code: "NOT_FOUND",
		});
		await expect(getPhotoForUser(userId, "missing")).rejects.toMatchObject({
			name: "AppError",
			code: "NOT_FOUND",
		});
		expect(s3.presignGet).toHaveBeenCalledTimes(1);
	});

	it("lists picker options without presigning URLs", async () => {
		const entry = await createWeightEntry(userId, {
			date: "2026-01-01",
			weightKg: 70,
		});
		await seedPhoto(userId, {
			id: "linked",
			takenOn: "2026-01-01",
			createdAt: "2026-01-01T10:00:00.000Z",
			angle: "SIDE",
			weightEntryId: entry.id,
		});

		expect(await listPhotoPickerOptionsForUser(userId)).toEqual([
			{
				id: "linked",
				takenOn: "2026-01-01",
				angle: "SIDE",
				weightEntryId: entry.id,
			},
		]);
		expect(s3.presignGet).not.toHaveBeenCalled();
	});

	it("fills thumbUrl in every function that returns photo URLs", async () => {
		const uuid = "11111111-1111-4111-8111-111111111111";
		const thumbKey = `users/user-a/photos/${uuid}.thumb.webp`;
		for (const id of ["with", "without", "malformed"]) {
			await seedPhoto(userId, {
				id,
				takenOn: "2026-01-01",
				createdAt: "2026-01-01T10:00:00.000Z",
			});
		}
		await prisma.photo.update({ where: { id: "with" }, data: { thumbKey } });
		await prisma.photo.update({
			where: { id: "malformed" },
			data: { thumbKey: `users/user-b/photos/${uuid}.thumb.webp` },
		});

		const lists = [
			(await listPhotosPageForUser(userId, {})).items,
			await listPhotosForDayForUser(userId, { date: "2026-01-01" }),
			await Promise.all(
				["with", "without", "malformed"].map((id) =>
					getPhotoForUser(userId, id),
				),
			),
		];
		for (const photos of lists) {
			const thumbs = Object.fromEntries(
				photos.map((photo) => [photo.id, photo.thumbUrl]),
			);
			expect(thumbs).toEqual({
				with: `https://signed.example/${thumbKey}`,
				without: null,
				malformed: null,
			});
			for (const photo of photos) expect(photo).not.toHaveProperty("thumbKey");
		}
	});
});
