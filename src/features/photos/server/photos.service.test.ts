import { beforeEach, describe, expect, it, vi } from "vitest";
import { createWeightEntry } from "#/features/weights/server/weights.repo";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	confirmUploadForUser,
	listPhotosForUser,
	removePhotoForUser,
	updatePhotoDateForUser,
} from "./photos.service";

const s3 = vi.hoisted(() => ({
	head: vi.fn(),
	delete: vi.fn(),
	presignGet: vi.fn(),
	presignPut: vi.fn(),
}));

vi.mock("#/lib/s3", () => ({
	MAX_PHOTO_BYTES: 10 * 1024 * 1024,
	isUserPhotoKey: (userId: string, key: string) =>
		key.startsWith(`users/${userId}/photos/`) && !key.includes(".."),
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
	headPhotoObject: s3.head,
	deleteObject: s3.delete,
	presignGet: s3.presignGet,
	presignPut: s3.presignPut,
}));

const uploadInput = {
	key: "users/user-a/photos/photo-1.jpg",
	takenOn: "2026-01-01",
	contentType: "image/jpeg" as const,
	sizeBytes: 1000,
};

describe("photo server logic", () => {
	beforeEach(async () => {
		await resetDatabase();
		s3.head.mockResolvedValue({
			ContentType: "image/jpeg",
			ContentLength: 1000,
		});
		s3.delete.mockResolvedValue(undefined);
		s3.presignGet.mockResolvedValue("https://signed.example/get");
		s3.presignPut.mockResolvedValue({
			key: "users/user-a/photos/new.jpg",
			url: "https://signed.example/put",
		});
	});

	it("confirms an upload under the user's own key", async () => {
		const user = await createTestUser({ id: "user-a" });

		const photo = await confirmUploadForUser(user.id, uploadInput);

		expect(photo.s3Key).toBe(uploadInput.key);
		expect(photo.takenOn).toBe("2026-01-01");
		expect((await listPhotosForUser(user.id))[0].url).toBe(
			"https://signed.example/get",
		);
	});

	it("rejects a forged key from another user", async () => {
		const userB = await createTestUser({ id: "user-b" });

		await expect(confirmUploadForUser(userB.id, uploadInput)).rejects.toThrow(
			"does not belong",
		);
		expect(s3.head).not.toHaveBeenCalled();
	});

	it("keeps photo lists isolated", async () => {
		const userA = await createTestUser({ id: "user-a" });
		const userB = await createTestUser({ id: "user-b" });
		await confirmUploadForUser(userA.id, uploadInput);

		expect(await listPhotosForUser(userA.id)).toHaveLength(1);
		expect(await listPhotosForUser(userB.id)).toHaveLength(0);
	});

	it("does not let user B delete or update user A's photo", async () => {
		const userA = await createTestUser({ id: "user-a" });
		const userB = await createTestUser({ id: "user-b" });
		const photo = await confirmUploadForUser(userA.id, uploadInput);

		await expect(removePhotoForUser(userB.id, photo.id)).rejects.toThrow(
			"Photo not found",
		);
		await expect(
			updatePhotoDateForUser(userB.id, {
				id: photo.id,
				takenOn: "2026-01-02",
			}),
		).rejects.toThrow("Photo not found");
		expect(s3.delete).not.toHaveBeenCalled();
		expect(await listPhotosForUser(userA.id)).toHaveLength(1);
	});

	it("deletes the object and row for the owner", async () => {
		const user = await createTestUser({ id: "user-a" });
		const photo = await confirmUploadForUser(user.id, uploadInput);

		await removePhotoForUser(user.id, photo.id);

		expect(s3.delete).toHaveBeenCalledWith(user.id, uploadInput.key);
		expect(await listPhotosForUser(user.id)).toHaveLength(0);
	});

	it("rejects linking another user's weight entry", async () => {
		const userA = await createTestUser({ id: "user-a" });
		const userB = await createTestUser({ id: "user-b" });
		const entry = await createWeightEntry(userA.id, {
			date: "2026-01-01",
			weightKg: 70,
		});

		await expect(
			confirmUploadForUser(userB.id, {
				...uploadInput,
				key: "users/user-b/photos/photo-2.jpg",
				weightEntryId: entry.id,
			}),
		).rejects.toThrow("Weight entry not found");
	});
});
