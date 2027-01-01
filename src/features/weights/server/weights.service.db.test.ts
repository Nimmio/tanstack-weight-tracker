import { beforeEach, describe, expect, it } from "vitest";
import { parseWeightImportCsv } from "#/features/weights/import";
import { buildCsv } from "#/lib/csv";
import { createTestUser, resetDatabase } from "#/test/db";
import {
	createWeightForUser,
	importWeightsForUser,
	listWeightsForUser,
	removeWeightForUser,
	updateWeightForUser,
} from "./weights.service";

const input = {
	date: "2026-01-01",
	weightKg: 70,
	note: "First",
};

describe("weight server logic", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("lists only the requested user's entries", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		await createWeightForUser(userA.id, input);

		expect(await listWeightsForUser(userA.id)).toHaveLength(1);
		expect(await listWeightsForUser(userB.id)).toHaveLength(0);
	});

	it("does not update another user's entry", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		const created = await createWeightForUser(userA.id, input);

		await expect(
			updateWeightForUser(userB.id, {
				id: created.id,
				...input,
				weightKg: 80,
			}),
		).rejects.toThrow("Not found");
	});

	it("does not delete another user's entry", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });
		const created = await createWeightForUser(userA.id, input);

		expect(await removeWeightForUser(userB.id, created.id)).toBe(false);
		expect(await listWeightsForUser(userA.id)).toHaveLength(1);
	});

	it("imports valid CSV rows and skips dates that already exist", async () => {
		const user = await createTestUser();
		await createWeightForUser(user.id, {
			date: "2026-01-01",
			weightKg: 80,
			note: "Existing",
		});
		const parsed = parseWeightImportCsv(
			"date,weight,note\n2026-01-01,70,Replaced?\n2026-01-02,71,New\n",
			"KG",
		);

		const counts = await importWeightsForUser(user.id, {
			entries: parsed.valid,
		});

		expect(counts).toEqual({ created: 1, skipped: 1, updated: 0 });
		const entries = await listWeightsForUser(user.id);
		expect(entries.find((entry) => entry.date === "2026-01-01")).toMatchObject({
			weightKg: 80,
			note: "Existing",
		});
		expect(entries.find((entry) => entry.date === "2026-01-02")).toMatchObject({
			weightKg: 71,
			note: "New",
		});
	});

	it("replaces existing dates when the import asks for it", async () => {
		const user = await createTestUser();
		await createWeightForUser(user.id, input);

		const counts = await importWeightsForUser(user.id, {
			entries: [
				{ date: "2026-01-01", weightKg: 75 },
				{ date: "2026-01-02", weightKg: 74 },
			],
			mode: "update",
		});

		expect(counts).toEqual({ created: 1, skipped: 0, updated: 1 });
		expect(await listWeightsForUser(user.id)).toEqual([
			expect.objectContaining({ date: "2026-01-02", weightKg: 74 }),
			expect.objectContaining({
				date: "2026-01-01",
				weightKg: 75,
				note: "First",
			}),
		]);
	});

	it("round-trips the app's CSV export through import", async () => {
		const user = await createTestUser();
		const exported = buildCsv([
			["date", "weight (kg)", "note"],
			["2026-01-01", "72.4", "Morning"],
			["2026-01-02", "71.8", "=sum(A1)"],
		]);
		const parsed = parseWeightImportCsv(exported, "KG");

		expect(parsed.errors).toEqual([]);
		await importWeightsForUser(user.id, { entries: parsed.valid });

		const entries = await listWeightsForUser(user.id);
		expect(entries).toEqual([
			expect.objectContaining({
				date: "2026-01-02",
				weightKg: 71.8,
				note: "=sum(A1)",
			}),
			expect.objectContaining({
				date: "2026-01-01",
				weightKg: 72.4,
				note: "Morning",
			}),
		]);
	});

	it("keeps imports isolated between users", async () => {
		const userA = await createTestUser({ email: "a@example.com" });
		const userB = await createTestUser({ email: "b@example.com" });

		await importWeightsForUser(userA.id, {
			entries: [{ date: "2026-01-01", weightKg: 70, note: "A" }],
		});
		await importWeightsForUser(userB.id, {
			entries: [
				{ date: "2026-01-01", weightKg: 90, note: "B" },
				{ date: "2026-01-02", weightKg: 89, note: "B2" },
			],
		});

		expect(await listWeightsForUser(userA.id)).toEqual([
			expect.objectContaining({ date: "2026-01-01", weightKg: 70, note: "A" }),
		]);
		expect(await listWeightsForUser(userB.id)).toHaveLength(2);
	});
});
