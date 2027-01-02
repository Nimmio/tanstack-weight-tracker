import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "#/db";
import { createWeightEntry } from "#/features/weights/server/weights.repo";
import {
	createWeightForUser,
	removeWeightForUser,
} from "#/features/weights/server/weights.service";
import { MAX_BYTES_PER_USER, MAX_PHOTOS_PER_USER } from "#/lib/s3";
import { createTestUser, resetDatabase } from "#/test/db";
import { reservePendingUpload } from "./pending-uploads.repo";
import {
	confirmUploadForUser,
	findPhotoForUser,
	listPhotosPageForUser,
	MAX_PENDING_UPLOADS,
	relinkPhotosForUser,
	removePhotoForUser,
	requestUploadForUser,
	updatePhotoDateForUser,
} from "./photos.service";

const s3 = vi.hoisted(() => ({
	head: vi.fn(),
	delete: vi.fn(),
	getBytes: vi.fn(),
	put: vi.fn(),
	presignGet: vi.fn(),
	presignPut: vi.fn(),
	promote: vi.fn(),
	readHeader: vi.fn(),
}));

const PHOTO_KEY =
	"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg";

vi.mock("#/lib/s3", async () => ({
	// Key and limit helpers are pure, so the real ones are used.
	...(await vi.importActual<typeof import("#/lib/s3-keys")>("#/lib/s3-keys")),
	headPhotoObject: s3.head,
	readPhotoHeader: s3.readHeader,
	getPhotoObjectBytes: s3.getBytes,
	putObject: s3.put,
	deleteObject: s3.delete,
	presignGet: s3.presignGet,
	presignPut: s3.presignPut,
	promotePhotoObject: s3.promote,
}));

const THUMB_KEY =
	"users/user-a/photos/11111111-1111-4111-8111-111111111111.thumb.webp";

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

/**
 * Lists the first page of a user's photos.
 *
 * @param userId - Owner of the photos.
 * @returns Photos with URLs, newest first.
 */
