import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	assertUploadablePhoto,
	buildPhotoKey,
	buildPhotoThumbKey,
	deleteAllUserObjects,
	deleteObject,
	getPhotoObjectBytes,
	isUserPhotoKey,
	isUserPhotoOriginalKey,
	isUserThumbKey,
	presignGet,
	presignPut,
	promotePhotoObject,
	putObject,
	userObjectPrefix,
} from "./s3";

const PUBLIC_ENDPOINT = "https://s3.example.test";
const INTERNAL_ENDPOINT = "http://garage.garage.svc:3900";

const mocks = vi.hoisted(() => ({
	getSignedUrl: vi.fn(),
	send: vi.fn(),
	clients: [] as Array<{
		config: {
			endpoint?: string;
			requestChecksumCalculation?: string;
			responseChecksumValidation?: string;
		};
	}>,
	sendClients: [] as Array<{ config: { endpoint?: string } }>,
	env: {
		S3_ENDPOINT: "https://s3.example.test",
		S3_INTERNAL_ENDPOINT: "http://garage.garage.svc:3900" as string | undefined,
		S3_REGION: "garage",
		S3_BUCKET: "weight-tracker-photos",
		S3_ACCESS_KEY: "test-access-key",
		S3_SECRET_KEY: "test-secret-key",
		S3_FORCE_PATH_STYLE: true,
	},
}));

vi.mock("#/env", () => ({
	env: mocks.env,
}));

vi.mock("@aws-sdk/s3-request-presigner", () => ({
	getSignedUrl: mocks.getSignedUrl,
}));

