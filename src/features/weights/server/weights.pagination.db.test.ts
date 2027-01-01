import { beforeEach, describe, expect, it } from "vitest";
import { computeChanges } from "#/features/weights/changes";
import { encodeWeightCursor } from "#/features/weights/pagination";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	createWeightEntry,
	listWeightEntries,
	type WeightPageItem,
} from "./weights.repo";
import {
	getWeightStatsForUser,
	listWeightMonthsForUser,
	listWeightsPageForUser,
	listWeightsRangeForUser,
} from "./weights.service";

const DESC_PAGE = { limit: 50, order: "desc" } as const;
const ASC_PAGE = { limit: 50, order: "asc" } as const;

/**
 * Seeds entries for a user from `[date, weightKg]` pairs.
 *
 * @param userId - Owner of the entries.
 * @param entries - Date/weight pairs.
 */
async function seed(
	userId: string,
	entries: Array<[date: string, weightKg: number]>,
): Promise<void> {
	for (const [date, weightKg] of entries) {
		await createWeightEntry(userId, { date, weightKg });
	}
}

/**
 * Walks every page for a query and returns the collected items in page order.
 *
 * @param userId - Owner of the entries.
 * @param query - Page size, order, and optional month filter.
 * @returns Concatenated page items and the page sizes.
 */
async function collectPages(
	userId: string,
	query: { limit: number; order: "asc" | "desc"; month?: string },
): Promise<{ items: WeightPageItem[]; pageSizes: number[] }> {
	const items: WeightPageItem[] = [];
	const pageSizes: number[] = [];
	let cursor: string | undefined;

	for (let guard = 0; guard < 100; guard += 1) {
		const page = await listWeightsPageForUser(userId, {
			...query,
			...(cursor ? { cursor } : {}),
		});
		pageSizes.push(page.items.length);
		items.push(...page.items);
		if (!page.nextCursor) break;
		cursor = page.nextCursor;
	}

	return { items, pageSizes };
}

