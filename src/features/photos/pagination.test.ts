// @vitest-environment node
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
	decodePhotoCursor,
	encodePhotoCursor,
	PHOTO_PAGE_MAX_LIMIT,
} from "./pagination";
import { listPhotosForDaySchema, listPhotosPageSchema } from "./schemas";

const cursor = {
	takenOn: "2026-01-02",
	createdAt: "2026-01-02T10:00:00.000Z",
	id: "photo-a",
};

describe("photo page cursor", () => {
	it("round-trips a cursor through an opaque base64url token", () => {
		const token = encodePhotoCursor(cursor);

		expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
		expect(decodePhotoCursor(token)).toEqual(cursor);
	});

	it("rejects malformed, tampered, and incomplete tokens as BAD_REQUEST", () => {
		const invalidTokens = [
			"",
			"not-base64!!",
			Buffer.from("not json").toString("base64url"),
			Buffer.from(JSON.stringify({ takenOn: "2026-01-02" })).toString(
				"base64url",
			),
			Buffer.from(
				JSON.stringify({ ...cursor, takenOn: "2026-02-30" }),
			).toString("base64url"),
			Buffer.from(JSON.stringify({ ...cursor, takenOn: "2026-1-2" })).toString(
				"base64url",
			),
			Buffer.from(
				JSON.stringify({ ...cursor, createdAt: "yesterday" }),
			).toString("base64url"),
			Buffer.from(JSON.stringify({ ...cursor, id: "" })).toString("base64url"),
			"a".repeat(1025),
		];

		for (const token of invalidTokens) {
			expect(() => decodePhotoCursor(token)).toThrowError(
				expect.objectContaining({ name: "AppError", code: "BAD_REQUEST" }),
			);
		}
	});
});

describe("photo pagination schemas", () => {
	it("accepts valid page inputs and rejects out-of-range limits and angles", () => {
		expect(
			listPhotosPageSchema.safeParse({ limit: PHOTO_PAGE_MAX_LIMIT }).success,
		).toBe(true);
		expect(listPhotosPageSchema.safeParse({ angle: "NONE" }).success).toBe(
			true,
		);
		expect(listPhotosPageSchema.safeParse({ limit: 0 }).success).toBe(false);
		expect(
			listPhotosPageSchema.safeParse({ limit: PHOTO_PAGE_MAX_LIMIT + 1 })
				.success,
		).toBe(false);
		expect(listPhotosPageSchema.safeParse({ angle: "TOP" }).success).toBe(
			false,
		);
		expect(listPhotosPageSchema.safeParse({ from: "bad" }).success).toBe(false);
		expect(
			listPhotosForDaySchema.safeParse({ date: "2026-01-01" }).success,
		).toBe(true);
		expect(listPhotosForDaySchema.safeParse({ date: "bad" }).success).toBe(
			false,
		);
	});
});
