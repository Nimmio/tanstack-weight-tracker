// @vitest-environment node
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "#/db";
import { createTestUser, resetDatabase } from "#/test/db";

const s3 = vi.hoisted(() => ({
	getBytes: vi.fn(),
	put: vi.fn(),
	delete: vi.fn(),
}));

vi.mock("#/lib/s3", async () => ({
	...(await vi.importActual<typeof import("#/lib/s3-keys")>("#/lib/s3-keys")),
	getPhotoObjectBytes: s3.getBytes,
	putObject: s3.put,
	deleteObject: s3.delete,
}));

import { findOrphanedObjectKeys } from "./orphan-photos";
import { backfillThumbnails } from "./thumbnail-backfill";

/**
 * Builds a valid photo key with a predictable UUID.
 *
 * @param index - Single digit that makes the key unique.
 * @param suffix - Key suffix, `.jpg` by default.
 * @returns The object key.
 */
function keyOf(index: number, suffix = ".jpg") {
	return `users/user-a/photos/${index}1111111-1111-4111-8111-111111111111${suffix}`;
}

/**
 * Inserts a photo row for user A.
 *
 * @param index - Digit used for the ID and the key.
 * @param thumbKey - Stored thumbnail key, if any.
 */
async function seedPhoto(index: number, thumbKey: string | null = null) {
	await prisma.photo.create({
		data: {
			id: `p${index}`,
			userId: "user-a",
			s3Key: keyOf(index),
			thumbKey,
			takenOn: new Date("2026-01-01T00:00:00.000Z"),
			contentType: "image/jpeg",
			sizeBytes: 100,
		},
	});
}

beforeEach(async () => {
	vi.resetAllMocks();
	await resetDatabase();
	await createTestUser({ id: "user-a" });
});

describe("findOrphanedObjectKeys", () => {
	const cutoff = new Date("2026-01-02T00:00:00.000Z");
	const old = new Date("2026-01-01T00:00:00.000Z");

	it("keeps originals and thumbnails that a photo references", async () => {
		await seedPhoto(1, keyOf(1, ".thumb.webp"));
		await seedPhoto(2);

		const orphans = await findOrphanedObjectKeys(
			[
				{ key: keyOf(1), lastModified: old },
				{ key: keyOf(1, ".thumb.webp"), lastModified: old },
				{ key: keyOf(2), lastModified: old },
				// Not recorded on the row, so nothing can ever show it.
				{ key: keyOf(2, ".thumb.webp"), lastModified: old },
				{ key: keyOf(3), lastModified: old },
				{ key: keyOf(3, ".thumb.webp"), lastModified: old },
			],
			cutoff,
		);

		expect(orphans).toEqual([
			keyOf(2, ".thumb.webp"),
			keyOf(3),
			keyOf(3, ".thumb.webp"),
		]);
	});

	it("keeps objects that are recent or have no timestamp", async () => {
		expect(
			await findOrphanedObjectKeys(
				[
					{ key: keyOf(1), lastModified: cutoff },
					{ key: keyOf(2), lastModified: undefined },
				],
				cutoff,
			),
		).toEqual([]);
	});

	it("finds references beyond one lookup batch", async () => {
		await seedPhoto(1, keyOf(1, ".thumb.webp"));
		const filler = Array.from({ length: 1000 }, (_, index) => ({
			key: `users/user-a/photos/filler-${index}`,
			lastModified: old,
		}));

		const orphans = await findOrphanedObjectKeys(
			[...filler, { key: keyOf(1, ".thumb.webp"), lastModified: old }],
			cutoff,
		);

		expect(orphans).toHaveLength(1000);
		expect(orphans).not.toContain(keyOf(1, ".thumb.webp"));
	});
});

describe("backfillThumbnails", () => {
	beforeEach(async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const jpeg = await sharp({
			create: { width: 60, height: 80, channels: 3, background: "red" },
		})
			.jpeg()
			.toBuffer();
		s3.getBytes.mockImplementation(async (_userId: string, key: string) => {
			if (key === keyOf(2)) throw new Error("object missing");
			if (key === keyOf(3)) return Uint8Array.from([0xff, 0xd8, 0xff]);
			return jpeg;
		});
	});
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("continues after bad photos, and a second run only retries those", async () => {
		await seedPhoto(1);
		await seedPhoto(2);
		await seedPhoto(3);
		await seedPhoto(4);
		await seedPhoto(5, keyOf(5, ".thumb.webp"));
		const onBatch = vi.fn();

		expect(await backfillThumbnails({ batchSize: 2, onBatch })).toEqual({
			processed: 4,
			created: 2,
			undecodable: 1,
			missing: 0,
			failed: 1,
		});
		expect(onBatch).toHaveBeenCalledTimes(2);
		const rows = await prisma.photo.findMany({ orderBy: { id: "asc" } });
		expect(rows.map((row) => row.thumbKey)).toEqual([
			keyOf(1, ".thumb.webp"),
			null,
			null,
			keyOf(4, ".thumb.webp"),
			keyOf(5, ".thumb.webp"),
		]);

		expect(await backfillThumbnails()).toMatchObject({
			processed: 2,
			created: 0,
		});
		expect(s3.put).toHaveBeenCalledTimes(2);
	});
});
