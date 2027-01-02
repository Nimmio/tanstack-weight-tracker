import { describe, expect, it, vi } from "vitest";

vi.mock("#/env", () => ({
	env: {
		S3_ENDPOINT: "http://localhost:3900",
		S3_REGION: "garage",
		S3_BUCKET: "weight-tracker-photos",
		S3_ACCESS_KEY: "test-access-key",
		S3_SECRET_KEY: "test-secret-key",
		S3_FORCE_PATH_STYLE: true,
	},
}));

import {
	confirmUploadSchema,
	requestUploadSchema,
	updatePhotoDateSchema,
} from "./schemas";

const base = {
	id: "photo-1",
	takenOn: "2026-01-01",
};

describe("photo schemas", () => {
	it("accepts optional angle and note values", () => {
		expect(
			updatePhotoDateSchema.safeParse({
				...base,
				angle: "FRONT",
				note: "Morning",
			}).success,
		).toBe(true);
		expect(
			updatePhotoDateSchema.safeParse({
				...base,
				angle: null,
				note: null,
			}).success,
		).toBe(true);
		expect(
			updatePhotoDateSchema.safeParse({ ...base, angle: "SIDE" }).success,
		).toBe(true);
		expect(updatePhotoDateSchema.safeParse(base).success).toBe(true);
	});

	it("rejects unknown angles and overlong notes", () => {
		expect(
			updatePhotoDateSchema.safeParse({ ...base, angle: "TOP" }).success,
		).toBe(false);
		expect(
			updatePhotoDateSchema.safeParse({
				...base,
				note: "a".repeat(201),
			}).success,
		).toBe(false);
	});

	it("allows tags on upload confirmation", () => {
		expect(
			confirmUploadSchema.safeParse({
				key: "users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
				takenOn: "2026-01-01",
				contentType: "image/jpeg",
				sizeBytes: 1000,
				angle: "BACK",
				note: "Evening",
			}).success,
		).toBe(true);
	});

	it("accepts an optional key to reuse, only in the server's own shape", () => {
		const request = { contentType: "image/jpeg", sizeBytes: 1000 };
		const reuseKey =
			"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg";

		expect(requestUploadSchema.safeParse(request).success).toBe(true);
		expect(
			requestUploadSchema.safeParse({ ...request, reuseKey }).data,
		).toEqual({ ...request, reuseKey });
		for (const bad of ["", "photo.jpg", `${reuseKey}/../x.jpg`]) {
			expect(
				requestUploadSchema.safeParse({ ...request, reuseKey: bad }).success,
			).toBe(false);
		}
	});
});