vi.mock("@aws-sdk/client-s3", () => ({
	S3Client: class {
		config: {
			endpoint?: string;
			requestChecksumCalculation?: string;
			responseChecksumValidation?: string;
		};
		constructor(config: {
			endpoint?: string;
			requestChecksumCalculation?: string;
			responseChecksumValidation?: string;
		}) {
			this.config = config;
			mocks.clients.push(this);
		}
		send(command: unknown) {
			mocks.sendClients.push(this);
			return mocks.send(command);
		}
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

	it("derives thumbnail keys and tells them apart from originals", () => {
		const original = buildPhotoKey("user-a", "image/webp");
		const thumb = buildPhotoThumbKey("user-a", original);

		expect(thumb).toBe(original.replace(/\.webp$/, ".thumb.webp"));
		expect(isUserPhotoKey("user-a", thumb)).toBe(true);
		expect(isUserThumbKey("user-a", thumb)).toBe(true);
		expect(isUserThumbKey("user-b", thumb)).toBe(false);
		expect(isUserThumbKey("user-a", original)).toBe(false);
		expect(isUserPhotoOriginalKey("user-a", original)).toBe(true);
		expect(isUserPhotoOriginalKey("user-a", thumb)).toBe(false);
		expect(
			isUserPhotoKey("user-a", thumb.replace(".thumb.webp", ".thumbXwebp")),
		).toBe(false);
		expect(() => buildPhotoThumbKey("user-b", original)).toThrow("Not found");
		expect(() => buildPhotoThumbKey("user-a", thumb)).toThrow("Not found");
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
		mocks.sendClients.length = 0;
		mocks.getSignedUrl.mockResolvedValue("https://signed.example/object");
	});

	it("uses separate browser-facing and internal S3 clients", () => {
		expect(mocks.clients).toHaveLength(2);
		expect(mocks.clients[0].config.endpoint).toBe(PUBLIC_ENDPOINT);
		expect(mocks.clients[1].config.endpoint).toBe(INTERNAL_ENDPOINT);
	});

	it("disables default request and response checksums on both clients", () => {
		for (const client of mocks.clients) {
			expect(client.config).toMatchObject({
				requestChecksumCalculation: "WHEN_REQUIRED",
				responseChecksumValidation: "WHEN_REQUIRED",
			});
		}
	});

	it("signs presigned URLs with the browser-facing endpoint", async () => {
		await presignPut("user-a", {
			contentType: "image/jpeg",
			sizeBytes: 1000,
		});
		await presignGet(
			"user-a",
			"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
			"image/jpeg",
		);

		for (const call of mocks.getSignedUrl.mock.calls) {
			expect(
				(call[0] as { config: { endpoint?: string } }).config.endpoint,
			).toBe(PUBLIC_ENDPOINT);
		}
	});

	it("sends server-side commands to the internal endpoint", async () => {
		mocks.send.mockResolvedValue({});
		await deleteObject(
			"user-a",
			"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
		);

		expect(mocks.sendClients).toHaveLength(1);
		expect(mocks.sendClients[0].config.endpoint).toBe(INTERNAL_ENDPOINT);
		expect(mocks.sendClients[0]).not.toBe(mocks.clients[0]);
	});

	it("falls back to S3_ENDPOINT for server commands when no internal endpoint is set", async () => {
		vi.resetModules();
		const previous = mocks.env.S3_INTERNAL_ENDPOINT;
		delete mocks.env.S3_INTERNAL_ENDPOINT;
		mocks.clients.length = 0;
		mocks.sendClients.length = 0;
		mocks.send.mockResolvedValue({});
		try {
			const fresh = await import("./s3");
			await fresh.deleteObject(
				"user-a",
				"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
			);

			expect(mocks.clients.map((client) => client.config.endpoint)).toEqual([
				PUBLIC_ENDPOINT,
				PUBLIC_ENDPOINT,
			]);
			expect(mocks.sendClients[0].config.endpoint).toBe(PUBLIC_ENDPOINT);
		} finally {
			mocks.env.S3_INTERNAL_ENDPOINT = previous;
			vi.resetModules();
		}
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

	it("signs a reserved key again instead of a new one", async () => {
		const key = "users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg";

		const result = await presignPut(
			"user-a",
			{ contentType: "image/jpeg", sizeBytes: 2000 },
			key,
		);

		expect(result.key).toBe(key);
		expect(mocks.getSignedUrl.mock.calls[0][1].input).toMatchObject({
			Key: key,
			ContentLength: 2000,
		});
	});

	it.each([
		[
			"another user's key",
			"users/user-b/photos/11111111-1111-4111-8111-111111111111.jpg",
		],
		[
			"a thumbnail",
			"users/user-a/photos/11111111-1111-4111-8111-111111111111.thumb.webp",
		],
		[
			"another image type",
			"users/user-a/photos/11111111-1111-4111-8111-111111111111.png",
		],
		["a malformed key", "users/user-a/photos/x.jpg"],
	])("refuses to sign a PUT for %s", async (_name, key) => {
		await expect(
			presignPut(
				"user-a",
				{
					contentType: key.endsWith(".webp") ? "image/webp" : "image/jpeg",
					sizeBytes: 1000,
				},
				key,
			),
		).rejects.toMatchObject({ code: "NOT_FOUND" });
		expect(mocks.getSignedUrl).not.toHaveBeenCalled();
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

	it("stores thumbnails but never overwrites an original", async () => {
		mocks.send.mockResolvedValue({});
		const original =
			"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg";
		const body = Uint8Array.from([1, 2, 3]);

		await expect(
			putObject("user-a", original, body, "image/webp"),
		).rejects.toThrow("Not found");
		expect(mocks.send).not.toHaveBeenCalled();

		const thumb = buildPhotoThumbKey("user-a", original);
		await putObject("user-a", thumb, body, "image/webp");
		expect(mocks.send.mock.calls[0][0].input).toMatchObject({
			Key: thumb,
			ContentType: "image/webp",
			ContentLength: 3,
		});
	});

	it("refuses to buffer an object larger than an accepted upload", async () => {
		const transformToByteArray = vi.fn();
		mocks.send.mockResolvedValue({
			Body: { transformToByteArray },
			ContentLength: 11 * 1024 * 1024,
		});

		await expect(
			getPhotoObjectBytes(
				"user-a",
				"users/user-a/photos/11111111-1111-4111-8111-111111111111.jpg",
			),
		).rejects.toThrow("10 MB");
		expect(transformToByteArray).not.toHaveBeenCalled();
	});

	it("refuses to delete another user's key", async () => {
		await expect(
			deleteObject("user-b", "users/user-a/photos/x.jpg"),
		).rejects.toThrow("Not found");
		expect(mocks.send).not.toHaveBeenCalled();
	});

	it("generates real presigned PUT URLs without checksum params", async () => {
		// Use the real AWS SDK signer so we catch SDK defaults leaking into the URL.
		vi.resetModules();
		vi.doUnmock("@aws-sdk/s3-request-presigner");
		vi.doUnmock("@aws-sdk/client-s3");
		try {
			const { presignPut: realPresignPut } = await import("./s3");
			const { url } = await realPresignPut("user-a", {
				contentType: "image/jpeg",
				sizeBytes: 1000,
			});

			const parsed = new URL(url);
			expect(parsed.host).toBe(new URL(PUBLIC_ENDPOINT).host);
			for (const param of parsed.searchParams.keys()) {
				expect(param.toLowerCase()).not.toContain("checksum");
			}
			const signedHeaders = parsed.searchParams
				.get("X-Amz-SignedHeaders")
				?.split(";");
			expect(signedHeaders).toContain("content-length");
		} finally {
			vi.resetModules();
		}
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

	it("does not match users/10 when deleting users/1", async () => {
		mocks.send.mockClear();
		mocks.send
			.mockResolvedValueOnce({
				Contents: [{ Key: "users/1/photos/keep.jpg" }],
				IsTruncated: false,
			})
			.mockResolvedValueOnce({});

		expect(userObjectPrefix("1")).toBe("users/1/");
		expect("users/10/photos/keep.jpg".startsWith(userObjectPrefix("1"))).toBe(
			false,
		);

		await deleteAllUserObjects("1");

		expect(mocks.send.mock.calls[0][0].input).toMatchObject({
			Prefix: "users/1/",
		});
		const deleted = mocks.send.mock.calls[1][0].input as {
			Delete: { Objects: Array<{ Key: string }> };
		};
		expect(deleted.Delete.Objects).toEqual([
			{ Key: "users/1/photos/keep.jpg" },
		]);
		expect(deleted.Delete.Objects).not.toContainEqual({
			Key: "users/10/photos/keep.jpg",
		});
	});
});
