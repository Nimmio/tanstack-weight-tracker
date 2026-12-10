import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	assertUploadablePhoto,
	buildPhotoKey,
	deleteAllUserObjects,
	deleteObject,
	isUserPhotoKey,
	presignGet,
	presignPut,
	promotePhotoObject,
} from "./s3";

const mocks = vi.hoisted(() => ({
	getSignedUrl: vi.fn(),
	send: vi.fn(),
}));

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

vi.mock("@aws-sdk/s3-request-presigner", () => ({
	getSignedUrl: mocks.getSignedUrl,
}));

vi.mock("@aws-sdk/client-s3", () => ({
	S3Client: class {
		send = mocks.send;
	},
	PutObjectCommand: class {
		input: unknown;
		constructor(input: unknown) {
			this.input = input;
		}
	},
	CopyObjectCommand: class {
		input: unknown;
		constructor(input: unknown) {
			this.input = input;
		}
	},
	GetObjectCommand: class {
		input: unknown;
		constructor(input: unknown) {
			this.input = input;
		}
	},
	DeleteObjectCommand: class {
		input: unknown;
		constructor(input: unknown) {
			this.input = input;
		}
	},
	DeleteObjectsCommand: class {
		input: unknown;
		constructor(input: unknown) {
			this.input = input;
		}
	},
	ListObjectsV2Command: class {
		input: unknown;
		constructor(input: unknown) {
			this.input = input;
		}
	},
	HeadObjectCommand: class {
		input: unknown;
		constructor(input: unknown) {
			this.input = input;
		}
	},
}));

describe("s3 keys", () => {
	it("builds keys under the user's prefix", () => {
		const key = buildPhotoKey("user-a", "image/jpeg");
		expect(key).toMatch(/^users\/user-a\/photos\/[a-f0-9-]+\.jpg$/);
		expect(isUserPhotoKey("user-a", key)).toBe(true);
		expect(isUserPhotoKey("user-b", key)).toBe(false);
	});

	it("rejects path traversal, nested paths, and foreign prefixes", () => {
		expect(
			isUserPhotoKey(
				"user-a",
				"users/user-a/photos/../user-b/11111111-1111-4111-8111-111111111111.jpg",
			),
		).toBe(false);
		expect(
			isUserPhotoKey(
				"user-a",
				"users/user-a/photos/sub/11111111-1111-4111-8111-111111111111.jpg",
			),
		).toBe(false);
		expect(
			isUserPhotoKey(
				"user-b",
				"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
			),
		).toBe(false);
	});

	it("rejects keys that are not an exact UUID with a known extension", () => {
		expect(isUserPhotoKey("user-a", "users/user-a/photos/not-a-uuid.jpg")).toBe(
			false,
		);
		expect(
			isUserPhotoKey(
				"user-a",
				"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg\n",
			),
		).toBe(false);
		expect(
			isUserPhotoKey(
				"user-a",
				"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg ",
			),
		).toBe(false);
		expect(
			isUserPhotoKey(
				"user-a",
				"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpeg",
			),
		).toBe(false);
	});

	it("validates content type and size", () => {
		expect(assertUploadablePhoto("image/png", 1000)).toBe("image/png");
		expect(() => assertUploadablePhoto("image/gif", 1000)).toThrow(
			"Unsupported image type",
		);
		expect(() => assertUploadablePhoto("image/png", 11 * 1024 * 1024)).toThrow(
			"10 MB",
		);
	});
});

describe("presigning", () => {
	beforeEach(() => {
		mocks.getSignedUrl.mockClear();
		mocks.send.mockClear();
		mocks.getSignedUrl.mockResolvedValue("https://signed.example/object");
	});

	it("presigns a PUT only under the user's prefix", async () => {
		const result = await presignPut("user-a", {
			contentType: "image/webp",
			sizeBytes: 1000,
		});

		expect(result.url).toBe("https://signed.example/object");
		expect(result.key.startsWith("users/user-a/photos/")).toBe(true);
		const command = mocks.getSignedUrl.mock.calls[0][1];
		expect(command.input).toMatchObject({
			Bucket: "weight-tracker-photos",
			Key: result.key,
			ContentType: "image/webp",
			ContentLength: 1000,
		});
	});

	it("refuses to sign a GET for another user's key", async () => {
		await expect(
			presignGet("user-b", "users/user-a/photos/x.jpg", "image/jpeg"),
		).rejects.toThrow("Not found");
	});

	it("forces a safe response type and cache policy on downloads", async () => {
		const key = "users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg";

		await presignGet("user-a", key, "image/jpeg");

		const command = mocks.getSignedUrl.mock.calls[0][1];
		expect(command.input).toMatchObject({
			Bucket: "weight-tracker-photos",
			Key: key,
			ResponseContentType: "image/jpeg",
			ResponseContentDisposition: "inline",
			ResponseCacheControl: "private, max-age=300",
		});
	});

	it("falls back to a non-rendering content type", async () => {
		const key = "users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg";

		await presignGet("user-a", key, "text/html");

		const command = mocks.getSignedUrl.mock.calls[0][1];
		expect(command.input.ResponseContentType).toBe("application/octet-stream");
	});

	it("copies a validated upload to a new key and deletes the original", async () => {
		mocks.send.mockResolvedValue({});

		const source =
			"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg";
		const destination = await promotePhotoObject(
			"user-a",
			source,
			"image/jpeg",
		);

		expect(destination).toMatch(/^users\/user-a\/photos\/[a-f0-9-]+\.jpg$/);
		expect(destination).not.toBe(source);
		expect(mocks.send.mock.calls[0][0].input).toMatchObject({
			CopySource: `weight-tracker-photos/${source}`,
			Key: destination,
			ContentType: "image/jpeg",
		});
		expect(mocks.send.mock.calls[1][0].input).toMatchObject({ Key: source });
	});

	it("refuses to promote another user's key", async () => {
		await expect(
			promotePhotoObject(
				"user-b",
				"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
				"image/jpeg",
			),
		).rejects.toThrow("Not found");
		expect(mocks.send).not.toHaveBeenCalled();
	});

	it("refuses to delete another user's key", async () => {
		await expect(
			deleteObject("user-b", "users/user-a/photos/x.jpg"),
		).rejects.toThrow("Not found");
		expect(mocks.send).not.toHaveBeenCalled();
	});

	it("deletes every object under the user's prefix", async () => {
		mocks.send
			.mockResolvedValueOnce({
				Contents: [
					{ Key: "users/user-a/photos/one.jpg" },
					{ Key: "users/user-a/photos/two.jpg" },
				],
				IsTruncated: false,
			})
			.mockResolvedValueOnce({});

		await deleteAllUserObjects("user-a");

		expect(mocks.send.mock.calls[0][0].input).toMatchObject({
			Bucket: "weight-tracker-photos",
			Prefix: "users/user-a/",
		});
		expect(mocks.send.mock.calls[1][0].input).toMatchObject({
			Delete: {
				Objects: [
					{ Key: "users/user-a/photos/one.jpg" },
					{ Key: "users/user-a/photos/two.jpg" },
				],
			},
		});
	});
});
