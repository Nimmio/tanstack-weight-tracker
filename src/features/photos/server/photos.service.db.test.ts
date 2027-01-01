import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "#/db";
import { createWeightEntry } from "#/features/weights/server/weights.repo";
import {
	createWeightForUser,
	removeWeightForUser,
} from "#/features/weights/server/weights.service";
import { MAX_BYTES_PER_USER, MAX_PHOTOS_PER_USER } from "#/lib/s3";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	confirmUploadForUser,
	findPhotoForUser,
	listPhotosForUser,
	relinkPhotosForUser,
	removePhotoForUser,
	requestUploadForUser,
	updatePhotoDateForUser,
} from "./photos.service";

const s3 = vi.hoisted(() => ({
	head: vi.fn(),
	delete: vi.fn(),
	presignGet: vi.fn(),
	presignPut: vi.fn(),
	promote: vi.fn(),
	readHeader: vi.fn(),
}));

const PHOTO_KEY =
	"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg";

vi.mock("#/lib/s3", () => ({
	MAX_PHOTO_BYTES: 10 * 1024 * 1024,
	MAX_PHOTOS_PER_USER: 200,
	MAX_BYTES_PER_USER: 500 * 1024 * 1024,
	ALLOWED_PHOTO_TYPES: {
		"image/jpeg": "jpg",
		"image/png": "png",
		"image/webp": "webp",
		"image/heic": "heic",
	},
	isUserPhotoKey: (userId: string, key: string) => {
		const match =
			/^users\/([^/]+)\/photos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|heic)$/.exec(
				key,
			);
		return match !== null && match[1] === userId;
	},
	assertUploadablePhoto: (contentType: string, sizeBytes: number) => {
		if (
			!["image/jpeg", "image/png", "image/webp", "image/heic"].includes(
				contentType,
			)
		) {
			throw new Error("Unsupported image type");
		}
		if (sizeBytes <= 0 || sizeBytes > 10 * 1024 * 1024) {
			throw new Error("Photo must be 10 MB or smaller");
		}
		return contentType;
	},
	PENDING_UPLOAD_TTL_SECONDS: 15 * 60,
	headPhotoObject: s3.head,
	readPhotoHeader: s3.readHeader,
	deleteObject: s3.delete,
	presignGet: s3.presignGet,
	presignPut: s3.presignPut,
	promotePhotoObject: s3.promote,
}));

const JPEG_HEADER = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);
const HTML_HEADER = new TextEncoder().encode("<html><body>hi</body></html>");

const uploadInput = {
	key: PHOTO_KEY,
	takenOn: "2026-01-01",
	contentType: "image/jpeg" as const,
	sizeBytes: 1000,
};

/**
 * Inserts the pending-upload row that confirmation now requires.
 *
 * @param userId - Owner of the upload.
 * @param key - Object key issued by the presign step.
 * @param overrides - Optional type and size values.
 */
async function seedPending(
	userId: string,
	key: string = PHOTO_KEY,
	overrides: { contentType?: string; sizeBytes?: number } = {},
) {
	await prisma.pendingUpload.create({
		data: {
			userId,
			s3Key: key,
			contentType: overrides.contentType ?? "image/jpeg",
			sizeBytes: overrides.sizeBytes ?? 1000,
			expiresAt: new Date(Date.now() + 60_000),
		},
	});
}

/**
 * Returns the message a promise rejects with.
 *
 * @param promise - The promise to await.
 * @returns The rejection message, or null when it resolves.
 */
async function rejectionMessage(
	promise: Promise<unknown>,
): Promise<string | null> {
	try {
		await promise;
		return null;
	} catch (error) {
		return error instanceof Error ? error.message : String(error);
	}
}

