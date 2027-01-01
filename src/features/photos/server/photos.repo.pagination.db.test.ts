// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "#/db";
import { createWeightEntry } from "#/features/weights/server/weights.repo";
import { createTestUser, resetDatabase } from "#/test/db";
import { decodePhotoCursor, encodePhotoCursor } from "../pagination";
import type { PhotoAngle } from "../schemas";
import {
	listPhotoDays,
	listPhotoPickerOptions,
	listPhotosForDay,
	listPhotosPage,
} from "./photos.repo";

type SeedPhoto = {
	id: string;
	takenOn: string;
	createdAt: string;
	angle?: PhotoAngle;
	weightEntryId?: string;
};

/**
 * Inserts a photo with deterministic ordering fields so tests can control the
 * (takenOn, createdAt, id) tuple directly.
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

describe("photo pagination repository", () => {
	let userId: string;

	beforeEach(async () => {
		await resetDatabase();
		const user = await createTestUser({ id: "user-a" });
		userId = user.id;
	});

	it("walks all pages with a keyset cursor, including same-day ties", async () => {
		const seeds: SeedPhoto[] = [
			{
				id: "p1",
				takenOn: "2026-01-01",
				createdAt: "2026-01-01T10:00:00.000Z",
			},
			{
				id: "p2",
				takenOn: "2026-01-01",
				createdAt: "2026-01-01T12:00:00.000Z",
			},
			{
				id: "p3",
				takenOn: "2026-01-02",
				createdAt: "2026-01-02T10:00:00.000Z",
			},
			{
				id: "p4",
				takenOn: "2026-01-02",
				createdAt: "2026-01-02T10:00:00.000Z",
			},
			{
				id: "p5",
				takenOn: "2026-01-02",
				createdAt: "2026-01-02T12:00:00.000Z",
			},
			{
				id: "p6",
				takenOn: "2026-01-03",
				createdAt: "2026-01-03T09:00:00.000Z",
			},
			{
				id: "p7",
				takenOn: "2026-01-04",
				createdAt: "2026-01-04T09:00:00.000Z",
			},
		];
		for (const seed of seeds) await seedPhoto(userId, seed);

		const seen: string[] = [];
		let cursor: ReturnType<typeof decodePhotoCursor> | undefined;
		let pages = 0;
		for (;;) {
			const rows = await listPhotosPage(userId, { limit: 2, cursor });
			pages += 1;
			const page = rows.slice(0, 2);
			seen.push(...page.map((row) => row.id));
			if (rows.length <= 2) break;
			const last = page.at(-1);
			if (!last) break;
			cursor = decodePhotoCursor(
				encodePhotoCursor({
					takenOn: last.takenOn,
					createdAt: last.createdAt,
					id: last.id,
				}),
			);
		}

		expect(pages).toBe(4);
		// Same-day ties order by createdAt desc then id desc (p4 before p3).
		expect(seen).toEqual(["p7", "p6", "p5", "p4", "p3", "p2", "p1"]);
		expect(new Set(seen).size).toBe(7);
	});

	it("filters by angle, including NONE for photos without an angle", async () => {
		await seedPhoto(userId, {
			id: "front",
			takenOn: "2026-01-02",
			createdAt: "2026-01-02T10:00:00.000Z",
			angle: "FRONT",
		});
		await seedPhoto(userId, {
			id: "side",
			takenOn: "2026-01-01",
			createdAt: "2026-01-01T10:00:00.000Z",
			angle: "SIDE",
		});
		await seedPhoto(userId, {
			id: "none",
			takenOn: "2026-01-03",
			createdAt: "2026-01-03T10:00:00.000Z",
		});

		const front = await listPhotosPage(userId, { limit: 10, angle: "FRONT" });
		expect(front.map((row) => row.id)).toEqual(["front"]);
		const none = await listPhotosPage(userId, { limit: 10, angle: "NONE" });
		expect(none.map((row) => row.id)).toEqual(["none"]);
		const all = await listPhotosPage(userId, { limit: 10 });
		expect(all.map((row) => row.id)).toEqual(["none", "front", "side"]);
	});

	it("filters by from and to dates inclusively", async () => {
		for (const day of ["2026-01-01", "2026-01-02", "2026-01-03"]) {
			await seedPhoto(userId, {
				id: `d${day.slice(-1)}`,
				takenOn: day,
				createdAt: `${day}T10:00:00.000Z`,
			});
		}

		const range = await listPhotosPage(userId, {
			limit: 10,
			from: "2026-01-02",
			to: "2026-01-03",
		});
		expect(range.map((row) => row.id)).toEqual(["d3", "d2"]);

		const single = await listPhotosPage(userId, {
			limit: 10,
			from: "2026-01-02",
			to: "2026-01-02",
		});
		expect(single.map((row) => row.id)).toEqual(["d2"]);
	});

	it("aggregates photo days with counts and the first photo in display order", async () => {
		const seeds: SeedPhoto[] = [
			{
				id: "a1",
				takenOn: "2026-01-01",
				createdAt: "2026-01-01T10:00:00.000Z",
			},
			{
				id: "a2",
				takenOn: "2026-01-01",
				createdAt: "2026-01-01T12:00:00.000Z",
			},
			{
				id: "b1",
				takenOn: "2026-01-02",
				createdAt: "2026-01-02T10:00:00.000Z",
			},
			{
				id: "b2",
				takenOn: "2026-01-02",
				createdAt: "2026-01-02T13:00:00.000Z",
			},
			{
				id: "b3",
				takenOn: "2026-01-02",
				createdAt: "2026-01-02T10:00:00.000Z",
			},
		];
		for (const seed of seeds) await seedPhoto(userId, seed);

		expect(await listPhotoDays(userId)).toEqual([
			{ date: "2026-01-02", count: 3, firstPhotoId: "b2" },
			{ date: "2026-01-01", count: 2, firstPhotoId: "a2" },
		]);
	});

	it("lists all photos of one day in display order and excludes other days", async () => {
		await seedPhoto(userId, {
			id: "m1",
			takenOn: "2026-01-02",
			createdAt: "2026-01-02T10:00:00.000Z",
		});
		await seedPhoto(userId, {
			id: "m3",
			takenOn: "2026-01-02",
			createdAt: "2026-01-02T12:00:00.000Z",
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

		const day = await listPhotosForDay(userId, "2026-01-02");
		expect(day.map((row) => row.id)).toEqual(["m3", "m2", "m1"]);
	});

	it("lists picker options newest first with weight links and without URLs", async () => {
		const entry = await createWeightEntry(userId, {
			date: "2026-01-01",
			weightKg: 70,
		});
		await seedPhoto(userId, {
			id: "linked",
			takenOn: "2026-01-01",
			createdAt: "2026-01-01T10:00:00.000Z",
			angle: "BACK",
			weightEntryId: entry.id,
		});
		await seedPhoto(userId, {
			id: "newer",
			takenOn: "2026-01-02",
			createdAt: "2026-01-02T10:00:00.000Z",
		});

		const options = await listPhotoPickerOptions(userId);
		expect(options).toEqual([
			{
				id: "newer",
				takenOn: "2026-01-02",
				angle: null,
				weightEntryId: null,
			},
			{
				id: "linked",
				takenOn: "2026-01-01",
				angle: "BACK",
				weightEntryId: entry.id,
			},
		]);
	});
});