async function listAll(userId: string) {
	return (await listPhotosPageForUser(userId, {})).items;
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
		s3.getBytes.mockResolvedValue(
			await sharp({
				create: { width: 60, height: 80, channels: 3, background: "red" },
			})
				.jpeg()
				.toBuffer(),
		);
		s3.put.mockResolvedValue(undefined);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("stores a thumbnail for a confirmed upload and presigns it", async () => {
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id);
		s3.presignGet.mockImplementation(
			async (_userId: string, key: string, type: string) => `${key}#${type}`,
		);

		const photo = await confirmUploadForUser(user.id, {
			...uploadInput,
			// A forged key from the client must be ignored.
			thumbKey: "users/user-b/photos/stolen.thumb.webp",
		} as typeof uploadInput);

		expect(s3.put).toHaveBeenCalledWith(
			user.id,
			THUMB_KEY,
			expect.any(Uint8Array),
			"image/webp",
			expect.anything(),
		);
		expect(photo).not.toHaveProperty("thumbKey");
		const [listed] = await listAll(user.id);
		expect(listed).toMatchObject({
			url: `${PHOTO_KEY}#image/jpeg`,
			thumbUrl: `${THUMB_KEY}#image/webp`,
		});
		expect(listed).not.toHaveProperty("thumbKey");
	});

	it("keeps the upload and logs when the thumbnail cannot be stored", async () => {
		const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id);
		s3.put.mockRejectedValue(new Error("S3 down"));

		await confirmUploadForUser(user.id, uploadInput);

		const row = await prisma.photo.findFirstOrThrow();
		expect(row.thumbKey).toBeNull();
		expect(errorLog).toHaveBeenCalledWith(
			expect.stringContaining("Failed to create thumbnail"),
		);
		expect((await listAll(user.id))[0].thumbUrl).toBeNull();
	});

	it("keeps an upload that cannot be decoded, without a thumbnail", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id);
		s3.getBytes.mockResolvedValue(JPEG_HEADER);

		await confirmUploadForUser(user.id, uploadInput);

		expect((await prisma.photo.findFirstOrThrow()).thumbKey).toBeNull();
		expect(s3.put).not.toHaveBeenCalled();
	});

	it("removes the thumbnail again when the photo is deleted meanwhile", async () => {
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id);
		s3.put.mockImplementation(async () => {
			await prisma.photo.deleteMany();
		});

		await confirmUploadForUser(user.id, uploadInput);

		expect(s3.delete).toHaveBeenCalledWith(user.id, THUMB_KEY);
	});

	it("rejects a thumbnail key as an upload key", async () => {
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id, THUMB_KEY);

		await expect(
			confirmUploadForUser(user.id, { ...uploadInput, key: THUMB_KEY }),
		).rejects.toThrow("Not found");
		expect(s3.head).not.toHaveBeenCalled();
	});

	it("confirms an upload under the user's own key", async () => {
		const user = await createTestUser({ id: "user-a" });
		await seedPending(user.id);

		const photo = await confirmUploadForUser(user.id, uploadInput);

		expect(photo.s3Key).toBe(uploadInput.key);
		expect(photo.takenOn).toBe("2026-01-01");
		expect(photo.angle).toBeNull();
		expect(photo.note).toBeNull();
		expect((await listAll(user.id))[0].url).toBe("https://signed.example/get");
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

	it("keeps the upload time of a restored photo and never adds it twice", async () => {
		const user = await createTestUser({ id: "user-a" });
		const createdAt = "2025-03-04T05:06:07.089Z";
		const keys = ["2", "3"].map(
			(digit) =>
				`users/user-a/photos/${digit.repeat(8)}-1111-4111-8111-111111111111.jpg`,
		);
		for (const key of keys) await seedPending(user.id, key);

		// Two restores of the same backup running side by side.
		const photos = await Promise.all(
			keys.map((key) =>
				confirmUploadForUser(user.id, { ...uploadInput, key, createdAt }),
			),
		);

		expect(photos[0].id).toBe(photos[1].id);
		const stored = await prisma.photo.findMany({ where: { userId: user.id } });
		expect(stored).toHaveLength(1);
		expect(stored[0].createdAt.toISOString()).toBe(createdAt);
		expect(await prisma.pendingUpload.count()).toBe(0);
		const unused = keys.find((key) => key !== stored[0].s3Key);
		expect(s3.delete).toHaveBeenCalledWith(user.id, unused);
		expect(s3.delete).not.toHaveBeenCalledWith(user.id, stored[0].s3Key);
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
		expect(await listAll(user.id)).toHaveLength(0);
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

		expect(await listAll(userA.id)).toHaveLength(1);
		expect(await listAll(userB.id)).toHaveLength(0);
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
		expect(await listAll(userA.id)).toHaveLength(1);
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
		expect(s3.delete).toHaveBeenCalledWith(user.id, THUMB_KEY);
		expect(await listAll(user.id)).toHaveLength(0);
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
		// No thumbnail is written before the row is committed.
		expect(s3.put).not.toHaveBeenCalled();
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

	describe("reusing an open upload", () => {
		const jpeg = { contentType: "image/jpeg" as const, sizeBytes: 1000 };

		beforeEach(() => {
			s3.presignPut.mockImplementation(
				async (_userId: string, _input: unknown, key: string) => ({
					key,
					url: `https://signed.example/${key}`,
				}),
			);
		});

		/** Fills every open upload slot of a user and returns the first key. */
		async function fillSlots(userId: string): Promise<string> {
			const { key } = await requestUploadForUser(userId, jpeg);
			for (let index = 1; index < MAX_PENDING_UPLOADS; index += 1) {
				await requestUploadForUser(userId, jpeg);
			}
			return key;
		}

		it("signs exactly the key it reserved", async () => {
			const user = await createTestUser({ id: "user-a" });

			const upload = await requestUploadForUser(user.id, jpeg);

			expect(s3.presignPut).toHaveBeenCalledWith(user.id, jpeg, upload.key);
			expect(await prisma.pendingUpload.findFirstOrThrow()).toMatchObject({
				userId: user.id,
				s3Key: upload.key,
				sizeBytes: 1000,
			});
		});

		it("keeps one row for many failed attempts", async () => {
			const user = await createTestUser({ id: "user-a" });
			const first = await requestUploadForUser(user.id, jpeg);
			await prisma.pendingUpload.updateMany({
				data: { expiresAt: new Date(Date.now() + 1000) },
			});

			for (let attempt = 1; attempt <= 6; attempt += 1) {
				const next = await requestUploadForUser(user.id, {
					...jpeg,
					sizeBytes: 1000 + attempt,
					reuseKey: first.key,
				});
				expect(next.key).toBe(first.key);
			}

			const rows = await prisma.pendingUpload.findMany();
			expect(rows).toHaveLength(1);
			expect(rows[0].sizeBytes).toBe(1006);
			expect(rows[0].expiresAt.getTime()).toBeGreaterThan(Date.now() + 60_000);
		});

		it("allows reuse when every slot is taken, but no new upload", async () => {
			const user = await createTestUser({ id: "user-a" });
			const key = await fillSlots(user.id);

			await expect(requestUploadForUser(user.id, jpeg)).rejects.toThrow(
				"Too many uploads in progress",
			);
			expect(
				(await requestUploadForUser(user.id, { ...jpeg, reuseKey: key })).key,
			).toBe(key);
			expect(await prisma.pendingUpload.count()).toBe(MAX_PENDING_UPLOADS);
		});

		it("counts the new size against the storage limit", async () => {
			const user = await createTestUser({ id: "user-a" });
			await prisma.photo.create({
				data: {
					userId: user.id,
					s3Key: `users/user-a/photos/${crypto.randomUUID()}.jpg`,
					takenOn: new Date("2026-01-01T00:00:00.000Z"),
					contentType: "image/jpeg",
					sizeBytes: MAX_BYTES_PER_USER - 1500,
				},
			});
			const { key } = await requestUploadForUser(user.id, jpeg);
			const before = await prisma.pendingUpload.findFirstOrThrow();

			await expect(
				requestUploadForUser(user.id, {
					...jpeg,
					sizeBytes: 1501,
					reuseKey: key,
				}),
			).rejects.toMatchObject({ code: "CONFLICT" });
			expect(await prisma.pendingUpload.findFirstOrThrow()).toEqual(before);

			// The old size of the same row must not count twice.
			await requestUploadForUser(user.id, {
				...jpeg,
				sizeBytes: 1500,
				reuseKey: key,
			});
		});

		it("gives a new key for a foreign, expired, unknown, or other-type key", async () => {
			const userA = await createTestUser({ id: "user-a" });
			const userB = await createTestUser({ id: "user-b" });
			const foreign = await requestUploadForUser(userB.id, jpeg);
			const foreignRow = await prisma.pendingUpload.findFirstOrThrow();
			const png = await requestUploadForUser(userA.id, {
				contentType: "image/png",
				sizeBytes: 1000,
			});
			const expired = `users/user-a/photos/${crypto.randomUUID()}.jpg`;
			await seedPending(userA.id, expired);
			await prisma.pendingUpload.update({
				where: { s3Key: expired },
				data: { expiresAt: new Date(Date.now() - 1000) },
			});
			const unknown = `users/user-a/photos/${crypto.randomUUID()}.jpg`;

			for (const reuseKey of [foreign.key, png.key, expired, unknown]) {
				const upload = await requestUploadForUser(userA.id, {
					...jpeg,
					sizeBytes: 2000,
					reuseKey,
				});
				expect(upload.key).not.toBe(reuseKey);
				expect(upload.key).toMatch(/^users\/user-a\/photos\/.+\.jpg$/);
			}
			expect(
				await prisma.pendingUpload.findUnique({
					where: { s3Key: foreign.key },
				}),
			).toEqual(foreignRow);
		});

		it("does not revive an expired row that was not cleaned up yet", async () => {
			const user = await createTestUser({ id: "user-a" });
			await seedPending(user.id);
			await prisma.pendingUpload.updateMany({
				data: { expiresAt: new Date(Date.now() - 1000) },
			});
			const s3Key = `users/user-a/photos/${crypto.randomUUID()}.jpg`;

			// Called directly: the service removes expired rows beforehand.
			expect(
				await reservePendingUpload(
					user.id,
					{
						...jpeg,
						s3Key,
						expiresAt: new Date(Date.now() + 60_000),
						reuseKey: PHOTO_KEY,
					},
					{ maxPhotos: 200, maxBytes: MAX_BYTES_PER_USER, maxPending: 5 },
				),
			).toBe(s3Key);
		});

		it("keeps one row when the same key is reused at the same time", async () => {
			const user = await createTestUser({ id: "user-a" });
			const { key } = await requestUploadForUser(user.id, jpeg);

			const uploads = await Promise.all(
				[2000, 3000].map((sizeBytes) =>
					requestUploadForUser(user.id, { ...jpeg, sizeBytes, reuseKey: key }),
				),
			);

			expect(uploads.map((upload) => upload.key)).toEqual([key, key]);
			expect(await prisma.pendingUpload.count()).toBe(1);
		});

		it("rejects an unsupported type before it takes a slot", async () => {
			const user = await createTestUser({ id: "user-a" });

			await expect(
				requestUploadForUser(user.id, {
					contentType: "image/gif" as "image/png",
					sizeBytes: 1000,
				}),
			).rejects.toThrow("Unsupported image type");
			expect(await prisma.pendingUpload.count()).toBe(0);
		});
	});

	describe("checking the copy of a confirmed upload", () => {
		const COPY_KEY =
			"users/user-a/photos/99999999-9999-4999-8999-999999999999.jpg";

		beforeEach(() => {
			s3.promote.mockResolvedValue(COPY_KEY);
		});

		it("rejects and removes a file that was swapped before the copy", async () => {
			const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
			const user = await createTestUser({ id: "user-a" });
			await seedPending(user.id);
			s3.head.mockImplementation(async (_userId: string, key: string) => ({
				ContentType: "image/jpeg",
				ContentLength: key === COPY_KEY ? 9_000_000 : 1000,
			}));

			await expect(
				confirmUploadForUser(user.id, uploadInput),
			).rejects.toMatchObject({ code: "INVALID" });

			expect(s3.delete).toHaveBeenCalledWith(user.id, COPY_KEY);
			expect(await prisma.pendingUpload.count()).toBe(0);
			expect(await prisma.photo.count()).toBe(0);
			expect(errorLog).toHaveBeenCalledWith(
				expect.stringContaining("changed during confirmation"),
			);
		});

		it("rejects a photo whose slot was renewed with another size meanwhile", async () => {
			const user = await createTestUser({ id: "user-a" });
			await seedPending(user.id);
			s3.promote.mockImplementation(async () => {
				await requestUploadForUser(user.id, {
					contentType: "image/jpeg",
					sizeBytes: 1,
					reuseKey: PHOTO_KEY,
				});
				return COPY_KEY;
			});

			await expect(confirmUploadForUser(user.id, uploadInput)).rejects.toThrow(
				"Not found",
			);

			expect(await prisma.photo.count()).toBe(0);
			expect(s3.delete).toHaveBeenCalledWith(user.id, COPY_KEY);
		});

		it("removes the copy when its size cannot be read", async () => {
			const user = await createTestUser({ id: "user-a" });
			await seedPending(user.id);
			s3.head.mockImplementation(async (_userId: string, key: string) => {
				if (key === COPY_KEY) throw new Error("S3 down");
				return { ContentType: "image/jpeg", ContentLength: 1000 };
			});

			await expect(confirmUploadForUser(user.id, uploadInput)).rejects.toThrow(
				"S3 down",
			);

			expect(s3.delete).toHaveBeenCalledWith(user.id, COPY_KEY);
			expect(await prisma.photo.count()).toBe(0);
		});
	});
});
