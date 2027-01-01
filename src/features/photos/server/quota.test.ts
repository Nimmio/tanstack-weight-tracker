import { describe, expect, it, vi } from "vitest";

vi.mock("#/db", () => ({ prisma: {} }));

import { assertUploadQuota } from "./pending-uploads.repo";

const limits = { maxPhotos: 200, maxBytes: 1000, maxPending: 5 };

describe("assertUploadQuota", () => {
	it("accepts uploads within every limit", () => {
		expect(() =>
			assertUploadQuota(
				{ count: 1, bytes: 100 },
				{ count: 1, bytes: 100 },
				100,
				limits,
			),
		).not.toThrow();
	});

	it("rejects when the photo count or byte limit would be exceeded", () => {
		expect(() =>
			assertUploadQuota(
				{ count: 200, bytes: 0 },
				{ count: 0, bytes: 0 },
				1,
				limits,
			),
		).toThrow("Storage limit reached");
		expect(() =>
			assertUploadQuota(
				{ count: 0, bytes: 1000 },
				{ count: 0, bytes: 0 },
				1,
				limits,
			),
		).toThrow("Storage limit reached");
	});

	it("rejects too many pending uploads", () => {
		expect(() =>
			assertUploadQuota(
				{ count: 0, bytes: 0 },
				{ count: 5, bytes: 0 },
				1,
				limits,
			),
		).toThrow("Too many uploads in progress");
	});
});