describe("weight pagination and stats", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("paginates descending with a cursor and stops at exact page boundaries", async () => {
		const user = await createTestUser();
		await seed(user.id, [
			["2026-01-01", 70],
			["2026-01-02", 71],
			["2026-01-03", 72],
			["2026-01-04", 73],
			["2026-01-05", 74],
			["2026-01-06", 75],
		]);

		const first = await listWeightsPageForUser(user.id, {
			limit: 3,
			order: "desc",
		});
		expect(first.items.map((item) => item.date)).toEqual([
			"2026-01-06",
			"2026-01-05",
			"2026-01-04",
		]);
		expect(first.items.map((item) => item.previousWeightKg)).toEqual([
			74, 73, 72,
		]);
		expect(first.nextCursor).toEqual(expect.any(String));

		const second = await listWeightsPageForUser(user.id, {
			cursor: first.nextCursor ?? undefined,
			limit: 3,
			order: "desc",
		});
		expect(second.items.map((item) => item.date)).toEqual([
			"2026-01-03",
			"2026-01-02",
			"2026-01-01",
		]);
		expect(second.items.map((item) => item.previousWeightKg)).toEqual([
			71,
			70,
			null,
		]);
		// Exactly `limit` rows remain, so there must be no phantom next page.
		expect(second.nextCursor).toBeNull();
	});

	it("walks more than two pages without duplicates and handles an empty page", async () => {
		const user = await createTestUser();
		await seed(user.id, [
			["2026-01-01", 70],
			["2026-01-02", 71],
			["2026-01-03", 72],
			["2026-01-04", 73],
			["2026-01-05", 74],
			["2026-01-06", 75],
			["2026-01-07", 76],
		]);

		const collected = await collectPages(user.id, { limit: 2, order: "desc" });
		expect(collected.pageSizes).toEqual([2, 2, 2, 1]);
		expect(collected.items.map((item) => item.date)).toEqual([
			"2026-01-07",
			"2026-01-06",
			"2026-01-05",
			"2026-01-04",
			"2026-01-03",
			"2026-01-02",
			"2026-01-01",
		]);
		expect(new Set(collected.items.map((item) => item.id)).size).toBe(7);

		const oldest = collected.items[collected.items.length - 1];
		const empty = await listWeightsPageForUser(user.id, {
			cursor: encodeWeightCursor({ date: oldest.date, id: oldest.id }),
			limit: 2,
			order: "desc",
		});
		expect(empty).toEqual({ items: [], nextCursor: null });
	});

	it("paginates ascending and rejects a malformed cursor with BAD_REQUEST", async () => {
		const user = await createTestUser();
		await seed(user.id, [
			["2026-01-01", 70],
			["2026-01-02", 71],
			["2026-01-03", 72],
		]);

		const collected = await collectPages(user.id, { limit: 2, order: "asc" });
		expect(collected.items.map((item) => item.date)).toEqual([
			"2026-01-01",
			"2026-01-02",
			"2026-01-03",
		]);
		expect(collected.items.map((item) => item.previousWeightKg)).toEqual([
			null,
			70,
			71,
		]);

		for (const cursor of ["not-a-cursor", "%%%", "aGVsbG8"]) {
			await expect(
				listWeightsPageForUser(user.id, { cursor, limit: 50, order: "desc" }),
			).rejects.toMatchObject({
				name: "AppError",
				code: "BAD_REQUEST",
				message: "Invalid cursor",
			});
		}
	});

	it("filters by month while keeping previous weights from the full history", async () => {
		const user = await createTestUser();
		await seed(user.id, [
			["2026-01-30", 70],
			["2026-01-31", 71],
			["2026-02-01", 72],
			["2026-02-02", 73],
			["2026-03-01", 74],
		]);

		const februaryDesc = await listWeightsPageForUser(user.id, {
			...DESC_PAGE,
			month: "2026-02",
		});
		expect(februaryDesc.items.map((item) => item.date)).toEqual([
			"2026-02-02",
			"2026-02-01",
		]);
		// The first entry of the month still points at Jan 31 from full history.
		expect(februaryDesc.items.map((item) => item.previousWeightKg)).toEqual([
			72, 71,
		]);

		const februaryAsc = await listWeightsPageForUser(user.id, {
			...ASC_PAGE,
			month: "2026-02",
		});
		expect(februaryAsc.items.map((item) => item.previousWeightKg)).toEqual([
			71, 72,
		]);

		const firstPage = await listWeightsPageForUser(user.id, {
			limit: 1,
			order: "desc",
			month: "2026-02",
		});
		expect(firstPage.items[0]).toMatchObject({
			date: "2026-02-02",
			previousWeightKg: 72,
		});
		const secondPage = await listWeightsPageForUser(user.id, {
			cursor: firstPage.nextCursor ?? undefined,
			limit: 1,
			order: "desc",
			month: "2026-02",
		});
		expect(secondPage.items[0]).toMatchObject({
			date: "2026-02-01",
			previousWeightKg: 71,
		});
		expect(secondPage.nextCursor).toBeNull();

		expect(await listWeightMonthsForUser(user.id)).toEqual([
			"2026-03",
			"2026-02",
			"2026-01",
		]);
	});

	it("matches computeChanges deltas for both sort orders across pages", async () => {
		const user = await createTestUser();
		await seed(user.id, [
			["2025-12-20", 80],
			["2025-12-31", 79.5],
			["2026-01-01", 81],
			["2026-01-08", 78.25],
			["2026-01-15", 78.25],
			["2026-02-01", 77],
			["2026-02-14", 75.5],
			["2026-03-01", 76.25],
		]);

		const fullList = await listWeightEntries(user.id);
		const changes = computeChanges(fullList);

		for (const order of ["asc", "desc"] as const) {
			const collected = await collectPages(user.id, { limit: 3, order });
			expect(collected.items).toHaveLength(fullList.length);

			for (const item of collected.items) {
				const expectedDelta = changes.get(item.id) ?? null;
				if (expectedDelta === null) {
					expect(item.previousWeightKg).toBeNull();
				} else {
					expect(item.previousWeightKg).not.toBeNull();
					expect(item.weightKg - (item.previousWeightKg ?? 0)).toBeCloseTo(
						expectedDelta,
						10,
					);
				}
			}
		}
	});

	it("lists a range ascending with the entry before from as anchor", async () => {
		const user = await createTestUser();
		await seed(user.id, [
			["2026-01-01", 70],
			["2026-01-05", 71],
			["2026-01-10", 72],
			["2026-01-20", 73],
		]);
		const fullList = await listWeightEntries(user.id);
		const byDate = (date: string) =>
			fullList.find((entry) => entry.date === date);

		const exact = await listWeightsRangeForUser(user.id, {
			from: "2026-01-05",
			to: "2026-01-10",
		});
		expect(exact.entries.map((entry) => entry.date)).toEqual([
			"2026-01-05",
			"2026-01-10",
		]);
		expect(exact.anchorBefore).toEqual(byDate("2026-01-01"));

		const gap = await listWeightsRangeForUser(user.id, {
			from: "2026-01-03",
			to: "2026-01-10",
		});
		expect(gap.entries.map((entry) => entry.date)).toEqual([
			"2026-01-05",
			"2026-01-10",
		]);
		expect(gap.anchorBefore).toEqual(byDate("2026-01-01"));

		const fromStart = await listWeightsRangeForUser(user.id, {
			from: "2026-01-01",
		});
		expect(fromStart.entries.map((entry) => entry.date)).toEqual([
			"2026-01-01",
			"2026-01-05",
			"2026-01-10",
			"2026-01-20",
		]);
		expect(fromStart.anchorBefore).toBeNull();

		const all = await listWeightsRangeForUser(user.id, {});
		expect(all.entries.map((entry) => entry.date)).toEqual([
			"2026-01-01",
			"2026-01-05",
			"2026-01-10",
			"2026-01-20",
		]);
		expect(all.anchorBefore).toBeNull();

		const toOnly = await listWeightsRangeForUser(user.id, { to: "2026-01-05" });
		expect(toOnly.entries.map((entry) => entry.date)).toEqual([
			"2026-01-01",
			"2026-01-05",
		]);
		expect(toOnly.anchorBefore).toBeNull();

		const afterEnd = await listWeightsRangeForUser(user.id, {
			from: "2026-01-21",
		});
		expect(afterEnd.entries).toEqual([]);
		expect(afterEnd.anchorBefore).toEqual(byDate("2026-01-20"));
	});

	it("computes stats identical to the old full-list derivation", async () => {
		const user = await createTestUser();
		await seed(user.id, [
			["2026-01-01", 72.4],
			["2026-01-03", 70],
			["2026-01-05", 70],
			["2026-01-07", 75],
			["2026-02-01", 71],
		]);

		const fullList = await listWeightEntries(user.id);
		const ascending = [...fullList].sort((a, b) =>
			a.date.localeCompare(b.date),
		);
		const point = (entry: (typeof ascending)[number]) => ({
			date: entry.date,
			weightKg: entry.weightKg,
		});
		const minEntry = ascending.reduce((best, entry) =>
			entry.weightKg < best.weightKg ? entry : best,
		);
		const maxEntry = ascending.reduce((best, entry) =>
			entry.weightKg > best.weightKg ? entry : best,
		);

		expect(await getWeightStatsForUser(user.id)).toEqual({
			count: 5,
			first: point(ascending[0]),
			latest: point(ascending[ascending.length - 1]),
			min: point(minEntry),
			max: point(maxEntry),
			dates: ascending.map((entry) => entry.date),
		});

		const emptyUser = await createTestUser({ email: "empty@example.com" });
		expect(await getWeightStatsForUser(emptyUser.id)).toEqual({
			count: 0,
			first: null,
			latest: null,
			min: null,
			max: null,
			dates: [],
		});
	});

	it("keeps pagination, months, range, and stats isolated between users", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		await seed(userA.id, [
			["2026-01-01", 70],
			["2026-01-02", 69],
		]);
		await seed(userB.id, [
			["2026-02-01", 90],
			["2026-02-02", 91],
			["2026-02-03", 92],
		]);

		const pageA = await listWeightsPageForUser(userA.id, DESC_PAGE);
		expect(pageA.items.map((item) => item.date)).toEqual([
			"2026-01-02",
			"2026-01-01",
		]);
		expect(pageA.items.map((item) => item.previousWeightKg)).toEqual([
			70,
			null,
		]);

		expect(await listWeightMonthsForUser(userA.id)).toEqual(["2026-01"]);
		expect(await listWeightMonthsForUser(userB.id)).toEqual(["2026-02"]);

		const rangeA = await listWeightsRangeForUser(userA.id, {});
		expect(rangeA.entries.map((entry) => entry.date)).toEqual([
			"2026-01-01",
			"2026-01-02",
		]);
		const rangeCross = await listWeightsRangeForUser(userA.id, {
			from: "2026-01-15",
		});
		expect(rangeCross.entries).toEqual([]);
		expect(rangeCross.anchorBefore?.date).toBe("2026-01-02");

		const statsA = await getWeightStatsForUser(userA.id);
		expect(statsA.count).toBe(2);
		expect(statsA.max).toEqual({ date: "2026-01-01", weightKg: 70 });
		expect(statsA.min).toEqual({ date: "2026-01-02", weightKg: 69 });
		expect(statsA.dates).toEqual(["2026-01-01", "2026-01-02"]);

		const statsB = await getWeightStatsForUser(userB.id);
		expect(statsB.count).toBe(3);
		expect(statsB.max).toEqual({ date: "2026-02-03", weightKg: 92 });
	});
});