describe("photo server logic", () => {
	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		s3.head.mockResolvedValue({
			ContentType: "image/jpeg",
			ContentLength: 1000,
		});
		s3.readHeader.mockResolvedValue(JPEG_HEADER);
		s3.delete.mockResolvedValue(undefined);
		s3.presignGet.mockResolvedValue("https://signed.example/get");
		s3.presignPut.mockResolvedValue({
			key: "users/user-a/photos/new.jpg",
			url: "https://signed.example/put",
		});
		s3.promote.mockImplementation(async (_userId: string, key: string) => key);
	});

	it("confirms an upload under the user's own key", async () => {
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id);

		const photo = await confirmUploadForUser(user.id, uploadInput);

		expect(photo.s3Key).toBe(uploadInput.key);
		expect(photo.takenOn).toBe("2026-01-01");
		expect(photo.angle).toBeNull();
		expect(photo.note).toBeNull();
		expect((await listPhotosForUser(user.id))[0].url).toBe(
			"https://signed.example/get",
		);
		expect(s3.presignGet).toHaveBeenCalledWith(
			user.id,
			uploadInput.key,
			"image/jpeg",
		);
	});

	it("stores and updates optional angle and note tags", async () => {
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id);

		const created = await confirmUploadForUser(user.id, {
			...uploadInput,
			angle: "FRONT",
			note: "Morning",
		});
		expect(created).toMatchObject({ angle: "FRONT", note: "Morning" });

		const updated = await updatePhotoDateForUser(user.id, {
			id: created.id,
			takenOn: "2026-01-02",
			angle: "SIDE",
			note: "Changed",
		});
		expect(updated).toMatchObject({
			takenOn: "2026-01-02",
			angle: "SIDE",
			note: "Changed",
		});
	});

	it("refuses an upload request at the photo count limit", async () => {
		const user = await createTestUser({ id: "user-a" });
		await prisma.photo.createMany({
			data: Array.from({ length: MAX_PHOTOS_PER_USER }, () => ({
				userId: user.id,
				s3Key: `users/user-a/photos/${crypto.randomUUID()}.jpg`,
				takenOn: new Date("2026-01-01T00:00:00.000Z"),
				contentType: "image/jpeg",
				sizeBytes: 1,
			})),
		});

		await expect(
			requestUploadForUser(user.id, {
				contentType: "image/jpeg",
				sizeBytes: 1000,
			}),
		).rejects.toThrow("Storage limit reached");
		expect(s3.presignPut).not.toHaveBeenCalled();
	});

	it("refuses an upload request at the byte limit", async () => {
		const user = await createTestUser({ id: "user-a" });
		await prisma.photo.create({
			data: {
				userId: user.id,
				s3Key: `users/user-a/photos/${crypto.randomUUID()}.jpg`,
				takenOn: new Date("2026-01-01T00:00:00.000Z"),
				contentType: "image/jpeg",
				sizeBytes: MAX_BYTES_PER_USER - 1,
			},
		});

		await expect(
			requestUploadForUser(user.id, {
				contentType: "image/jpeg",
				sizeBytes: 10,
			}),
		).rejects.toThrow("Storage limit reached");
		expect(s3.presignPut).not.toHaveBeenCalled();
	});

	it("serializes concurrent upload requests so only one wins at the limit", async () => {
		const user = await createTestUser({ id: "user-a" });
		await prisma.photo.createMany({
			data: Array.from({ length: MAX_PHOTOS_PER_USER - 1 }, () => ({
				userId: user.id,
				s3Key: `users/user-a/photos/${crypto.randomUUID()}.jpg`,
				takenOn: new Date("2026-01-01T00:00:00.000Z"),
				contentType: "image/jpeg",
				sizeBytes: 1,
			})),
		});

		const outcomes = await Promise.allSettled([
			requestUploadForUser(user.id, {
				contentType: "image/jpeg",
				sizeBytes: 1000,
			}),
			requestUploadForUser(user.id, {
				contentType: "image/jpeg",
				sizeBytes: 1000,
			}),
		]);

		expect(
			outcomes.filter((outcome) => outcome.status === "fulfilled"),
		).toHaveLength(1);
		expect(
			outcomes.find((outcome) => outcome.status === "rejected"),
		).toMatchObject({
			reason: { message: "Storage limit reached" },
		});
		expect(
			await prisma.pendingUpload.count({ where: { userId: user.id } }),
		).toBe(1);
	});

	it("rejects a forged key from another user", async () => {
		const userB = await createTestUser({ id: "user-b" });

		await expect(confirmUploadForUser(userB.id, uploadInput)).rejects.toThrow(
			"Not found",
		);
		expect(s3.head).not.toHaveBeenCalled();
	});

	it("rejects and removes an HTML file labelled as JPEG", async () => {
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id);
		s3.readHeader.mockResolvedValue(HTML_HEADER);

		await expect(confirmUploadForUser(user.id, uploadInput)).rejects.toThrow(
			"Invalid upload",
		);
		expect(s3.delete).toHaveBeenCalledWith(user.id, uploadInput.key);
		expect(await listPhotosForUser(user.id)).toHaveLength(0);
	});

	it("rejects a key whose extension does not match the content type", async () => {
		const user = await createTestUser({ id: "user-a" });
		const pngKey =
			"users/user-a/photos/22222222-2222-4222-8222-222222222222.png";
		await seedPending(user.id, pngKey);

		await expect(
			confirmUploadForUser(user.id, { ...uploadInput, key: pngKey }),
		).rejects.toThrow("Invalid upload");
		expect(s3.delete).toHaveBeenCalledWith(user.id, pngKey);
	});

	it("rejects an object without a content length", async () => {
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id);
		s3.head.mockResolvedValue({
			ContentType: "image/jpeg",
			ContentLength: undefined,
		});

		await expect(confirmUploadForUser(user.id, uploadInput)).rejects.toThrow(
			"Invalid upload",
		);
		expect(s3.delete).toHaveBeenCalledWith(user.id, uploadInput.key);
	});

	it("keeps photo lists isolated", async () => {
		const userA = await createTestUser({ id: "user-a" });
		const userB = await createTestUser({ id: "user-b" });
		await seedPending(userA.id);
		await confirmUploadForUser(userA.id, uploadInput);

		expect(await listPhotosForUser(userA.id)).toHaveLength(1);
		expect(await listPhotosForUser(userB.id)).toHaveLength(0);
	});

	it("does not let user B delete or update user A's photo", async () => {
		const userA = await createTestUser({ id: "user-a" });
		const userB = await createTestUser({ id: "user-b" });
		await seedPending(userA.id);
		const photo = await confirmUploadForUser(userA.id, uploadInput);

		await expect(removePhotoForUser(userB.id, photo.id)).rejects.toThrow(
			"Not found",
		);
		await expect(
			updatePhotoDateForUser(userB.id, {
				id: photo.id,
				takenOn: "2026-01-02",
			}),
		).rejects.toThrow("Not found");
		expect(s3.delete).not.toHaveBeenCalled();
		expect(await listPhotosForUser(userA.id)).toHaveLength(1);
	});

	it("gives the same error for a foreign photo and a missing photo", async () => {
		const userA = await createTestUser({ id: "user-a" });
		const userB = await createTestUser({ id: "user-b" });
		await seedPending(userA.id);
		const photo = await confirmUploadForUser(userA.id, uploadInput);

		const foreign = await rejectionMessage(
			removePhotoForUser(userB.id, photo.id),
		);
		const missing = await rejectionMessage(
			removePhotoForUser(userA.id, "missing-photo"),
		);

		expect(foreign).toBe("Not found");
		expect(missing).toBe(foreign);
	});

	it("deletes the object and row for the owner", async () => {
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id);
		const photo = await confirmUploadForUser(user.id, uploadInput);

		await removePhotoForUser(user.id, photo.id);

		expect(s3.delete).toHaveBeenCalledWith(user.id, uploadInput.key);
		expect(await listPhotosForUser(user.id)).toHaveLength(0);
	});

	it("rejects linking another user's weight entry and rolls back pending state", async () => {
		const userA = await createTestUser({ id: "user-a" });
		const userB = await createTestUser({ id: "user-b" });
		const entry = await createWeightEntry(userA.id, {
			date: "2026-01-01",
			weightKg: 70,
		});
		const key = "users/user-b/photos/33333333-3333-4333-8333-333333333333.jpg";
		await seedPending(userB.id, key);

		await expect(
			confirmUploadForUser(userB.id, {
				...uploadInput,
				key,
				weightEntryId: entry.id,
			}),
		).rejects.toThrow("Not found");
		// The photo insert and pending-delete share a transaction, so the failed
		// insert must leave the pending row intact for a later valid confirm.
		expect(
			await prisma.pendingUpload.count({ where: { userId: userB.id } }),
		).toBe(1);
		expect(await prisma.photo.count({ where: { userId: userB.id } })).toBe(0);
		// The promoted object is cleaned up outside the transaction.
		expect(s3.delete).toHaveBeenCalledWith(userB.id, key);
	});

	it("rejects confirmation without a pending upload", async () => {
		const user = await createTestUser({ id: "user-a" });

		await expect(confirmUploadForUser(user.id, uploadInput)).rejects.toThrow(
			"Not found",
		);
	});

	it("promotes the validated object away from the upload key", async () => {
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id);

		await confirmUploadForUser(user.id, uploadInput);

		expect(s3.promote).toHaveBeenCalledWith(
			user.id,
			uploadInput.key,
			"image/jpeg",
		);
		expect(await prisma.pendingUpload.count()).toBe(0);
	});

	it("re-links a photo when an undone entry is restored", async () => {
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id);
		const entry = await createWeightForUser(user.id, {
			date: "2026-01-01",
			weightKg: 70,
		});
		const photo = await confirmUploadForUser(user.id, {
			...uploadInput,
			weightEntryId: entry.id,
		});
		expect(photo.weightEntryId).toBe(entry.id);

		await removeWeightForUser(user.id, entry.id);
		expect(
			(await findPhotoForUser(user.id, photo.id))?.weightEntryId,
		).toBeNull();

		const restored = await createWeightForUser(user.id, {
			date: "2026-01-01",
			weightKg: 70,
		});
		expect(
			await relinkPhotosForUser(user.id, {
				photoIds: [photo.id],
				weightEntryId: restored.id,
			}),
		).toEqual({ linked: 1 });
		expect((await findPhotoForUser(user.id, photo.id))?.weightEntryId).toBe(
			restored.id,
		);
	});

	it("does not re-link another user's photos or entries", async () => {
		const userA = await createTestUser({ id: "user-a" });
		const userB = await createTestUser({ id: "user-b" });
		await seedPending(userA.id);
		const entryA = await createWeightEntry(userA.id, {
			date: "2026-01-01",
			weightKg: 70,
		});
		const photoA = await confirmUploadForUser(userA.id, {
			...uploadInput,
			weightEntryId: entryA.id,
		});
		const entryB = await createWeightEntry(userB.id, {
			date: "2026-01-01",
			weightKg: 80,
		});

		await expect(
			relinkPhotosForUser(userB.id, {
				photoIds: [photoA.id],
				weightEntryId: entryB.id,
			}),
		).rejects.toThrow("Not found");
		expect((await findPhotoForUser(userA.id, photoA.id))?.weightEntryId).toBe(
			entryA.id,
		);

		await expect(
			relinkPhotosForUser(userB.id, {
				photoIds: [photoA.id],
				weightEntryId: entryA.id,
			}),
		).rejects.toThrow("Not found");
	});

	it("rolls back re-linking when any requested photo is not owned", async () => {
		const userA = await createTestUser({ id: "user-a" });
		const userB = await createTestUser({ id: "user-b" });
		await seedPending(
			userA.id,
			"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
		);
		const photoA = await confirmUploadForUser(userA.id, {
			...uploadInput,
			key: "users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
		});
		const foreignPhotoKey =
			"users/user-b/photos/33333333-3333-4333-8333-333333333333.jpg";
		await seedPending(userB.id, foreignPhotoKey);
		const photoB = await confirmUploadForUser(userB.id, {
			...uploadInput,
			key: foreignPhotoKey,
		});
		const entryA = await createWeightEntry(userA.id, {
			date: "2026-01-01",
			weightKg: 70,
		});

		await expect(
			relinkPhotosForUser(userA.id, {
				photoIds: [photoA.id, photoB.id],
				weightEntryId: entryA.id,
			}),
		).rejects.toThrow("Not found");
		expect((await findPhotoForUser(userA.id, photoA.id))?.weightEntryId).toBe(
			null,
		);
		expect((await findPhotoForUser(userB.id, photoB.id))?.weightEntryId).toBe(
			null,
		);
	});

	it("counts open pending uploads against the quota", async () => {
		const user = await createTestUser({ id: "user-a" });
		for (let index = 0; index < 5; index += 1) {
			await seedPending(
				user.id,
				`users/user-a/photos/5555555${index}-5555-4555-8555-555555555555.jpg`,
			);
		}

		await expect(
			requestUploadForUser(user.id, {
				contentType: "image/jpeg",
				sizeBytes: 1000,
			}),
		).rejects.toThrow("Too many uploads in progress");
		expect(s3.presignPut).not.toHaveBeenCalled();
	});
});
